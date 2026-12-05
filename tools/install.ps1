<#
.SYNOPSIS
    Copies a wallpaper from this repo into Wallpaper Engine and shows it.

.DESCRIPTION
    Mirrors wallpapers\<Name> into <Wallpaper Engine>\projects\myprojects\lobo-<Name>, the folder
    Wallpaper Engine lists as your own wallpapers, then asks Wallpaper Engine to open it.
    No admin rights, no downloads; the only folder it ever writes to or removes is lobo-<Name>.

.EXAMPLE
    pwsh tools\install.ps1                 # copy and apply "reaper"
    pwsh tools\install.ps1 -NoApply        # copy only, pick it in Wallpaper Engine yourself
    pwsh tools\install.ps1 -Monitor 1      # apply to the second monitor
    pwsh tools\install.ps1 -Uninstall      # remove the copy from Wallpaper Engine
#>
[CmdletBinding()]
param(
    [ValidatePattern('^[a-z0-9][a-z0-9-]*$')]
    [string]$Name = 'reaper',
    [switch]$NoApply,
    [switch]$Uninstall,
    [int]$Monitor = -1,
    [string]$EnginePath = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Find-WallpaperEngine {
    $libraries = @()
    foreach ($key in 'HKCU:\Software\Valve\Steam', 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam') {
        $props = Get-ItemProperty -Path $key -ErrorAction SilentlyContinue
        if (-not $props) { continue }
        foreach ($field in 'SteamPath', 'InstallPath') {
            if ($props.PSObject.Properties[$field]) { $libraries += [string]$props.$field }
        }
    }
    $libraries += 'C:\Program Files (x86)\Steam'
    # other Steam libraries are listed in libraryfolders.vdf of the main one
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

function Get-CurrentWallpaper([string]$engine) {
    # best effort, for the "how to go back" hint only
    try {
        $raw = Get-Content -LiteralPath (Join-Path $engine 'config.json') -Raw -Encoding UTF8
        # the first "selectedwallpapers" block is the live one: { "Monitor0": { "file": "..." }, ... }
        $block = [regex]::Match($raw, '"selectedwallpapers"\s*:\s*\{((?:[^{}]|\{[^{}]*\})*)\}')
        if (-not $block.Success) { return @() }
        return @([regex]::Matches($block.Groups[1].Value, '"file"\s*:\s*"([^"]+)"') |
                 ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
    } catch { return @() }
}

$repo = Split-Path -Parent $PSScriptRoot
$src = Join-Path $repo "wallpapers\$Name"
if (-not (Test-Path -LiteralPath (Join-Path $src 'project.json'))) { throw "No wallpaper named '$Name' in $repo\wallpapers" }

$engine = if ($EnginePath) { (Resolve-Path -LiteralPath $EnginePath).Path } else { Find-WallpaperEngine }
$mine = Join-Path $engine 'projects\myprojects'
$dst = Join-Path $mine "lobo-$Name"
# the one folder this script may overwrite or delete; refuse anything that resolves elsewhere
if ([IO.Path]::GetFullPath($dst) -ne (Join-Path ([IO.Path]::GetFullPath($mine)) "lobo-$Name")) { throw "Unexpected target path: $dst" }

if ($Uninstall) {
    if (Test-Path -LiteralPath $dst) {
        Remove-Item -LiteralPath $dst -Recurse -Force
        Write-Host "Removed $dst"
    } else {
        Write-Host "Nothing to remove: $dst does not exist"
    }
    return
}

New-Item -ItemType Directory -Force -Path $dst | Out-Null
robocopy $src $dst /MIR /R:2 /W:1 /NJH /NJS /NP /NFL /NDL | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }
$global:LASTEXITCODE = 0
Write-Host "Installed: $dst"

if ($NoApply) {
    Write-Host 'Not applied (-NoApply). Find "Lobo" among your own wallpapers in Wallpaper Engine.'
    return
}

$current = @(Get-CurrentWallpaper $engine)
$before = @($current | Where-Object { $_ -notlike "*lobo-$Name*" })
$running = Get-Process -Name wallpaper64, wallpaper32 -ErrorAction SilentlyContinue | Select-Object -First 1
$exe = Join-Path $engine 'wallpaper64.exe'
if ($running -and $running.Name -eq 'wallpaper32') { $exe = Join-Path $engine 'wallpaper32.exe' }

function Send-Control([string]$arguments) {
    # With the engine running, the exe hands the command over and exits; otherwise this call is the engine starting.
    Start-Process -FilePath $exe -ArgumentList "-control $arguments" -Wait:([bool]$running)
}
function Test-WebHost { [bool](Get-Process -Name webwallpaper64, webwallpaper32 -ErrorAction SilentlyContinue) }
function Wait-WebHost([bool]$present, [int]$seconds) {
    $until = (Get-Date).AddSeconds($seconds)
    while ((Test-WebHost) -ne $present -and (Get-Date) -lt $until) { Start-Sleep -Milliseconds 250 }
    return (Test-WebHost) -eq $present
}

$on = if ($Monitor -ge 0) { " -monitor $Monitor" } else { '' }
$open = 'openWallpaper -file "{0}"{1}' -f (Join-Path $dst 'project.json'), $on
if (-not $running) { Write-Host 'Wallpaper Engine is not running; starting it.' }
if ($running -and $before.Count -lt $current.Count) {
    # Already on screen: the engine keeps the loaded page, so close it first to pick up the new files.
    # It ignores an open command sent while the old browser process is still shutting down, hence the wait.
    Send-Control "closeWallpaper$on"
    Wait-WebHost $false 8 | Out-Null
    Start-Sleep -Milliseconds 1500
}
Send-Control $open
if ($running -and -not (Wait-WebHost $true 10)) {
    Send-Control $open
    if (-not (Wait-WebHost $true 10)) {
        throw "Wallpaper Engine did not open lobo-$Name. Pick it by hand in the Wallpaper Engine window (Installed)."
    }
}
Write-Host "Applied: lobo-$Name"
foreach ($file in $before) { Write-Host "Previous wallpaper (to go back): $file" }
