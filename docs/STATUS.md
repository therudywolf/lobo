# STATUS

Обновлено 05.12.2026.

## Что это

lobo: волчьи обои для Wallpaper Engine (тип «web»), первые и пока единственные — **reaper**: белый волк-жнец на фоне затмения, трёхмерная сцена на функциях расстояния, которая каждый кадр трассируется в WebGL2 и раскладывается на символы ASCII по форме. Без библиотек и сборки. README по умолчанию на английском (`README.md`), русский в `README.ru.md`; этот файл и `docs/WORKSHOP.md` для сопровождающего, на русском. Версия `1.0.0` (`VERSION`, `CHANGELOG.md`). Лицензия PolyForm Noncommercial 1.0.0: source-available, не open source.

Репо [therudywolf/lobo](https://github.com/therudywolf/lobo), публичное с 05.12.2026. Выпуск [v1.0.0](https://github.com/therudywolf/lobo/releases/tag/v1.0.0): аннотированный тег на `990e4b2`, `lobo-1.0.0.zip` (SHA-256 `72c09d067aef0a7b3a77a705459cb713901eac97c9944c5ad165463c94122d42`) и `SHA256SUMS`. В Мастерской Steam с 05.12.2026, публично: [3851109590](https://steamcommunity.com/sharedfiles/filedetails/?id=3851109590), публиковал владелец. Обои стоят у владельца в Wallpaper Engine как `myprojects\lobo-reaper`; `project.json` и `preview.jpg` в репо такие, какими их записал редактор движка при публикации. Обновлять предмет: `tools/workshop.ps1` (`status`, `push`, `pull`), по шагам в `docs/WORKSHOP.md`.

## Что проверено (05.12.2026)

| Проверка | Результат |
|---|---|
| `python tools/check.py` | 97 проверок, все проходят. На копии с удалённым переводом, переименованной настройкой и вызовом `fetch` падает ровно на этих четырёх местах; без ссылок на Мастерскую в README падает на обоих README; с одной буквой не из ASCII в `tools/workshop.ps1` падает ровно на нём |
| `tools/workshop.ps1` | `status` на настоящей копии в движке, Windows PowerShell 5.1.26100 и PowerShell 7.7: пять файлов `same`, предмет публичный, описание на странице совпадает с `docs/WORKSHOP.md`. `pull` и `push` на клоне репо и поддельной папке движка, в обеих версиях: копии одинаковы → «нечего забирать»; чужой `main.js` в движке → отказ; имитация публикации (CRLF, `version` 3, новое превью) → забирает `project.json` (LF, без BOM) и превью, проверки зелёные; незакоммиченная правка → отказ; `push -NoApply` зеркалит копию и кладёт в буфер текст страницы, 2453 символа; новый `workshopid` → предупреждение, и `tools/check.py` падает: ссылки в README ведут на старый предмет. `push` отказывает, не трогая копию: после имитации публикации до `pull` (`project.json` и превью новее в движке), с лишним файлом в копии, с `workshopid` 999 в более старом `project.json` движка; с `-Force` зеркалит и убирает лишний файл. Названия пунктов меню берёт из `locale\ui_ru-ru.json` движка |
| Мастерская Steam (`GetPublishedFileDetails`, 05.12.2026) | Предмет 3851109590 у приложения 431960: публичный, не заблокирован, название `Lobo · Reaper — ASCII wolf`, 902 758 байт. Теги: Web, Animal, Wallpaper, Audio responsive, Customizable, Dynamic resolution, Everyone. Описание заменено на сайте текстом из `docs/WORKSHOP.md` (BBCode, EN и RU, строка про фан-арт, ссылка на GitHub): API отдаёт его символ в символ, на странице два заголовка и два списка. `index.html` и оба скрипта в копии движка побайтно как в репо. В тот же день движок прислал письмо, что работа помечена «несовместимой»: по его справке это антиспам-проверка загрузок, снимается сама за несколько часов. В ответе API её не видно (публичный, `banned` 0, теги прежние) |
| Кадр на разных экранах (`tools/shot.py`, Chrome без окна) | После автоотъезда камеры: на 1366x768, 1920x1080, 2560x1600, 3440x1440 и 3840x2160 луна и серпы целиком в кадре; на 1080x1920 волк и луна целиком, серпы срезаны краями (отъезд упирается в 1,9, иначе волк мелкий). 5120x1440 снят до правки: на 32:9 отъезд и так 1,0, всё в кадре |
| Стоимость кадра | RTX 4070, Chrome без окна, Wallpaper Engine на паузе, медиана четырёх прогонов по 900 кадров: 0,76 мс на 1920x1080, 0,92 мс на 3440x1440, 0,81 мс на 3840x2160 (авторазмер символа), 1,59 мс на 3440x1440 при символе 5 px. Короткие прогоны по 120 кадров дают разброс 0,6–3 мс: видеокарта не успевает поднять частоту |
| В Wallpaper Engine | Установлено из распакованного `lobo-1.0.0.zip` через Windows PowerShell 5.1.26100 (`Installed`, `Applied`, код 0). Оверлей `hud`, включённый командой движка: 30,0 fps при лимите 30, холст 3440x1440, сетка 430x90 символов 8x16 px (авто), отъезд 1,00; события мыши и звука приходят. `glyphsize` из движка: `"12"` даёт сетку 286x60 по 12x24 px, `"0"` возвращает авто |
| Подписи настроек | Формат `general.localization` сверен с документацией движка («Property Translation») и с его `ui\dist\scripts\scripts.js` (`insertTranslations` берёт только ключи `ui_`); коды языков взяты из папки `locale` движка: `en-us`, `ru-ru`. Панель настроек глазами не смотрел |
| gitleaks 8.30.1 | Дерево: 0 находок и с конфигом репо, и с голыми правилами по умолчанию. Вся история перед каждым push (`gitleaks git`, последний раз 8 коммитов до `5ff767a`): 0 находок. Правило `wireguard-key` ловит выдуманный ключ WireGuard (`PrivateKey = …`) и молчит на дереве репо. У GitHub 0 оповещений secret scanning и 0 Dependabot |
| pre-commit 4.7.0, `run --all-files` на 28 файлах | `detect-private-key`, `check-added-large-files`, `check-merge-conflict`, `check-json`, `tools/check.py`: прошли. Хук gitleaks пропущен (`SKIP`): он собирается из исходников на Go, сам gitleaks прогнан отдельно. Файлы потом сняты с индекса |
| Ручной поиск по дереву | Нет «claude» (кроме `.claude/` в `.gitignore`, как в других публичных репо), личной почты, путей `C:\Users\<имя>`, имён, путей библиотеки Steam |
| Архив выпуска | `python tools/package.py`: 15 файлов, 1250 КБ, SHA-256 `72c09d06…` один и тот же на Windows (Python 3.12), в Docker `python:3.14-slim`, в CI на Ubuntu и из чистого клона тега `v1.0.0`. Архив, скачанный обратно из выпуска, совпадает, `digest` ассета у GitHub тот же |
| CI на GitHub | `checks` и `Secret scan` зелёные на `505dabb` и `990e4b2`; `checks` печатает тот же SHA-256 архива |
| Настройки репо (API) | public; Wiki, Projects и Discussions выключены; 9 topics; secret scanning, push protection, private vulnerability reporting, Dependabot alerts и security updates включены, как в tg-deleter и OneToThree; карточка загружена (`usesCustomOpenGraphImage: true`). Лицензию GitHub не распознаёт (`NOASSERTION`), у tg-deleter с тем же `LICENSE` так же |
| Ссылки в Markdown | Относительные ссылки и якоря во всех `.md` ведут на существующие файлы и заголовки |
| Личность коммитов | В репо `Rudy Wolf <64037104+therudywolf@users.noreply.github.com>`; глобальный хук `~/.git-hooks/pre-commit` гоняет gitleaks по индексу. Из-за глобального `core.hooksPath` команда `pre-commit install` здесь откажется, и не нужна |
| Правила владельца для репо | Сверено 05.12.2026: ветка `main`; описание на GitHub в одну строку по-английски, 9 topics; README на английском и русском с переключателем, один заголовок H1, «What is not here», проверки с числом, ссылка на CHANGELOG; `LICENSE` с `NOTICE`, `SECURITY.md` EN и RU, файлы защиты, этот файл. Тогда же дотянуто: в `.gitignore` ключи SSH, `*.kdbx` и дампы (`*.bin`, `*.hex`, `*.img`, `*.csv`), в `.gitleaks.toml` правило для ключей WireGuard. Сознательно иначе: значки лицензии, CI и Мастерской вместо значка выпуска; `dependabot.yml` нет, как в tg-deleter: пакетов нет, из зависимостей только actions в двух workflow |

Не проверено: подписи в панели Wallpaper Engine глазами (русские и английские), видеокарты кроме RTX 4070, мониторы не 21:9 вживую (только рендеры), Windows 10, обновление предмета вживую через `tools/workshop.ps1 push` и редактор (`push` и `pull` прогнаны на клоне и поддельной папке движка), снялась ли с предмета пометка «несовместимая».

Известных поломок нет, незаконченной работы нет. В `[Unreleased]` лежат синхронизация с Мастерской и `tools/workshop.ps1`: код обоев с v1.0.0 не менялся, у `reaper` другие только `project.json` и превью, которые записал редактор. Новый выпуск на GitHub — по слову владельца.

## Данные и секреты вне git

Секретов у проекта нет. Вне git: `shots/` (рендеры и снимок из движка), `dist/` (архив выпуска и `SHA256SUMS`), собственный `config.json` движка (в нём имена учёток Windows и Steam и локальные пути), логи, картинки в корне репо (`/*.png`, `/*.jpg`). Всё в `.gitignore`. `tools/workshop.ps1 status` читает открытый API Steam (`GetPublishedFileDetails`) без ключа и без входа.

## Бандл и восстановление

Бандла исходного состояния нет: проект создан с нуля 05.12.2026, вся история на GitHub с первого коммита `a1945a7`. Восстановление: `git clone https://github.com/therudywolf/lobo.git`, затем `tools\install.ps1` возвращает обои в движок.

## Чек-лист публикации

- [x] защита: `.gitleaks.toml`, `.pre-commit-config.yaml`, строгий `.gitignore`, `SECURITY.md` (EN и RU, строка про secret scanning)
- [x] `LICENSE` (текст PolyForm Noncommercial 1.0.0, тот же файл, что в tg-deleter), `NOTICE` (Required Notice, фан-арт, шрифт), `CONTRIBUTING.md`, `CHANGELOG.md`, `VERSION`
- [x] README на английском и русском: три бейджа, «What is not here», картинки в `docs/img` (каждая меньше 0,5 МБ)
- [x] `.github/workflows/checks.yml` (`tools/check.py` и сборка архива) и `gitleaks.yml` (как в tg-deleter)
- [x] карточка `.github/social-preview.png`, 1280x640, 316 КБ, сделана `social_card.py` из папки аудита по отдельному манифесту
- [x] project.json: подписи `en-us` и `ru-ru`, описание EN и RU, жанр `Animal` (`Fantasy` при публикации снят)
- [x] репо `therudywolf/lobo` (public) с описанием и 9 topics
- [x] коммиты от владельца без трейлеров, запушены по очереди: корневой `a1945a7` с файлами защиты, затем `505dabb` с остальным (workflow пришли во втором push, и gitleaks-action не упал на корневом коммите), затем `990e4b2`: архив одинаковый на любой ОС
- [x] secret scanning, push protection, private vulnerability reporting, Dependabot alerts; Wiki и Projects выключены
- [x] карточка загружена в настройках репо (API нет, только через сайт)
- [x] выпуск `v1.0.0`: `lobo-1.0.0.zip` и `SHA256SUMS`, собраны `tools/package.py` из чистого клона тега
- [x] Мастерская: владелец опубликовал 05.12.2026; `workshopid` в `project.json`, ссылка и значок в обоих README, `tools/check.py` следит за ссылками
- [x] описание предмета в Мастерской заменено полным текстом из `docs/WORKSHOP.md` (строка про фан-арт, ссылка на GitHub): на странице предмета, без перезаливки
- [x] `Projects\Home\REPOS.md`: строка lobo обновлена
- [x] `tools/workshop.ps1`: круг репо → движок → Мастерская → репо (`status`, `push`, `pull`), `tools/check.py` следит, чтобы скрипты в `tools/` были чистым ASCII
- [x] `.gitignore` и `.gitleaks.toml` дотянуты до правил владельца: ключи SSH, `*.kdbx`, дампы; ключи WireGuard

## Прежние имена

`freki`: рабочее имя 04–05.12.2026, только локально, без коммитов. Папки `Projects\freki` больше нет.
