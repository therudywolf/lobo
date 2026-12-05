# Публикация в Steam Workshop

Заметка для сопровождающего. Публикует владелец сам, из окна Wallpaper Engine: там нужно принять соглашение Steam Workshop и выбрать видимость.

## Что уже готово

| Что | Где | Состояние |
|---|---|---|
| Название | `project.json`, `title` | `Lobo · Reaper — ASCII wolf` |
| Описание по умолчанию | `project.json`, `description` | английский абзац и русский абзац; полный текст для страницы ниже |
| Жанры | `project.json`, `tags` | `Animal`, `Fantasy` |
| Возрастной рейтинг | `project.json`, `contentrating` | `Everyone`: ни крови, ни наготы |
| Превью | `wallpapers/reaper/preview.jpg` | 512x512, 98 КБ при лимите Workshop 1 МБ |
| Подписи настроек | `project.json`, `general.localization` | `en-us` и `ru-ru`; остальные языки движка видят английский |
| Звук | `general.supportsaudioprocessing` | `true`: движок сам поставит пометку «реагирует на звук» |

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

## Обновление

Правка в репо → `tools\install.ps1` → открыть проект в редакторе → «Поделиться в Мастерской» → тот же предмет, «Обновить», короткая заметка об изменениях (можно взять из `CHANGELOG.md`). Подписчики получат обновление сами.

## Риски

- **Фан-арт.** Образ навеян Смертью из «Кота в сапогах 2» (DreamWorks). Правообладатель может прислать жалобу, тогда Valve снимет предмет. Чтобы не нарываться: в названии и жанрах франшизы нет, в описании одна честная строка про фан-арт и отказ от связи с DreamWorks (ниже).
- **Перезалив чужими.** Лицензия PolyForm Noncommercial разрешает некоммерческое распространение, поэтому копию в Workshop с сохранённой строкой из `NOTICE` она не запрещает. Запретить это можно только другой лицензией.

## Текст для страницы предмета

Steam понимает BBCode: `[h1]`, `[b]`, `[list]`, `[*]`, `[url=…]`.

```text
[h1]Lobo · Reaper — ASCII wolf[/h1]
A white reaper wolf in front of an eclipse, drawn in letters. It is not a video: a 3D scene is ray-marched on your graphics card every frame, and every cell of the screen gets the ASCII character closest to it in shape.

[list]
[*] The head follows your cursor and looks around by itself when the cursor rests. The wolf blinks, twitches an ear and breathes.
[*] Audio responsive: the eclipse corona turns into spectrum bars, the eyes and the sickle edges flash on bass.
[*] 17 settings: colours, ASCII or pixel style, letter size, hood, sickles, eclipse or blood moon, forest, snow, embers or rain, haze, glow, grain.
[*] Fits any screen: letter size and framing follow the screen, from 16:9 and 21:9 to 32:9, 4K and portrait.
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
[*] Подстраивается под любой экран: размер символа и кадр зависят от экрана, от 16:9 и 21:9 до 32:9, 4K и вертикального.
[*] Лёгкие: меньше 1 мс видеокарты на кадр на RTX 4070.
[*] Без сети: Content-Security-Policy блокирует любые запросы, ничего не хранится.
[/list]

Настройки подписаны на русском и английском.
Исходники: [url=https://github.com/therudywolf/lobo]github.com/therudywolf/lobo[/url] (PolyForm Noncommercial 1.0.0).
Фан-арт по мотивам Смерти из мультфильма DreamWorks «Кот в сапогах 2: Последнее желание». Проект не связан с DreamWorks.
```
