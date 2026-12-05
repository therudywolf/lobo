# Security / Безопасность

**[English](#english) | [Русский](#русский)**

<a name="english"></a>
## English

Report security issues privately, not in a public issue: a GitHub security advisory for this repository, or e-mail itsrudywolf@gmail.com, or Telegram t.me/rudy_wolf. Say what and where (file, version) and how to reproduce. Do not attach Wallpaper Engine's `config.json` or logs: they hold your Windows and Steam account names and local paths.

Only the latest release and the latest commit on `main` get fixes.

### What a wallpaper can reach

A Wallpaper Engine web wallpaper is a local HTML page that the engine runs all day in its embedded browser (CEF). The page gets the cursor position, a spectrum of the sound the engine takes from the output device (128 numbers per update, not the sound itself) and the values from the settings panel. So the question is what the page does with that and where it could send it.

### Guarantees and what enforces them

| What | Enforced by | How to check |
|---|---|---|
| No network | `Content-Security-Policy` in `index.html`: `default-src 'none'`, `connect-src 'none'`, scripts only from the wallpaper's folder. The browser itself blocks `fetch`, WebSocket, outside images, fonts and frames, even if such code appears | `python tools/check.py` checks the policy and fails on `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `import()` |
| No outside resources | Shaders are strings in `js/shaders.js`, the font is a system one, the letter atlas is drawn at start-up | The wallpaper folder holds only `index.html`, `js/`, `project.json`, `preview.jpg` |
| No storage | No cookies, `localStorage`, `sessionStorage`, IndexedDB or file APIs | `python tools/check.py` fails on any of them |
| No third-party code | No libraries, no build, no `eval`; the CSP forbids inline scripts and `eval` | No `node_modules`, `package.json` or minified files in the repository |
| The installer writes to one place | `tools/install.ps1` mirrors the wallpaper folder into `<Wallpaper Engine>\projects\myprojects\lobo-<name>` and checks that the path resolved there; no admin rights, no downloads | Read the script: it is short |
| No secrets in the repository | `.gitignore`, `.gitleaks.toml` (default rules plus a ban on paths like `C:\Users\<name>\`), a pre-commit hook, a CI job; GitHub secret scanning with push protection is on | `gitleaks dir . --config .gitleaks.toml` |

### Not covered

- Wallpaper Engine and its CEF: the wallpaper runs inside them and inherits their flaws and settings.
- Other wallpapers from the Workshop: the guarantees above cover the files of this repository only.
- A changed copy: if someone edits `index.html` in the engine's folder and removes the CSP, nothing holds. The installed copy should match the repository (`tools/install.ps1` overwrites it).
- `tools/shot.py` is a development tool: it starts a local Chrome or Edge headless with a throwaway profile and opens only a file from disk or `127.0.0.1`. It plays no part in the wallpaper.

### If something goes wrong

1. Remove the wallpaper: `powershell -ExecutionPolicy Bypass -File tools\install.ps1 -Uninstall`, or delete the `lobo-<name>` folder in `projects\myprojects`.
2. Compare the installed copy with the repository and write to the contacts above.

<a name="русский"></a>
## Русский

О проблемах безопасности пишите лично, не в открытый issue: security advisory этого репозитория, почта itsrudywolf@gmail.com или Telegram t.me/rudy_wolf. Укажите что и где (файл, версия) и как воспроизвести. Не прикладывайте `config.json` и логи Wallpaper Engine: в них имена ваших учёток Windows и Steam и локальные пути.

Исправления выходят только для последнего выпуска и последнего коммита в `main`.

### К чему у обоев есть доступ

Обои Wallpaper Engine типа «web» — локальная HTML-страница, которую движок круглосуточно крутит во встроенном браузере (CEF). Странице доступны положение курсора, спектр звука, который движок снимает с устройства вывода (128 чисел за обновление, не сам звук), и значения настроек из панели. Поэтому главный вопрос: что страница с этим делает и куда может это отправить.

### Гарантии и чем они обеспечены

| Что | Чем обеспечено | Как проверить |
|---|---|---|
| Нет сети | `Content-Security-Policy` в `index.html`: `default-src 'none'`, `connect-src 'none'`, скрипты только из своей папки. Браузер сам блокирует `fetch`, WebSocket, внешние картинки, шрифты и фреймы, даже если такой код появится | `python tools/check.py` проверяет политику и падает на `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `import()` |
| Нет внешних ресурсов | Шейдеры лежат строками в `js/shaders.js`, шрифт системный, атлас символов рисуется при старте | В папке обоев только `index.html`, `js/`, `project.json`, `preview.jpg` |
| Нет хранения | Не используются cookies, `localStorage`, `sessionStorage`, IndexedDB, файловые API | `python tools/check.py` падает на любом из них |
| Нет чужого кода | Ни библиотек, ни сборки, ни `eval`; CSP запрещает инлайновые скрипты и `eval` | В репозитории нет `node_modules`, `package.json`, минифицированных файлов |
| Установщик пишет в одно место | `tools/install.ps1` зеркалит папку обоев в `<Wallpaper Engine>\projects\myprojects\lobo-<имя>` и проверяет, что путь разрешился именно туда; прав администратора не просит, ничего не скачивает | Прочитать скрипт: он короткий |
| Секретов в репозитории нет | `.gitignore`, `.gitleaks.toml` (стандартные правила плюс запрет путей вида `C:\Users\<имя>\`), хук pre-commit, задача CI; сканирование секретов GitHub с защитой при push включено | `gitleaks dir . --config .gitleaks.toml` |

### Что не покрыто

- Сам Wallpaper Engine и его CEF: обои работают внутри них и наследуют их уязвимости и настройки.
- Чужие обои из Workshop: гарантии выше относятся только к файлам этого репозитория.
- Изменённая копия: если кто-то правит `index.html` в папке движка и убирает CSP, гарантий нет. Поставленная копия должна совпадать с репозиторием (`tools/install.ps1` её перезаписывает).
- `tools/shot.py` — инструмент разработки: запускает локальный Chrome или Edge без окна с одноразовым профилем и открывает только файл с диска или `127.0.0.1`. На работу обоев не влияет.

### Если что-то пошло не так

1. Убрать обои из движка: `powershell -ExecutionPolicy Bypass -File tools\install.ps1 -Uninstall` или удалить папку `lobo-<имя>` в `projects\myprojects`.
2. Сверить поставленную копию с репозиторием и написать по контактам выше.
