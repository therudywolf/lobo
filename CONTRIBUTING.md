# Contributing

Issues and pull requests are welcome. For a bug, give the Wallpaper Engine version, the graphics card, the screen size and the settings you changed, and a screenshot with the overlay on (`hud`, see the README's Development section): it shows the FPS limit, the letter grid and whether mouse and sound events arrive. Do not attach Wallpaper Engine's `config.json` or logs: they hold Windows and Steam account names and local paths.

## Development

```powershell
uv tool install pre-commit        # or: pip install pre-commit
pre-commit install                # gitleaks, private-key, large-file and JSON checks on each commit
python tools/check.py             # must pass; CI runs it on every push and pull request
powershell -ExecutionPolicy Bypass -File tools\install.ps1     # try it in Wallpaper Engine
```

There is no build. Open `wallpapers/<name>/index.html` from disk in Chrome or Edge; the query parameters are in the README. `tools/shot.py` takes screenshots and times frames without a window.

Rules for a wallpaper, old or new (`wallpapers/<name>/`):

- No network, no storage, no third-party code. The Content-Security-Policy in `index.html` stays as it is; `tools/check.py` checks it and the scripts.
- Every setting in `project.json` has a `ui_` label translated in every language block (`en-us` and `ru-ru` for now), and `main.js` reads exactly the settings that `project.json` declares.
- The preview stays under 1 MB (the Workshop limit).
- Show the change: a screenshot from `tools/shot.py` at 16:9 and 21:9, and the frame time before and after (`--bench 900`) if the shaders changed.

Commits: `type(scope): summary` (conventional commits), imperative mood, one line up to 72 characters, in English.

## Licence

By contributing you license your work under the PolyForm Noncommercial License 1.0.0, like the rest of the project (see [LICENSE](LICENSE)).
