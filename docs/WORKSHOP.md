# Публикация в Steam Workshop

Заметка для сопровождающего. Публикует владелец сам, из окна Wallpaper Engine: там нужно принять соглашение Steam Workshop и выбрать видимость.

**Опубликовано 05.12.2026**, публично: [предмет 3851109590](https://steamcommunity.com/sharedfiles/filedetails/?id=3851109590).

## Что опубликовано

| Что | Где | Состояние |
|---|---|---|
| Предмет | `project.json`, `workshopid`, `workshopurl` | `3851109590` |
| Название | `project.json`, `title` | `Lobo · Reaper — ASCII wolf` |
| Описание | `project.json`, `description` | английский абзац и русский абзац, простой текст. На странице предмета с 05.12.2026 стоит полный текст ниже, вставленный на сайте |
| Жанр | `project.json`, `tags` | `Animal`; движок сам добавил теги Web, Wallpaper, Audio responsive, Customizable, Dynamic resolution, Everyone |
| Возрастной рейтинг | `project.json`, `contentrating`, `ratingsex`, `ratingviolence` | `Everyone`, `none`, `none`: ни крови, ни наготы |
| Видимость | `project.json`, `visibility` | `public` |
| Превью | `wallpapers/reaper/preview.jpg` | снимок из редактора 1024x1024, 819 КБ при лимите Мастерской 1 МБ |
| Подписи настроек | `project.json`, `general.localization` | `en-us` и `ru-ru`; остальные языки движка видят английский |
| Звук | `general.supportsaudioprocessing` | `true`: движок сам поставил тег Audio responsive |

## Перед публикацией

1. `python tools/check.py` зелёный.
2. `powershell -ExecutionPolicy Bypass -File tools\install.ps1`: в движке стоят свежие файлы.
3. В панели настроек обоев подписи по-русски; сменить язык Wallpaper Engine на английский и посмотреть, что подписи стали английскими.
4. Если есть второй монитор другой формы (16:9), включить обои и на нём: серпы и луна целиком в кадре.

## Как опубликовать

1. Wallpaper Engine → «Создать обои» (откроется редактор) → «Файл» → «Открыть» → `projects\myprojects\lobo-reaper\project.json`.
2. «Файл» → «Поделиться обоями в Мастерской».
3. Проверить название, «Жанр», «Возрастной рейтинг»; описание заменить текстом ниже.
4. «Видимость»: сначала «По ссылке» или «Только для друзей», посмотреть страницу предмета глазами подписчика, потом «Публичное». «Приватное» видно только вам.
5. Принять соглашение Steam Workshop и опубликовать.

Названия пунктов взяты из `locale\ui_ru-ru.json` самого движка (`ui_editor_filemenu_*`, `ui_workshop_tags_visibility_*`); в вашей версии могут чуть отличаться.

**Сразу после публикации** движок записывает `"workshopid"` в `project.json` копии в `myprojects`. Это число надо перенести в `wallpapers/reaper/project.json` в репозитории и закоммитить: `tools/install.ps1` зеркалит папку из репо и иначе затрёт `workshopid`, а без него следующая публикация создаст новый предмет вместо обновления старого. Число публичное, это не секрет. Ссылку на предмет добавить в раздел установки обоих README.

Сделано в коммите `82ac980`: `project.json` и `preview.jpg` в репо такие, какими их записал редактор (он же поднял `version` до 2, перенумеровал `order` настроек с 100, добавил `index` и рейтинги). Ссылка и значок в обоих README, `tools/check.py` падает, если README потеряет ссылку на предмет из `project.json`.

**Пометка «несовместимая».** После публикации движок может прислать письмо, что работа помечена «несовместимой» и в Wallpaper Engine её использовать нельзя. По [справке движка](https://help.wallpaperengine.io/en/interface/exclude.html) это антиспам-проверка загрузок: делать ничего не нужно, обычно снимается сама за несколько часов, писать в поддержку не нужно. В ответе Steam API пометки не видно: предмет публичный, `banned` 0. На reaper такое письмо пришло 05.12.2026, в день публикации.

## Обновление

Всё, кроме самой публикации, делает `tools\workshop.ps1`. Запуск: `powershell -ExecutionPolicy Bypass -File tools\workshop.ps1 <команда>`.

1. Правка в репо, коммит.
2. `workshop.ps1 push`: `tools/check.py`, копия в `myprojects\lobo-reaper` через `install.ps1`, обои на экране, текст страницы предмета (блок ниже) в буфере обмена, шаги с названиями пунктов меню из локали движка. Откажется, если в копии движка есть файлы новее, чем в репо, файлы, которых в репо нет, или другой `workshopid`: так бывает после публикации, пока не сделан `pull`. Тогда сначала `pull`; `-Force` перезапишет копию.
3. В Wallpaper Engine: обои среди своих → «Открыть в Редакторе» → «Поделиться обоями в Мастерской». Движок узнаёт предмет по `workshopid`, и кнопка называется «Обновление публикации».
4. Поле описания в этом окне движок заполняет из `project.json`: в коде его интерфейса (`ui\dist\scripts\scripts.js`) оно привязано к `description`. Если оставить как есть, публикация может заменить текст страницы коротким простым описанием. Заменить поле текстом из буфера (Ctrl+A, Ctrl+V) и опубликовать.
5. `workshop.ps1 pull`: забирает в репо `project.json` и превью, которые переписал редактор, гоняет проверки и показывает разницу. Откажется, если в `wallpapers\reaper` есть незакоммиченные правки или копия в движке отличается от репо чем-то кроме этих двух файлов (`-Force` пропускает обе проверки). Закоммитить: `chore(reaper): sync project.json with the Workshop update`.
6. `workshop.ps1 status`: все файлы `same`, у предмета новая дата `updated`, описание `same as docs\WORKSHOP.md`. Если `DIFFERS` — вставить текст ниже на странице предмета заново.
7. Если менялся код: выпуск на GitHub (`VERSION`, `CHANGELOG.md`, тег, `gh release create`), только по слову владельца.

Подписчики получат обновление сами. Публикацию без редактора (steamcmd, `workshop_build_item`) не настраивал: нужен вход в Steam в консоли, и неизвестно, сохранит ли такой путь служебные теги движка.

## Риски

- **Фан-арт.** Образ навеян Смертью из «Кота в сапогах 2» (DreamWorks). Правообладатель может прислать жалобу, тогда Valve снимет предмет. Чтобы не нарываться: в названии и жанрах франшизы нет, в описании одна честная строка про фан-арт и отказ от связи с DreamWorks (ниже).
- **Перезалив чужими.** Лицензия PolyForm Noncommercial разрешает некоммерческое распространение, поэтому копию в Workshop с сохранённой строкой из `NOTICE` она не запрещает. Запретить это можно только другой лицензией.

## Текст для страницы предмета

Этот текст стоит на странице предмета с 05.12.2026. Меняется прямо там, в блоке управления автора («Изменить заголовок и описание»), без перезаливки обоев. Записан в языке «английский»; отдельного русского описания нет, и в русском интерфейсе Steam показывает этот же текст. Steam понимает BBCode: `[h1]`, `[b]`, `[list]`, `[*]`, `[url=…]`.

```text
[h1]Lobo · Reaper — ASCII wolf[/h1]
A white reaper wolf in front of an eclipse, drawn in letters. It is not a video: a 3D scene is ray-marched on your graphics card every frame, and every cell of the screen gets the ASCII character closest to it in shape.

[list]
[*] The head follows your cursor and looks around by itself when the cursor rests. The wolf blinks, twitches an ear and breathes.
[*] Audio responsive: the eclipse corona turns into spectrum bars, the eyes and the sickle edges flash on bass.
[*] 17 settings: colours, ASCII or pixel style, letter size, hood, sickles, eclipse or blood moon, forest, snow, embers or rain, haze, glow, grain.
[*] Fits the screen: letter size and framing follow it, from 16:9 and 21:9 to 32:9 and 4K. On a portrait screen the sickles are cut by the edges.
[*] Light: under 1 ms of GPU time per frame on an RTX 4070.
[*] Offline: a Content-Security-Policy blocks every network request; nothing is stored.
[/list]

Settings are labelled in English and Russian.
Source code: [url=https://github.com/therudywolf/lobo]github.com/therudywolf/lobo[/url] (PolyForm Noncommercial 1.0.0).
Fan art inspired by Death from DreamWorks Animation's Puss in Boots: The Last Wish. Not affiliated with or endorsed by DreamWorks.

[h1]Lobo · Reaper — волк из ASCII[/h1]
Белый волк-жнец на фоне затмения, собранный из символов. Это не видео: трёхмерная сцена каждый кадр трассируется на видеокарте, и каждая ячейка экрана получает ближайший по форме символ ASCII.

[list]
[*] Голова следит за курсором, а когда курсор стоит, волк осматривается сам. Моргает, дёргает ухом, дышит.
[*] Реагирует на звук: корона затмения расходится столбиками спектра, глаза и кромка серпов вспыхивают на басах.
[*] 17 настроек: цвета, стиль ASCII или пиксели, размер символа, капюшон, серпы, затмение или кровавая луна, лес, снег, искры или дождь, дымка, свечение, зерно.
[*] Подстраивается под экран: размер символа и кадр зависят от него, от 16:9 и 21:9 до 32:9 и 4K. На вертикальном экране серпы обрезаются краями.
[*] Лёгкие: меньше 1 мс видеокарты на кадр на RTX 4070.
[*] Без сети: Content-Security-Policy блокирует любые запросы, ничего не хранится.
[/list]

Настройки подписаны на русском и английском.
Исходники: [url=https://github.com/therudywolf/lobo]github.com/therudywolf/lobo[/url] (PolyForm Noncommercial 1.0.0).
Фан-арт по мотивам Смерти из мультфильма DreamWorks «Кот в сапогах 2: Последнее желание». Проект не связан с DreamWorks.
```
