# STATUS

Обновлено 05.12.2026.

## Что это

lobo: волчьи обои для Wallpaper Engine (тип «web»), первые и пока единственные — **reaper**: белый волк-жнец на фоне затмения, трёхмерная сцена на функциях расстояния, которая каждый кадр трассируется в WebGL2 и раскладывается на символы ASCII по форме. Без библиотек и сборки. README по умолчанию на английском (`README.md`), русский в `README.ru.md`; этот файл и `docs/WORKSHOP.md` для сопровождающего, на русском. Версия `1.0.0` (`VERSION`, `CHANGELOG.md`). Лицензия PolyForm Noncommercial 1.0.0: source-available, не open source.

Локальный git на ветке `main`, коммитов ещё нет. Репо `therudywolf/lobo` на GitHub нет (имя свободно, проверено `gh repo view`). В Workshop не опубликовано. Обои стоят у владельца в Wallpaper Engine как `myprojects\lobo-reaper`.

## Что проверено (05.12.2026)

| Проверка | Результат |
|---|---|
| `python tools/check.py` | 91 проверка, все проходят. На копии с удалённым переводом, переименованной настройкой и вызовом `fetch` падает ровно на этих четырёх местах |
| Кадр на разных экранах (`tools/shot.py`, Chrome без окна) | После автоотъезда камеры: на 1366x768, 1920x1080, 2560x1600, 3440x1440 и 3840x2160 луна и серпы целиком в кадре; на 1080x1920 волк и луна целиком, серпы срезаны краями (отъезд упирается в 1,9, иначе волк мелкий). 5120x1440 снят до правки: на 32:9 отъезд и так 1,0, всё в кадре |
| Стоимость кадра | RTX 4070, Chrome без окна, Wallpaper Engine на паузе, медиана четырёх прогонов по 900 кадров: 0,76 мс на 1920x1080, 0,92 мс на 3440x1440, 0,81 мс на 3840x2160 (авторазмер символа), 1,59 мс на 3440x1440 при символе 5 px. Короткие прогоны по 120 кадров дают разброс 0,6–3 мс: видеокарта не успевает поднять частоту |
| В Wallpaper Engine | Установлено из распакованного `lobo-1.0.0.zip` через Windows PowerShell 5.1.26100 (`Installed`, `Applied`, код 0). Оверлей `hud`, включённый командой движка: 30,0 fps при лимите 30, холст 3440x1440, сетка 430x90 символов 8x16 px (авто), отъезд 1,00; события мыши и звука приходят. `glyphsize` из движка: `"12"` даёт сетку 286x60 по 12x24 px, `"0"` возвращает авто |
| Подписи настроек | Формат `general.localization` сверен с документацией движка («Property Translation») и с его `ui\dist\scripts\scripts.js` (`insertTranslations` берёт только ключи `ui_`); коды языков взяты из папки `locale` движка: `en-us`, `ru-ru`. Панель настроек глазами не смотрел |
| gitleaks 8.30.1 | Дерево: 0 находок и с конфигом репо, и с голыми правилами по умолчанию. Истории ещё нет |
| pre-commit 4.7.0, `run --all-files` на 28 файлах | `detect-private-key`, `check-added-large-files`, `check-merge-conflict`, `check-json`, `tools/check.py`: прошли. Хук gitleaks пропущен (`SKIP`): он собирается из исходников на Go, сам gitleaks прогнан отдельно. Файлы потом сняты с индекса |
| Ручной поиск по дереву | Нет «claude» (кроме `.claude/` в `.gitignore`, как в других публичных репо), личной почты, путей `C:\Users\<имя>`, имён, путей библиотеки Steam |
| Архив выпуска | `python tools/package.py` дважды подряд даёт один SHA-256; 15 файлов, около 1,1 МБ |
| Ссылки в Markdown | Относительные ссылки и якоря во всех `.md` ведут на существующие файлы и заголовки |
| Личность коммитов | В репо `Rudy Wolf <64037104+therudywolf@users.noreply.github.com>`; глобальный хук `~/.git-hooks/pre-commit` гоняет gitleaks по индексу. Из-за глобального `core.hooksPath` команда `pre-commit install` здесь откажется, и не нужна |

Не проверено: подписи в панели Wallpaper Engine глазами (русские и английские), видеокарты кроме RTX 4070, мониторы не 21:9 вживую (только рендеры), Windows 10, CI на GitHub (репо ещё нет).

## Данные и секреты вне git

Секретов у проекта нет. Вне git: `shots/` (рендеры и снимок из движка), `dist/` (архив выпуска и `SHA256SUMS`), собственный `config.json` движка (в нём имена учёток Windows и Steam и локальные пути), логи, картинки в корне репо (`/*.png`, `/*.jpg`). Всё в `.gitignore`.

## Чек-лист публикации

- [x] защита: `.gitleaks.toml`, `.pre-commit-config.yaml`, строгий `.gitignore`, `SECURITY.md` (EN и RU, строка про secret scanning)
- [x] `LICENSE` (текст PolyForm Noncommercial 1.0.0, тот же файл, что в tg-deleter), `NOTICE` (Required Notice, фан-арт, шрифт), `CONTRIBUTING.md`, `CHANGELOG.md`, `VERSION`
- [x] README на английском и русском: три бейджа, «What is not here», картинки в `docs/img` (каждая меньше 0,5 МБ)
- [x] `.github/workflows/checks.yml` (`tools/check.py` и сборка архива) и `gitleaks.yml` (как в tg-deleter)
- [x] карточка `.github/social-preview.png`, 1280x640, 316 КБ, сделана `social_card.py` из папки аудита по отдельному манифесту
- [x] project.json: подписи `en-us` и `ru-ru`, описание EN и RU, жанры `Animal` и `Fantasy`
- [ ] репо `therudywolf/lobo` (public) с описанием и topics
- [ ] два коммита от владельца без трейлеров: корневой с файлами защиты, затем остальное. Пушить по очереди: тогда workflow приходят во втором push, и gitleaks-action не падает на корневом коммите
- [ ] secret scanning, push protection, private vulnerability reporting, Dependabot alerts; Wiki и Projects выключить
- [ ] карточку загрузить в настройках репо (API нет, только через сайт)
- [ ] выпуск `v1.0.0`: `lobo-1.0.0.zip` и `SHA256SUMS` из `tools/package.py`
- [ ] Workshop: публикует владелец по `docs/WORKSHOP.md`; потом `workshopid` в `project.json` и ссылка в оба README
- [ ] `Projects\Home\REPOS.md`: строку lobo обновить после публикации

## Прежние имена

`freki`: рабочее имя 04–05.12.2026, только локально, без коммитов. Папки `Projects\freki` больше нет.
