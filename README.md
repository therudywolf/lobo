# lobo

**English** · [Русский](README.ru.md)

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-orange)](LICENSE)
[![checks](https://github.com/therudywolf/lobo/actions/workflows/checks.yml/badge.svg)](https://github.com/therudywolf/lobo/actions/workflows/checks.yml)
[![Steam Workshop: reaper](https://img.shields.io/badge/Steam%20Workshop-reaper-1b2838?logo=steam)](https://steamcommunity.com/sharedfiles/filedetails/?id=3851109590)

Wolf wallpapers for [Wallpaper Engine](https://store.steampowered.com/app/431960/), drawn in ASCII: black, crimson and white. The first one, **reaper**, is a white reaper wolf in front of an eclipse. It is not a video: a 3D scene is ray-marched on the GPU every frame and turned into letters picked by their shape.

*Lobo* is Spanish for "wolf".

![reaper at 3440x1440: the wolf's head in front of the eclipse, a sickle on each side, birch trunks and snow](docs/img/reaper.jpg)

## What it does

- **Moves.** The head follows the cursor and looks around by itself when the cursor rests. The wolf blinks, twitches an ear and breathes.
- **Listens.** With sound playing, the eclipse corona turns into spectrum bars, the eyes and the sickle edges flash on bass and the jaw opens. Wallpaper Engine hands the page a spectrum of 128 numbers about 30 times a second, not the sound itself.
- **Draws letters by shape, not by brightness.** Every cell of the screen gets 6 light samples, and the closest of the 95 printable ASCII characters wins. That is why `"` and `^` line the top edge of a shape and `_` and `.` its bottom. The shapes of the characters are measured at start-up from the system's monospace font.
- **Fits the screen.** The letter size follows the screen: about 90 rows on the short side, so 6 px at 1080p, 8 px at 1440p and 12 px at 2160p. On screens narrower than 2.05:1 the camera backs off so the sickles stay in the frame: 1.15x at 16:9, 1.28x at 16:10, up to 1.9x on a portrait screen.
- **Costs little.** A frame takes 0.8-0.9 ms of an RTX 4070 at 1920x1080, 3440x1440 and 3840x2160 with the automatic letter size, and 1.6 ms at 3440x1440 with 5 px letters (median of four 900-frame runs, `tools/shot.py --bench`). Wallpaper Engine's FPS limit caps the rate; while the engine pauses the wallpaper, the page draws nothing.
- **Runs for weeks.** The animation clock starts over every 4 hours behind a one-second dip to black, so the shaders never see a large time value and their float precision does not wear down.

Close up, at 8 px letters:

![a 1200x640 crop at full size: the wolf's muzzle and red eyes made of letters](docs/img/reaper-closeup.jpg)

## Settings

17 settings in Wallpaper Engine's panel, labelled in English and Russian. Four of the combinations:

![four variants: hood up with the blood moon; embers; rain without sickles; the pixel style](docs/img/reaper-variants.jpg)

| Setting | What it does |
|---|---|
| Scheme color | the accent colour, crimson by default |
| Light color | fur, steel and snow |
| Style | ASCII, or pixels (a 2x3 dot grid per cell) |
| Letter size | Auto, or 5 to 16 px: smaller is finer and costs more |
| Hood up | the hood on the head or thrown back |
| Sickles | shown or hidden |
| Behind the wolf | eclipse, blood moon or nothing |
| Forest at the edges | birch trunks on both sides |
| Weather | snow, embers, rain or clear, with its strength from 0 to 200 |
| Haze | fog behind the wolf, 0 to 200 |
| Follow the cursor, React to sound | on or off |
| Letter shimmer, Grain, Glow, Darker edges | 0 to 100 |

## What is not here

- **No network and no storage.** A Content-Security-Policy in `index.html` blocks every request and every script from outside the wallpaper's folder; no cookies, `localStorage` or IndexedDB. `tools/check.py` fails the build if a network, storage or `eval` call shows up. Details: [SECURITY.md](SECURITY.md).
- **No third-party code, no build step, no shipped font.** Two plain scripts and an HTML page; the letters come from Cascadia Mono, Consolas or Lucida Console already on the system.
- **Nothing from the film.** See [Fan art](#fan-art).
- **Local files that stay out of git:** renders (`shots/`), Wallpaper Engine's own `config.json` (it holds Windows and Steam account names and local paths), logs, `dist/`. They are in `.gitignore`.
- **Other platforms.** Tried in Wallpaper Engine on Windows 11 only; for development the page runs in Chrome or Edge.

## Install

You need Wallpaper Engine from Steam and a graphics card with WebGL2. Only an RTX 4070 has been measured.

The easy way: [subscribe to reaper in the Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3851109590). Wallpaper Engine downloads it and keeps it up to date.

From the [latest release](https://github.com/therudywolf/lobo/releases/latest): download `lobo-<version>.zip`, check it against `SHA256SUMS` (`Get-FileHash lobo-<version>.zip`), unpack it and run the installer from the unpacked folder. The zip is rebuilt bit for bit from its tag on any OS: `git checkout v<version>` and `python tools/package.py` print the same SHA-256. From git:

```powershell
git clone https://github.com/therudywolf/lobo.git
cd lobo
powershell -ExecutionPolicy Bypass -File tools\install.ps1
```

The script copies the wallpaper to `<Wallpaper Engine>\projects\myprojects\lobo-reaper` and switches it on. It asks for no admin rights, downloads nothing and writes nowhere else. `-ExecutionPolicy Bypass` applies to this one run only. Windows PowerShell 5.1 and PowerShell 7 both work.

```powershell
powershell -ExecutionPolicy Bypass -File tools\install.ps1 -NoApply     # copy only, pick it under "Installed"
powershell -ExecutionPolicy Bypass -File tools\install.ps1 -Monitor 1   # on the second monitor
powershell -ExecutionPolicy Bypass -File tools\install.ps1 -Uninstall   # remove the copy
```

Without the script: copy `wallpapers\reaper` to `<Steam library>\steamapps\common\wallpaper_engine\projects\myprojects\lobo-reaper` and pick it in Wallpaper Engine. To go back to your old wallpaper, pick it in Wallpaper Engine; the script prints which ones were on before.

## How it works

Three WebGL2 passes, in [`wallpapers/reaper/js/shaders.js`](wallpapers/reaper/js/shaders.js):

1. **Scene.** The wolf, the cloak and the sickles are signed distance functions, ray-marched into a small buffer with 2x3 samples per future letter. The buffer holds light, not colour: white light, accent light and glow.
2. **Select.** For every cell the 6 samples are compared with the shapes of all 95 characters, and the closest one wins. A little random jitter lets close shapes take turns: that is the shimmer.
3. **Composite.** The letters are drawn from an atlas at the screen's own resolution, then the glow and the vignette.

[`js/main.js`](wallpapers/reaper/js/main.js) does the rest: layout, animation, sound, settings. [`project.json`](wallpapers/reaper/project.json) is what Wallpaper Engine reads: settings, translations, preview.

## Development

No build: open `wallpapers/reaper/index.html` from disk in Chrome or Edge. Query parameters:

| Parameter | What it does |
|---|---|
| `t=12` | freeze time: the same frame on every load |
| `mx=0.4&my=-0.2` | where the wolf looks, -1 to 1 |
| `hood=1`, `halo=moon`, `weather=rain`, `sickles=0`, `style=dots`, `cell=6` | the panel's settings |
| `zoom=1.3` | override the zoom picked from the screen shape |
| `debug=scene` | the raw scene buffer, without letters |
| `cy`, `cp`, `cd` | camera yaw, pitch and distance |
| `audio=sim` | a fake beat instead of sound |
| `hud=1` | a text overlay: FPS, letter grid, zoom, mouse and sound events, settings calls |

Screenshots and timing from the command line (Pillow and Chrome or Edge):

```powershell
python tools/shot.py --out shots/a.png --size 1920x1080 --query "t=12&hood=1" --fit 1600
python tools/shot.py --out shots/a.png --bench 900          # ms per frame
```

In Wallpaper Engine itself:

- Settings can be changed from the command line. Pass the argument as one verbatim string, or PowerShell escapes the quotes and the engine ignores the command without a word:

  ```powershell
  Start-Process "<Wallpaper Engine>\wallpaper64.exe" -ArgumentList '-control applyProperties -properties RAW~({"weather":"rain","hud":true})~END'
  ```

- `hud` there is a hidden switch for the same overlay as `?hud=1`: it shows which FPS limit the engine sent and whether mouse and sound events arrive.
- A frozen picture with a frozen overlay is the engine's pause rule for maximised and full-screen windows, not a hung page.
- After an edit, run the installer again: it closes and reopens a wallpaper that is already on, or the engine keeps the old page.

An update of the Steam Workshop item is published from Wallpaper Engine's editor; [`tools/workshop.ps1`](tools/workshop.ps1) does the rest of the round trip:

```powershell
powershell -ExecutionPolicy Bypass -File tools\workshop.ps1 status   # repo vs the engine's copy, and the item as Steam reports it
powershell -ExecutionPolicy Bypass -File tools\workshop.ps1 push     # checks, install, the page text on the clipboard, the editor steps
powershell -ExecutionPolicy Bypass -File tools\workshop.ps1 pull     # after publishing: take back the project.json and preview the editor rewrote
```

Step by step (in Russian): [docs/WORKSHOP.md](docs/WORKSHOP.md).

## Checks

```powershell
python tools/check.py                      # 97 checks: project.json, translations, CSP, banned APIs, JS syntax, Workshop links, ASCII scripts
gitleaks dir . --config .gitleaks.toml     # secrets; also a pre-commit hook and a CI job
python tools/package.py                    # dist/lobo-<version>.zip and dist/SHA256SUMS
```

CI runs `tools/check.py` and gitleaks on every push and pull request.

## Repository layout

```text
wallpapers/reaper/      the wallpaper: index.html, js/shaders.js, js/main.js, project.json, preview.jpg
tools/install.ps1       copy into Wallpaper Engine and switch on
tools/shot.py           headless screenshots and frame timing
tools/check.py          static checks
tools/package.py        release zip
tools/workshop.ps1      Workshop round trip for the maintainer: status, push, pull
docs/                   pictures for this README, STATUS.md and WORKSHOP.md (Russian, for the maintainer)
```

## Fan art

The wolf in **reaper** is fan art inspired by Death from DreamWorks Animation's *Puss in Boots: The Last Wish* (2022). This project is not affiliated with or endorsed by DreamWorks Animation. No frames, models, textures or sound from the film are used: the scene is built from signed distance functions written for this project.

## Changelog

[CHANGELOG.md](CHANGELOG.md).

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE): source-available, not open source in the OSI sense. You may use, change and share it for any non-commercial purpose, forks included, as long as the [NOTICE](NOTICE) line comes along. Selling it or using it commercially is not allowed. Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md).
