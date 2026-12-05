"""Dev helper: render a wallpaper in headless Chrome and save PNGs.

    python tools/shot.py --out shots/a.png --query "t=12&mx=0.4" --crop 1100,150,1240,1000

Loads index.html straight from disk, the way Wallpaper Engine does. Needs Pillow and Chrome or Edge.
The page is frozen with ?t=<seconds>, so the same query always gives the same picture.
"""
from __future__ import annotations

import argparse
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

from PIL import Image

CANDIDATES = [
    os.environ.get("LOBO_CHROME", ""),
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


def find_browser() -> str:
    for path in CANDIDATES:
        if path and pathlib.Path(path).is_file():
            return path
    sys.exit("no Chrome or Edge found; set LOBO_CHROME")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", required=True, help="PNG to write")
    ap.add_argument("--query", default="t=12", help="query string for index.html")
    ap.add_argument("--size", default="3440x1440")
    ap.add_argument("--wallpaper", default="reaper", help="folder under wallpapers/")
    ap.add_argument("--http", default="", metavar="PORT", help="load from http://127.0.0.1:PORT instead of from disk")
    ap.add_argument("--budget", default="3000", help="virtual time budget, ms")
    ap.add_argument("--fit", type=int, default=0, help="also save <out>_fit.png no wider than this")
    ap.add_argument("--crop", action="append", default=[], help="x,y,w,h[,scale] saved as <out>_cN.png")
    ap.add_argument("--jpeg", default="", help="also save a JPEG copy here (for preview.jpg)")
    ap.add_argument("--jpeg-width", type=int, default=0, help="downscale the JPEG copy to this width")
    ap.add_argument("--bench", type=int, default=0, help="no screenshot: time this many frames and print ms/frame")
    args = ap.parse_args()

    out = pathlib.Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    width, height = args.size.lower().split("x")
    # a throwaway profile per run: no stale cached scripts, and runs can go in parallel
    profile = pathlib.Path(tempfile.mkdtemp(prefix="lobo-headless-"))
    cmd = [
        find_browser(),
        "--headless=new",
        f"--user-data-dir={profile}",
        "--no-first-run",
        "--disable-extensions",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--ignore-gpu-blocklist",
        "--enable-gpu",
        f"--window-size={width},{height}",
    ]
    page = pathlib.Path(__file__).resolve().parent.parent / "wallpapers" / args.wallpaper / "index.html"
    if not page.is_file():
        sys.exit(f"no such wallpaper: {page}")
    base = f"http://127.0.0.1:{args.http}/index.html" if args.http else page.as_uri()
    url = f"{base}?{args.query}"
    if args.bench:
        # real time, not virtual: the page times its own frames and writes the result into the DOM
        cmd += ["--dump-dom", f"{url}&bench={args.bench}"]
    else:
        cmd += [f"--virtual-time-budget={args.budget}", f"--screenshot={out}", url]
    try:
        done = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
    finally:
        shutil.rmtree(profile, ignore_errors=True)
    if args.bench:
        found = re.search(r'<pre id="err"[^>]*>([^<]*)<', done.stdout)
        print(found.group(1) if found and found.group(1) else f"no result\n{done.stderr[-2000:]}")
        return
    if not out.is_file():
        sys.exit(f"no screenshot written\n{done.stderr[-2000:]}")

    img = Image.open(out).convert("RGB")
    print(f"{out.name}: {img.width}x{img.height}")
    if args.fit and img.width > args.fit:
        fit = img.resize((args.fit, round(img.height * args.fit / img.width)), Image.LANCZOS)
        fit.save(out.with_name(out.stem + "_fit.png"))
    for i, spec in enumerate(args.crop):
        parts = [float(v) for v in spec.split(",")]
        x, y, w, h = (int(v) for v in parts[:4])
        scale = parts[4] if len(parts) > 4 else 1.0
        crop = img.crop((x, y, x + w, y + h))
        if scale != 1.0:
            crop = crop.resize((round(w * scale), round(h * scale)), Image.NEAREST if scale > 1 else Image.LANCZOS)
        crop.save(out.with_name(f"{out.stem}_c{i}.png"))
    if args.jpeg:
        if args.jpeg_width and img.width > args.jpeg_width:
            img = img.resize((args.jpeg_width, round(img.height * args.jpeg_width / img.width)), Image.LANCZOS)
        img.save(args.jpeg, quality=90)


if __name__ == "__main__":
    main()
