<#
.SYNOPSIS
    Round trip between this repo, Wallpaper Engine and the Steam Workshop item. For the maintainer.

.DESCRIPTION
    Workshop uploads of this wallpaper go through Wallpaper Engine's editor; this script does the rest.

    status  Compares wallpapers\<Name> with its copy in <Wallpaper Engine>\projects\myprojects\lobo-<Name>
            and reads the Workshop item from api.steampowered.com: title, visibility, last update, and
            whether the page description is still the text in docs\WORKSHOP.md.
    push    Runs tools\check.py, copies the wallpaper into Wallpaper Engine with tools\install.ps1, puts
            the page description from docs\WORKSHOP.md on the clipboard and prints the editor steps.
            Refuses while the engine copy has files newer than the repo's or another workshopid, as it
            does after publishing until pull takes them back; -Force mirrors anyway.
            The editor's publish dialog fills its description field from project.json, so publishing
            it as it is may replace the page text: paste the page text into that field first.
    pull    After publishing: copies project.json and the preview, which the editor rewrites, back into
            the repo, runs tools\check.py and shows the diff. Refuses while the wallpaper has uncommitted
            changes in git or the two copies differ in other files, so it cannot overwrite newer work;
            -Force skips both checks.

    Not shipped in the release zip. Writes only to wallpapers\<Name> (pull), to lobo-<Name> through
    install.ps1 and to the clipboard (push). ASCII only, so Windows PowerShell 5.1 reads it right.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File tools\workshop.ps1 status
    powershell -ExecutionPolicy Bypass -File tools\workshop.ps1 push
    powershell -ExecutionPolicy Bypass -File tools\workshop.ps1 pull
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('status', 'push', 'pull')]
    [string]$Action = 'status',
    [ValidatePattern('^[a-z0-9][a-z0-9-]*$')]
    [string]$Name = 'reaper',
    [string]$EnginePath = '',
    [switch]$NoApply,
    [switch]$Force
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$src = Join-Path $repo "wallpapers\$Name"
if (-not (Test-Path -LiteralPath (Join-Path $src 'project.json'))) { throw "No wallpaper named '$Name' in $repo\wallpapers" }
$textTypes = '.json', '.html', '.js', '.css', '.txt', '.md'
$utf8 = New-Object Text.UTF8Encoding($false)
$sha256 = [Security.Cryptography.SHA256]::Create()
$labels = $null

function Find-WallpaperEngine {
    # the same search as install.ps1: Steam's registry keys, then every library in libraryfolders.vdf
    $libraries = @()
    foreach ($key in 'HKCU:\Software\Valve\Steam', 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam') {
        $props = Get-ItemProperty -Path $key -ErrorAction SilentlyContinue
        if (-not $props) { continue }
        foreach ($field in 'SteamPath', 'InstallPath') {
            if ($props.PSObject.Properties[$field]) { $libraries += [string]$props.$field }
        }
    }
    $libraries += 'C:\Program Files (x86)\Steam'
    foreach ($steam in @($libraries)) {
        $vdf = Join-Path $steam 'steamapps\libraryfolders.vdf'
        if (-not (Test-Path -LiteralPath $vdf)) { continue }
        foreach ($m in [regex]::Matches((Get-Content -LiteralPath $vdf -Raw), '"path"\s+"([^"]+)"')) {
            $libraries += $m.Groups[1].Value -replace '\\\\', '\'
        }
    }
    foreach ($lib in $libraries | Where-Object { $_ } | Select-Object -Unique) {
        $candidate = Join-Path $lib 'steamapps\common\wallpaper_engine'
        if (Test-Path -LiteralPath (Join-Path $candidate 'wallpaper64.exe')) { return (Resolve-Path -LiteralPath $candidate).Path }
    }
    throw 'Wallpaper Engine was not found in any Steam library. Pass -EnginePath <folder with wallpaper64.exe>.'
}

# Text compares by content with LF line ends: the editor writes CRLF, git keeps LF.
function Read-Text([string]$path) { [IO.File]::ReadAllText($path, $utf8).Replace("`r`n", "`n") }

function Get-Digest([string]$path) {
    if ($textTypes -contains [IO.Path]::GetExtension($path).ToLowerInvariant()) { $bytes = $utf8.GetBytes((Read-Text $path)) }
    else { $bytes = [IO.File]::ReadAllBytes($path) }
    [BitConverter]::ToString($sha256.ComputeHash($bytes))
}

function Get-Prop($object, [string]$name) {
    $p = $object.PSObject.Properties[$name]
    if ($p) { , $p.Value } else { $null }
}

function Compare-Copies([string]$a, [string]$b) {
    $paths = @{}
    foreach ($root in $a, $b) {
        if (-not (Test-Path -LiteralPath $root)) { continue }
        foreach ($f in Get-ChildItem -LiteralPath $root -Recurse -File) { $paths[$f.FullName.Substring($root.Length).TrimStart('\')] = $true }
    }
    foreach ($p in ($paths.Keys | Sort-Object)) {
        $fa = Join-Path $a $p
        $fb = Join-Path $b $p
        if (-not (Test-Path -LiteralPath $fb)) { $state = 'only in repo' }
        elseif (-not (Test-Path -LiteralPath $fa)) { $state = 'only in engine' }
        elseif ((Get-Digest $fa) -eq (Get-Digest $fb)) { $state = 'same' }
        elseif ((Get-Item -LiteralPath $fb).LastWriteTime -gt (Get-Item -LiteralPath $fa).LastWriteTime) { $state = 'newer in engine' }
        else { $state = 'newer in repo' }
        [pscustomobject]@{ Path = $p; State = $state }
    }
}

function Get-ChangedKeys([string]$a, [string]$b) {
    $ja = (Read-Text $a) | ConvertFrom-Json
    $jb = (Read-Text $b) | ConvertFrom-Json
    $names = @($ja.PSObject.Properties | ForEach-Object Name) + @($jb.PSObject.Properties | ForEach-Object Name) | Select-Object -Unique
    @($names | Where-Object {
        (ConvertTo-Json -InputObject (Get-Prop $ja $_) -Depth 30 -Compress) -cne (ConvertTo-Json -InputObject (Get-Prop $jb $_) -Depth 30 -Compress)
    })
}

function Get-Dirty {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { return @() }
    @(git -C $repo status --porcelain -- "wallpapers/$Name" | Where-Object { $_ })
}

function Invoke-Checks {
    $py = Get-Command python, py -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $py) { Write-Warning 'Python not found: tools\check.py skipped'; return }
    & $py.Source -I (Join-Path $repo 'tools\check.py')
    if ($LASTEXITCODE -ne 0) { throw 'tools\check.py failed' }
}

function Get-PageText {
    # the one ```text block in docs\WORKSHOP.md: what the Workshop page shows
    $doc = Join-Path $repo 'docs\WORKSHOP.md'
    if (-not (Test-Path -LiteralPath $doc)) { return $null }
    $m = [regex]::Match((Read-Text $doc), '(?s)```text\n(.*?)\n```')
    if ($m.Success) { $m.Groups[1].Value } else { $null }
}

function Get-Label([string]$key, [string]$english) {
    # menu names as the engine shows them in the Windows display language, from its own locale files
    if ($null -eq $script:labels) {
        $script:labels = @{}
        $file = Join-Path $engine ('locale\ui_{0}.json' -f (Get-UICulture).Name.ToLowerInvariant())
        if (Test-Path -LiteralPath $file) {
            foreach ($m in [regex]::Matches([IO.File]::ReadAllText($file, $utf8), '"(ui_[a-z0-9_]+)"\s*:\s*"([^"\\]*)"')) {
                $script:labels[$m.Groups[1].Value] = $m.Groups[2].Value
            }
        }
    }
    if ($script:labels.ContainsKey($key)) { $script:labels[$key] } else { $english }
}

function Show-Workshop([string]$id, $project) {
    if (-not $id) { Write-Host 'Workshop: project.json has no workshopid, so nothing is published from it yet.'; return }
    Write-Host ('Workshop item {0}: https://steamcommunity.com/sharedfiles/filedetails/?id={0}' -f $id)
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        $resp = Invoke-WebRequest -UseBasicParsing -Method Post -TimeoutSec 20 `
            -Uri 'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/' `
            -Body @{ itemcount = '1'; 'publishedfileids[0]' = $id }
        $d = ($utf8.GetString($resp.RawContentStream.ToArray()) | ConvertFrom-Json).response.publishedfiledetails[0]
    } catch {
        Write-Host "  Steam did not answer: $($_.Exception.Message)"
        return
    }
    if ($d.result -ne 1) { Write-Host "  Steam answers result $($d.result): no such item, or it is hidden."; return }
    $visibility = @{ 0 = 'public'; 1 = 'friends only'; 2 = 'private'; 3 = 'unlisted' }
    $title = [string](Get-Prop $project 'title')
    $page = Get-PageText
    if ($null -eq $page) { $description = 'docs\WORKSHOP.md has no ```text block to compare with' }
    elseif (([string]$d.description).Replace("`r`n", "`n") -ceq $page) { $description = 'same as docs\WORKSHOP.md' }
    else { $description = 'DIFFERS from docs\WORKSHOP.md: paste that text again on the item page' }
    Write-Host ('  title        {0}{1}' -f $d.title, $(if ($d.title -ceq $title) { '' } else { "   (project.json: $title)" }))
    Write-Host ('  visibility   {0}' -f $visibility[[int]$d.visibility])
    Write-Host ('  updated      {0:yyyy-MM-dd HH:mm}' -f [DateTimeOffset]::FromUnixTimeSeconds([long]$d.time_updated).LocalDateTime)
    Write-Host ('  description  {0}' -f $description)
}

$engine = if ($EnginePath) { (Resolve-Path -LiteralPath $EnginePath).Path } else { Find-WallpaperEngine }
$dst = Join-Path $engine "projects\myprojects\lobo-$Name"
$project = (Read-Text (Join-Path $src 'project.json')) | ConvertFrom-Json
$wid = [string](Get-Prop $project 'workshopid')

switch ($Action) {
    'status' {
        Write-Host "Repo:   $src"
        Write-Host "Engine: $dst"
        if (-not (Test-Path -LiteralPath $dst)) {
            Write-Host '  not installed; tools\workshop.ps1 push puts it there'
        } else {
            $diff = @(Compare-Copies $src $dst)
            foreach ($d in $diff) {
                $keys = ''
                if ($d.Path -eq 'project.json' -and $d.State -like 'newer*') {
                    $keys = '  (' + ((Get-ChangedKeys (Join-Path $src 'project.json') (Join-Path $dst 'project.json')) -join ', ') + ')'
                }
                Write-Host ('  {0,-16}{1}{2}' -f $d.State, $d.Path, $keys)
            }
            if (@($diff | Where-Object State -ne 'same').Count -eq 0) { Write-Host 'In step: the engine has what the repo has.' }
            else { Write-Host 'Out of step. Repo newer: tools\workshop.ps1 push. Engine newer after publishing: tools\workshop.ps1 pull.' }
        }
        if (@(Get-Dirty).Count) { Write-Host "git: wallpapers\$Name has uncommitted changes" }
        Show-Workshop $wid $project
    }

    'push' {
        if (-not $wid) { Write-Warning 'project.json has no workshopid: the editor will create a new Workshop item, not update one.' }
        if (@(Get-Dirty).Count) { Write-Warning "wallpapers\$Name has uncommitted changes; the Workshop gets them as they are." }
        if (-not $Force -and (Test-Path -LiteralPath $dst)) {
            # install.ps1 mirrors the repo, so it would undo what the editor wrote on publishing
            $theirsPath = Join-Path $dst 'project.json'
            if (Test-Path -LiteralPath $theirsPath) {
                $theirId = [string](Get-Prop ((Read-Text $theirsPath) | ConvertFrom-Json) 'workshopid')
                $ours = if ($wid) { "item $wid" } else { 'no workshopid' }
                if ($theirId -and $theirId -ne $wid) {
                    throw "The engine copy is Workshop item $theirId, the repo's project.json has $ours. Run tools\workshop.ps1 pull first; -Force overwrites the engine copy."
                }
            }
            $newer = @(Compare-Copies $src $dst | Where-Object { $_.State -eq 'newer in engine' -or $_.State -eq 'only in engine' })
            if ($newer.Count) {
                $list = ($newer | ForEach-Object { '{0} ({1})' -f $_.Path, $_.State }) -join ', '
                throw "The engine copy has changes the repo does not: $list. If the editor wrote them on publishing, run tools\workshop.ps1 pull first; -Force overwrites them."
            }
        }
        Invoke-Checks
        $install = @{ Name = $Name }
        if ($EnginePath) { $install.EnginePath = $EnginePath }
        if ($NoApply) { $install.NoApply = $true }
        & (Join-Path $PSScriptRoot 'install.ps1') @install
        $page = Get-PageText
        $clip = 'docs\WORKSHOP.md'
        if ($page) {
            try { Set-Clipboard -Value $page; $clip = 'the clipboard (from docs\WORKSHOP.md)' } catch { Write-Warning "Clipboard unavailable: $($_.Exception.Message)" }
        }
        Write-Host ''
        Write-Host 'Now in Wallpaper Engine:'
        Write-Host ('  1. Select the wallpaper among your own, then "{0}".' -f (Get-Label 'ui_browse_details_btn_open_in_editor' 'Open in Editor'))
        Write-Host ('  2. In the editor menu: "{0}".' -f (Get-Label 'ui_editor_filemenu_prepare_for_publishing' 'Share Wallpaper on Workshop'))
        if ($wid) { Write-Host ('     It should be updating item {0}: the button reads "{1}".' -f $wid, (Get-Label 'ui_editor_publish_modal_button_publish_update' 'Publish update')) }
        Write-Host "  3. Replace the description field with the page text: it is on $clip."
        Write-Host '     The field is filled from project.json and may replace the page text if left as it is.'
        Write-Host '  4. Publish, then run: tools\workshop.ps1 pull'
    }

    'pull' {
        $theirsPath = Join-Path $dst 'project.json'
        if (-not (Test-Path -LiteralPath $theirsPath)) { throw "Nothing to pull: $theirsPath does not exist" }
        $theirs = (Read-Text $theirsPath) | ConvertFrom-Json
        $preview = [string](Get-Prop $theirs 'preview')
        $editorFiles = @('project.json') + @($preview | Where-Object { $_ })
        if (-not $Force) {
            if (@(Get-Dirty).Count) {
                throw "wallpapers\$Name has uncommitted changes. Commit them first, so the diff after pull is only what the editor wrote (or pass -Force)."
            }
            $other = @(Compare-Copies $src $dst | Where-Object { $_.State -ne 'same' -and $editorFiles -notcontains $_.Path })
            if ($other.Count) {
                $list = ($other | ForEach-Object { '{0} ({1})' -f $_.Path, $_.State }) -join ', '
                throw "The engine copy differs from the repo in more than the editor's files: $list. Was tools\workshop.ps1 push run before publishing? -Force pulls anyway."
            }
        }
        $pulled = @()
        foreach ($f in $editorFiles) {
            $from = Join-Path $dst $f
            $to = Join-Path $src $f
            if (-not (Test-Path -LiteralPath $from)) { continue }
            if ((Test-Path -LiteralPath $to) -and (Get-Digest $from) -eq (Get-Digest $to)) { continue }
            if ($textTypes -contains [IO.Path]::GetExtension($f).ToLowerInvariant()) { [IO.File]::WriteAllText($to, (Read-Text $from), $utf8) }
            else { Copy-Item -LiteralPath $from -Destination $to -Force }
            $pulled += $f
        }
        if ($pulled.Count) { Write-Host ('Pulled into the repo: ' + ($pulled -join ', ')) }
        else { Write-Host 'Nothing to pull: the repo already has what the editor wrote.' }

        $newId = [string](Get-Prop $theirs 'workshopid')
        if (-not $newId) { Write-Warning 'The engine copy has no workshopid: has it been published?' }
        elseif ($wid -and $newId -ne $wid) { Write-Warning "workshopid went from $wid to ${newId}: the editor made a new Workshop item instead of updating $wid." }
        $oldPreview = [string](Get-Prop $project 'preview')
        if ($preview -and $oldPreview -and $preview -ne $oldPreview) { Write-Warning "The preview is now $preview; drop the old one: git rm wallpapers/$Name/$oldPreview" }

        Invoke-Checks
        if ($pulled.Count) {
            git -C $repo --no-pager diff --stat -- "wallpapers/$Name"
            Write-Host ('Commit it: git commit -m "chore({0}): sync project.json with the Workshop update" -- wallpapers/{0}' -f $Name)
        }
        Show-Workshop $newId $theirs
    }
}
