"""Static checks for the wallpapers: what CI runs and what to run before a commit.

    python tools/check.py

For every wallpaper in wallpapers/<name>/:
  - project.json parses, describes a web wallpaper and points at files that exist; the preview fits the
    Workshop limit of 1 MB;
  - every property is well formed (combo default among its options, slider default inside its range);
  - every ui_ label is translated in every language block, and the blocks hold the same keys;
  - project.json and main.js agree on the property names;
  - index.html carries the Content-Security-Policy that keeps the page offline and loads scripts only from
    its own folder;
  - no network, storage or eval API appears in the scripts;
  - node --check accepts every script (skipped with a note when node is not installed);
  - once it is in the Steam Workshop (workshopid in project.json), both READMEs link to that item.
And for the repository: VERSION is semver and CHANGELOG.md has a section for it; NOTICE has its Required Notice;
the PowerShell scripts in tools/ are plain ASCII (Windows PowerShell 5.1 reads a script without a BOM as ANSI).
Standard library only.
"""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WALLPAPERS = ROOT / "wallpapers"

PROPERTY_TYPES = {"color", "slider", "bool", "combo", "textinput", "file", "directory", "text"}
BUILTIN_LABEL = "ui_browse_properties_"    # labels Wallpaper Engine translates itself
DEV_ONLY = {"hud"}                         # main.js reads it, project.json leaves it out on purpose
PREVIEW_LIMIT = 1024 * 1024
CSP_REQUIRED = ["default-src 'none'", "connect-src 'none'", "script-src 'self'"]
FORBIDDEN = {
    "network": r"\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|\bimport\s*\(|serviceWorker",
    "storage": r"localStorage|sessionStorage|indexedDB|document\.cookie|caches\.open",
    "eval": r"\beval\s*\(|new\s+Function\s*\(|setTimeout\s*\(\s*['\"`]",
}


class Checks:
    def __init__(self):
        self.count = 0
        self.failed = []

    def ok(self, condition, what):
        self.count += 1
        if not condition:
            self.failed.append(what)
        return bool(condition)


def labels_of(prop):
    yield prop.get("text", "")
    for option in prop.get("options", []):
        yield str(option.get("label", ""))


def check_project(c, name, folder):
    path = folder / "project.json"
    try:
        project = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        c.ok(False, f"{name}: project.json does not parse: {e}")
        return None
    c.ok(project.get("type") == "web", f"{name}: type is not web")
    entry = folder / str(project.get("file", ""))
    c.ok(project.get("file") and entry.is_file(), f"{name}: file {project.get('file')!r} is missing")
    c.ok(bool(project.get("title")), f"{name}: no title")
    preview = folder / str(project.get("preview", ""))
    if c.ok(project.get("preview") and preview.is_file(), f"{name}: preview {project.get('preview')!r} is missing"):
        size = preview.stat().st_size
        c.ok(size <= PREVIEW_LIMIT, f"{name}: preview is {size} bytes, the Workshop takes up to {PREVIEW_LIMIT}")

    general = project.get("general", {})
    props = general.get("properties", {})
    c.ok(isinstance(props, dict) and props, f"{name}: no properties")
    for key, prop in props.items():
        where = f"{name}: property {key}"
        c.ok(prop.get("type") in PROPERTY_TYPES, f"{where}: unknown type {prop.get('type')!r}")
        c.ok(bool(prop.get("text")), f"{where}: no text")
        if prop.get("type") == "combo":
            values = [str(o.get("value")) for o in prop.get("options", [])]
            c.ok(values and str(prop.get("value")) in values, f"{where}: default {prop.get('value')!r} not among {values}")
            c.ok(len(values) == len(set(values)), f"{where}: repeated option values")
        if prop.get("type") == "slider":
            lo, hi, v = prop.get("min"), prop.get("max"), prop.get("value")
            c.ok(all(isinstance(x, (int, float)) for x in (lo, hi, v)) and lo <= v <= hi,
                 f"{where}: slider default {v} outside {lo}..{hi}")

    used = {label for prop in props.values() for label in labels_of(prop)
            if label.startswith("ui_") and not label.startswith(BUILTIN_LABEL)}
    loc = general.get("localization", {})
    if used:
        c.ok("en-us" in loc, f"{name}: ui_ labels but no en-us block (the fallback language)")
    for lang, table in loc.items():
        c.ok(re.fullmatch(r"[a-z]{2}-[a-z]{2,3}", lang), f"{name}: language code {lang!r} is not like en-us")
        missing = sorted(used - set(table))
        unused = sorted(set(table) - used)
        c.ok(not missing, f"{name}: {lang} lacks {missing}")
        c.ok(not unused, f"{name}: {lang} has unused {unused}")
        c.ok(all(k.startswith("ui_") for k in table), f"{name}: {lang} has keys without the ui_ prefix")
        c.ok(all(str(v).strip() for v in table.values()), f"{name}: {lang} has empty translations")
    return project


def check_page(c, name, folder, project):
    html_path = folder / "index.html"
    if not c.ok(html_path.is_file(), f"{name}: index.html is missing"):
        return []
    html = html_path.read_text(encoding="utf-8")
    csp = re.search(r'<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"', html, re.I)
    if c.ok(csp, f"{name}: index.html has no Content-Security-Policy meta tag"):
        policy = csp.group(1)
        for directive in CSP_REQUIRED:
            c.ok(directive in policy, f"{name}: CSP lacks {directive}")
        c.ok("unsafe-eval" not in policy and not re.search(r"script-src[^;]*'unsafe-inline'", policy),
             f"{name}: CSP allows eval or inline scripts")
    scripts = re.findall(r"<script\b([^>]*)>(.*?)</script>", html, re.I | re.S)
    files = []
    for attrs, body in scripts:
        src = re.search(r'src="([^"]+)"', attrs)
        c.ok(src and not body.strip(), f"{name}: inline script in index.html")
        if src:
            rel = src.group(1)
            target = (folder / rel).resolve()
            inside = folder.resolve() in target.parents
            c.ok(inside and "://" not in rel and target.is_file(), f"{name}: script {rel!r} is not a file of this wallpaper")
            if inside and target.is_file():
                files.append(target)
    c.ok(files, f"{name}: index.html loads no scripts")

    for js in sorted(folder.rglob("*.js")):
        text = js.read_text(encoding="utf-8")
        for what, pattern in FORBIDDEN.items():
            hit = re.search(pattern, text)
            c.ok(not hit, f"{name}: {js.relative_to(folder)} uses a {what} API: {hit.group(0) if hit else ''}")

    main = folder / "js" / "main.js"
    if main.is_file() and project:
        text = main.read_text(encoding="utf-8")
        block = re.search(r"applyUserProperties\s*\(\s*p\s*\)\s*\{(.*?)\n    \},", text, re.S)
        if c.ok(block, f"{name}: main.js has no applyUserProperties(p) block"):
            read = set(re.findall(r"\bp\.([A-Za-z_]\w*)", block.group(1)))
            declared = set(project.get("general", {}).get("properties", {}))
            c.ok(not (declared - read), f"{name}: main.js ignores {sorted(declared - read)}")
            c.ok(not (read - declared - DEV_ONLY), f"{name}: main.js reads undeclared {sorted(read - declared - DEV_ONLY)}")
    return sorted(set(files) | set(folder.rglob("*.js")))


def check_workshop(c, name, project):
    wid = project.get("workshopid") if project else None
    if wid is None:
        return
    c.ok(isinstance(wid, str) and wid.isdigit(), f"{name}: workshopid {wid!r} is not a string of digits")
    url = project.get("workshopurl")
    c.ok(url is None or str(url).endswith(f"/{wid}"), f"{name}: workshopurl {url!r} does not end in /{wid}")
    for readme in ("README.md", "README.ru.md"):
        text = (ROOT / readme).read_text(encoding="utf-8") if (ROOT / readme).is_file() else ""
        c.ok(f"steamcommunity.com/sharedfiles/filedetails/?id={wid}" in text,
             f"{name}: {readme} does not link Workshop item {wid}")


def check_syntax(c, scripts):
    node = shutil.which("node")
    if not node:
        print("note: node is not installed, JavaScript syntax not checked")
        return
    for js in scripts:
        r = subprocess.run([node, "--check", str(js)], capture_output=True, text=True)
        c.ok(r.returncode == 0, f"node --check {js.relative_to(ROOT)}: {r.stderr.strip()}")


def check_repo(c):
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip() if (ROOT / "VERSION").is_file() else ""
    c.ok(re.fullmatch(r"\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?", version), f"VERSION {version!r} is not semver")
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8") if (ROOT / "CHANGELOG.md").is_file() else ""
    c.ok(version and f"## [{version}]" in changelog, f"CHANGELOG.md has no section ## [{version}]")
    notice = (ROOT / "NOTICE").read_text(encoding="utf-8") if (ROOT / "NOTICE").is_file() else ""
    c.ok(re.search(r"^Required Notice: Copyright \(c\) \d{4} ", notice, re.M), "NOTICE has no Required Notice line")
    for script in sorted((ROOT / "tools").glob("*.ps1")):
        c.ok(script.read_bytes().isascii(), f"tools/{script.name} is not plain ASCII: Windows PowerShell 5.1 would misread it")


def main():
    c = Checks()
    folders = sorted(p for p in WALLPAPERS.iterdir() if p.is_dir()) if WALLPAPERS.is_dir() else []
    c.ok(folders, "no wallpapers found")
    scripts = []
    for folder in folders:
        project = check_project(c, folder.name, folder)
        scripts += check_page(c, folder.name, folder, project)
        check_workshop(c, folder.name, project)
    check_syntax(c, scripts)
    check_repo(c)
    if c.failed:
        print(f"{len(c.failed)} of {c.count} checks failed:")
        for f in c.failed:
            print("  - " + f)
        sys.exit(1)
    print(f"{c.count} checks passed ({len(folders)} wallpaper{'s' if len(folders) != 1 else ''}, {len(scripts)} scripts)")


if __name__ == "__main__":
    main()
