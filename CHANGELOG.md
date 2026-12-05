# Changelog

All notable changes to lobo are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **reaper** is in the Steam Workshop: <https://steamcommunity.com/sharedfiles/filedetails/?id=3851109590>.
  Both READMEs link to it, and `tools/check.py` fails if a README loses the link.
- `tools/workshop.ps1` for updating the Workshop item. `status` compares the repo with Wallpaper Engine's
  copy and reads the item from Steam, including whether its page text is still the one in `docs/WORKSHOP.md`;
  `push` runs the checks, installs and puts the page text on the clipboard for the editor's publish dialog,
  and refuses to overwrite what the editor wrote on publishing until `pull` has taken it back;
  `pull` takes back the `project.json` and preview the editor rewrote and refuses to overwrite uncommitted work.
- `tools/check.py` fails on a PowerShell script in `tools/` that is not plain ASCII.

### Changed

- `wallpapers/reaper/project.json` and `preview.jpg` are the files Wallpaper Engine's editor wrote on
  publishing. They carry the `workshopid`, so an update published after `tools/install.ps1` goes to the same
  Workshop item. The editor also renumbered the settings (`order` from 100, plus `index`), set `visibility`
  to public, added content ratings and kept the genre `Animal` only; the preview is its 1024x1024 snapshot.

## [1.0.0] — 2026-12-05

First release: one wallpaper, **reaper**.

### Added

- **reaper**: a white reaper wolf in front of an eclipse, with two sickles. A 3D scene of signed distance
  functions is ray-marched on the GPU every frame into a buffer of 2x3 samples per letter, and every cell gets
  the closest of the 95 printable ASCII characters by shape. WebGL2, no libraries, no build step.
- The head follows the cursor and looks around by itself when the cursor rests; the wolf blinks, twitches an
  ear and breathes. With sound playing, the eclipse corona turns into spectrum bars, the eyes and the sickle
  edges flash on bass and the jaw opens.
- 17 settings in the Wallpaper Engine panel, labelled in English and Russian: accent and light colours, ASCII
  or pixel style, letter size, hood, sickles, eclipse / blood moon / nothing, forest, snow / embers / rain /
  clear and its strength, haze, cursor and sound reaction, shimmer, grain, glow, darker edges.
- Any screen shape: the letter size follows the screen (about 90 rows on the short side: 6 px at 1080p, 8 px
  at 1440p, 12 px at 2160p), and on screens narrower than 2.05:1 the camera backs off so the sickles stay in
  the frame (16:9 1.15x, 16:10 1.28x, portrait up to 1.9x).
- The clock starts over every 4 hours behind a one-second dip to black, so float precision in the shaders
  does not wear down over weeks of uptime.
- `tools/install.ps1` copies a wallpaper into Wallpaper Engine's own projects folder and opens it (`-NoApply`,
  `-Monitor`, `-Uninstall`); `tools/shot.py` renders headless screenshots and times frames; `tools/check.py`
  runs the static checks that CI runs; `tools/package.py` builds the release zip and its SHA-256, byte for byte
  the same on any OS.
- A Content-Security-Policy in `index.html`: no network, scripts only from the wallpaper's own folder.
