"""Builds the release archive: dist/lobo-<version>.zip and dist/SHA256SUMS.

    python tools/package.py

The zip holds what a user needs without git: the wallpapers, the installer, the READMEs with their pictures,
LICENSE, NOTICE, CHANGELOG.md and VERSION, all under one folder lobo-<version>/.

The same tree gives the same bytes on any OS and Python version, so anyone can rebuild a release asset from
its tag and compare it with SHA256SUMS. For that the entries are sorted, text files get LF line ends, every
entry carries the release date from CHANGELOG.md and Unix attributes, and nothing is compressed: deflate
output depends on the zlib build, and the pictures are JPEGs already. Standard library only.
"""
import hashlib
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOP_FILES = ["README.md", "README.ru.md", "LICENSE", "NOTICE", "CHANGELOG.md", "VERSION", "tools/install.ps1"]
TEXT_SUFFIXES = {".html", ".js", ".json", ".md", ".ps1", ".txt", ".css", ""}


def release_files():
    files = [ROOT / f for f in TOP_FILES]
    for folder in ("wallpapers", "docs/img"):          # docs/img: the READMEs show these pictures
        for path in sorted((ROOT / folder).rglob("*")):
            rel = path.relative_to(ROOT)
            if path.is_file() and not any(part.startswith((".", "__")) for part in rel.parts):
                files.append(path)
    missing = [str(f.relative_to(ROOT)) for f in files if not f.is_file()]
    if missing:
        sys.exit(f"missing: {', '.join(missing)}")
    return sorted(files, key=lambda p: p.relative_to(ROOT).as_posix())


def main():
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    m = re.search(rf"^## \[{re.escape(version)}\] — (\d{{4}})-(\d{{2}})-(\d{{2}})", changelog, re.M)
    if not m:
        sys.exit(f"CHANGELOG.md has no dated section for {version}")
    stamp = (int(m.group(1)), int(m.group(2)), int(m.group(3)), 0, 0, 0)

    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    name = f"lobo-{version}"
    archive = dist / f"{name}.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_STORED) as z:
        for path in release_files():
            data = path.read_bytes()
            if path.suffix.lower() in TEXT_SUFFIXES:
                data = data.replace(b"\r\n", b"\n")
            info = zipfile.ZipInfo(f"{name}/{path.relative_to(ROOT).as_posix()}", stamp)
            info.compress_type = zipfile.ZIP_STORED
            info.create_system = 3                 # Unix; ZipInfo picks 0 on Windows and 3 elsewhere
            info.external_attr = 0o644 << 16
            z.writestr(info, data)

    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (dist / "SHA256SUMS").write_text(f"{digest}  {archive.name}\n", encoding="utf-8", newline="\n")
    with zipfile.ZipFile(archive) as z:
        count = len(z.namelist())
    print(f"{archive.relative_to(ROOT)}: {count} files, {archive.stat().st_size // 1024} KB, sha256 {digest}")


if __name__ == "__main__":
    main()
