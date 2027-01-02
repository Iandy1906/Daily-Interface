# Torii — история версий

Версии по смыслу, а не по числу правок (semver): `МАЖОР.МИНОР.ПАТЧ`. До 1.0 были `0.x` (0.12.x уже лежала в Chrome Web Store как ранняя версия), `1.0.0` — первый полноценный релиз в магазинах.
Минор — заметный этап (новая большая возможность или пачка), патч — только починки, мажор — крупный перелом (несовместимые данные, полная переделка).
Версия живёт в `plitka/manifest.json` (её видно в панели настроек) и `package.json`.

## 1.9.0 — workouts
- New "Workouts" card: a 3D body to turn and click. Click a muscle and say how sore it is (a bit, sore, very); it glows yellow, orange or red. A mark keeps its level until the next day, then goes down one level a day and disappears.
- "+ Workout" logs Push, Pull, Legs, Core, Upper body, Full body or Run for today, or any muscles clicked on the body, under any name. Trained muscles glow in the palette's blue or green and fade over three days.
- The body is a real anatomy model: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (changed: see `scripts/body/README.md`). Muscles in natural colors or in the palette's.
- Sets and weights: 66 exercises with weight × reps, in pounds or kilograms. The last time is filled in, the best set is marked, and a new best or a new rank is announced. A click on a set removes it, with Undo.
- Muscle ranks from Bronze to Legend, three steps each, in a tier list and on the body (the cup button). A rank is the best set as an estimated one-rep max next to the body weight, or the reps for push-ups, pull-ups and the like. The levels come from strengthlevel.com. Each muscle shows the set that brings the next rank.
- A goal decides the plan: 5K, 10K, half marathon, marathon, more miles a week, or building muscle. Race day, miles now and a goal time go in on the Goal page, which shows the week and every week until the race before it is saved.
- The body is a plain black or white figure without a face, so sore muscles stand out (white: the two dots in the full screen, or right click). The card turns to the side that hurts.
- A new small card: today's workout, the last seven days as a ring, what is sore, and one button to start.
- A week plan: six days of training at home (pull-up bar, bench, dumbbells, kettlebells, bands, vest) and one rest day. Every day can be changed: name, exercises, order, sets and reps, and which run belongs to it. "Start" opens the day's exercises with what is left to do, and says when it is time for more weight.
- "My equipment" decides which exercises are offered. Equipment and exercises of one's own can be added at any time. A vest's weight is filled in with one click.
- Running: miles, time and pace, miles per week, and how recovered the legs are, from the last runs, leg days and sore marks. With a race day it makes a plan up to the race: the long run grows by a mile at most, every fourth week is lighter and the end is easy (modeled on Hal Higdon's plans). Not medical advice.
- It fits any size from 3 × 3 up: a small card shows the body and a button, a wide one the front and the back, a bigger one the week, sore muscles and quick buttons too.
- On the full screen: a big body (drag, scroll, or Front / Side / Back), what is sore, what has rested 3 days or more, how often each muscle was trained in 4 weeks, a line for the progress of each exercise, a calendar, and the list of workouts. Workouts from yesterday and the day before can be added there.
- The phone has it as its own "Body" page, and it syncs with the hub. The server code did not change.

## 1.8.0 — orbs, time and weather
- New "Time and weather" card: the clock, the weather now, the sun on its way from sunrise to sunset (the moon at night) with the time left, and the next hours with the chance of rain. A bigger card shows more. The weather refreshes every half hour while the hub stays open.
- A right click on the Clock or the Weather card has "Combine time and weather": the two become one card in the clock's place, with the same city and settings. "Undo" brings both back.
- The Tasks and Habits cards open on the full screen, as glass orbs that fill with glowing liquid. Colors come from the chosen palette.
- Tasks: one orb for the day with the count on it, a ring with one piece per task, and a beam of light from every finished task. Tasks can be added, finished and deleted there. Below, how many were finished on each of the last 7 days, compared with the week before once there are two weeks to compare.
- Habits: an orb for each habit, filled by how much of the week is done, with its seven days around it to click. The streak is under it, the last 30 days are at the bottom, and the score starts from a habit's first day.
- Tasks now remember the day they were finished, also when that happens on the phone, and clearing finished tasks keeps the count. Counting starts with this version. A task finished and cleared on the phone before the hub has synced is not counted.

## 1.7.0 — full screen
- The Neurons card and the stock cards open on the full screen: the button in the card's corner, or a click on an empty part of the card. Esc or Close goes back.
- Brain: drag to turn the map, scroll to zoom, or search by title. Any neuron opens its note beside the map, with links that lead to the next note and a list of notes that link to it. "Edit" changes the note in Obsidian only after "Save"; if it changed in Obsidian meanwhile, nothing is overwritten and the typed text stays. Obsidian has to be running (minimized is fine).
- Stocks: a click on a stock in any stock card opens it with a chart from one day to one year, 20 and 50-day averages, volume, what the numbers say in plain words, key numbers, a comparison with the market, Yahoo's headlines and matching notes from the brain. Facts about what happened, not advice.
- Both windows take their colors, glow and frame from the chosen palette, and change with it. The palette's moving background shows around and through them.
- Stocks have a second page, "Company": what the company does, its size, P/E, dividend, cash and debt, profit for the last quarters, price levels, similar stocks to open, what past gaps did and how much it usually moves. Anything Yahoo does not have is left out.
- A click on a neuron used to open the note in Obsidian; that is now a right click, or "Open in Obsidian" under the note. On the phone the cards work as before.

## 1.6.0 — searches in the brain
- Searches from the hub's search bar go into Obsidian, one note per day ("Searches Jan 1, 2027"). Private searches, web addresses and sums are never saved. The brain button in the search bar pauses it.
- Back on the hub, a small card asks once what you learned: one line, a topic (the one that fits is already picked, or a new one), and it becomes a note linked to the map. Skip it, or find it again with a right click on the search bar.
- With Obsidian closed, everything waits in the browser and goes in later. Only new notes and lines in the day's own note are written: a note that already exists is never changed.
- Works once Obsidian is connected on the Neurons card. What is waiting is in no backup, layout or phone sync.

## 1.5.0 — neurons
- New "Neurons" card: a moving 3D map of the notes in Obsidian. Notes that others link to are cells, the notes around them are bright branch tips, and links between topics are fibres with light traveling along them. It grows as notes are written, and takes the colors of the chosen palette.
- Point at a note to see its name and what it is linked with; click to open it in Obsidian.
- Needs the free "Local REST API" add-on in Obsidian with its non-encrypted (HTTP) server on. It is reached only on this computer, and Chrome asks once. The card reads titles and links, not the text of notes. Until it is connected it shows sample notes; with Obsidian closed it shows the last map.
- The add-on's key stays in the browser: not in backups, layouts or the phone sync. Not on the phone page, which cannot reach the computer's Obsidian.

## 1.4.0 — the prompt orb
- New "Prompt orb" card, on the phone as its own "Prompt" screen: tap it, say what you need in plain words, tap again, and it gives back only a finished prompt for an AI, with its parameters (audience, tone, length, depth and so on). Typing works too.
- Anything only you know is left as a highlighted blank to tap and fill in. "Change" adjusts the prompt by voice or typing. The last eight prompts are in the card's right-click menu.
- The orb itself was modeled in Blender: three bands of silk turning inside a glass ball. They swell and ripple with the voice, wind into a whirl while the prompt is written, and take the colors of the chosen palette.
- Runs on Cloudflare's free AI allowance (Workers AI: Whisper for the voice, gpt-oss-120b for the prompt). Only devices with your sync code may use it, and nothing that was said is stored online.

## 1.3.0 — the computer and the phone in step
- "Sync with my phone" in the corner of the hub makes a code; the phone page takes it under Settings. Tasks, habits, notes, links, the watchlist, the market strip's list and the Opening Bell stocks are then the same on both, within about ten seconds while a page is open.
- Changes on both sides are put together item by item. If the same lines of a note changed on both, both versions stay. Without a signal everything still works and syncs later; the phone page itself opens without a signal too.
- On the Mac the first card of each kind takes part. Right click another one to add it, or to stop one.
- Lists are scrambled on the device (AES-GCM, key made from the code). The online store (a Durable Object in server/worker.js) only holds the scrambled package. Stop syncing erases it.
- Phone: a Settings button in the top corner of Today as well as in the bar at the bottom.
- Colors, layout, the weather city and your own link icons are still separate on each device.

## 1.2.0 — neon look and palettes
- New look: dark glass with lit edges that brighten near the mouse, a color for each kind of card, wide glowing digits, and a large ring behind the cards that shows the real time (outer arc the day, middle the hour, inner the minute).
- Colors button next to the pencil: Reactor, Aurora, Nebula, Blue fire, Redline, Stealth, and Soft glass (the look before this version). Each layout keeps its own. Your own picture stays as the background.
- Links: "Big with names" style. Picks the biggest icons that fit the card, with the name beside or under each one.
- Links share the card evenly: every row reaches both edges for any number of links, and adding or deleting one rearranges them.
- Market strip: small tiles with a live chart each, up to 20 stocks, ETFs or indexes of your choice (+ adds, right click removes or reorders). Point at a chart for price, open, high, low and volume; click for the big chart. Starts with four indexes and SPY, QQQ, SMH, GLD.
- No scrolling in cards you type in: Tasks, Habits and My watchlist hide the typing box until you press +, and a long list becomes pages (arrows or mouse wheel). Notes and the market strip have pages too. A short watchlist opens its chart in a window.
- Stock charts glow, and their line is never red or green, since those mean down and up.
- Phone screens (phone.html): Today, Stocks, Notes and Colors in one column, with the same cards as the hub. Hold a task, habit, link or stock for its menu, slide along a chart to read it. Right click the hub's background → Phone preview. It keeps its own copy of the data; syncing is not there yet.
- The phone screens can go online with Cloudflare Workers (wrangler.jsonc): they open from a home screen icon, and a small helper (server/worker.js) fetches stock prices for them.

## 1.1.0 — stock cards
- Opening Bell: your morning stocks with live price, chart, volume and the high and low from before the bell. Point at the chart for details. The stock lights up for ten minutes when it crosses one of those levels.
- Past Opening Bells (one week), My watchlist, and a market strip with the next bell. "+ Stocks" in the list of layouts makes a page with all four. The market strip can be any size or shape: it rearranges itself and keeps every number.
- Opening Bell fills itself in from plitka/bell-days.json when another program on the computer writes that file (kept out of git).
- New optional access: query1.finance.yahoo.com, asked for with a button in the card.

## 1.0.5
- Погода при обновлении — спокойная «волна»: градусы, город и строка под ним по очереди мягко светлеют и гаснут (раньше быстро бегал блик); кружок вместо значка тоже медленнее.

## 1.0.4
- «Мои картинки»: Torii помнит последние 8 своих фонов. Сменил фон на заготовку — картинка не пропадает, а лежит в «Фон → Мои картинки»: клик возвращает её на место, крестик удаляет (с «Вернуть»). Картинки едут и в резервной копии.
- Выбор цвета: клик по готовому цвету сразу выбирает и закрывает окошко; появилась кнопка-галочка «Готово», Enter в поле кода тоже закрывает. Раньше окошко закрывалось только кликом мимо или Esc, и казалось, что всё зависло.

## 1.0.3
- «Панель закладок» быстрее у тех, у кого много закладок: читает только строку закладок, а не всё дерево браузера. На 5000 закладках — 0,1 мс на перерисовку вместо 21 мс.

## 1.0.2
- Уведомления («Ссылка удалена — Вернуть», «Скопировано»…) складываются стопкой, как в iOS: новое сверху, прежние выглядывают из-под него. Наведи мышь — стопка раскроется списком, и уведомления не исчезнут, пока не уберёшь курсор. Одинаковые не дублируются — у уведомления появляется «×2».
- Когда Torii поживёт у тебя хотя бы неделю, он один раз предложит оценить его в магазине. Любая кнопка — и больше не спросит.

## 1.0.1
- Иконки сайтов появляются быстрее: Torii запоминает, откуда иконка каждого сайта загрузилась, и со второго открытия берёт её сразу оттуда (из кэша браузера), без цепочки лишних запросов. Раз в неделю проверяет заново.
- Папки закладок больше не выглядят пустыми, пока грузятся иконки: на месте каждой — мягкая заглушка.

## 1.0.0 — первый полноценный релиз: шесть языков, правый клик везде, закладки правятся с вкладки
- Цитата и «Слово дня» — только на русском (тексты не переводятся): на других языках её нет ни на вкладке, ни в меню «+ Виджет»; уже стоящая не теряется и возвращается вместе с русским (если её место заняли — встаёт на свободное).
- Новые языки интерфейса: испанский, немецкий, французский, португальский (к русскому и английскому). «Авто» берёт язык браузера; выбор — в «Ещё → Язык». Неделя в календарных виджетах — с понедельника у ru/es/de/fr, с воскресенья у en/pt; даты и числа — по языку; город погоды по умолчанию — по языку (Москва, Лондон, Мадрид, Берлин, Париж, Сан-Паулу), название города приходит на языке интерфейса. Название и описание в магазинах — на всех шести.
- Правый клик по любому блоку — его действия, а под чертой «Настроить» и «Удалить блок» (с «Вернуть»). По ссылкам: открыть, изменить, копировать адрес, удалить, добавить рядом; «Частые сайты» — «Скрыть этот сайт»; «Недавно закрытые» — восстановить (и все сразу); погода — обновить, сменить город, вид; часы — вид, 12/24 ч, секунды; поиск — поисковик, инкогнито, очистить недавние; дела и привычки — отметить, изменить, наверх, удалить; заметки — вставить дату, копировать, очистить; помодоро — старт, сброс, пропуск, 25/50 минут; отсчёт, курсы, цитата, слово дня; «Картинка» — сделать фоном вкладки. По фону вкладки — добавить виджет, изменить раскладку, настройки, следующий слайд, переключить раскладку. В полях ввода и в режиме редактирования — обычное меню браузера.
- Своя иконка у любой ссылки, закладки и частого сайта: картинка на всю плитку или сплошной цвет — со значком сайта поверх или без (галочка «Без значка — только цвет») (правый клик → «Своя иконка»); «Сбросить» в окне цвета возвращает иконку сайта. Общая для всех блоков с этим адресом, переносится в бэкапе.
- У «Ссылок» больше нет «+» в углу — добавление тоже по правому клику.
- Firefox: «Панель закладок» показывала «Меню закладок» (папку «Mozilla Firefox») вместо строки закладок — у Firefox своё дерево (строка — `toolbar_____`); разделители Firefox скрыты и не сбивают порядок при перетаскивании.
- «Панель закладок»: всё — по правому клику на плитке: открыть, изменить название и адрес, удалить (с «Вернуть»), а под чертой — добавить закладку или папку сразу за ней и «Все закладки»; по пустому месту — добавить в конец; перетаскивание — остальные расступаются на лету, брошенная на папку уходит внутрь. Это настоящие закладки браузера, без новых разрешений.
- Папки как в iOS: на значке — мини-иконки сайтов внутри, по клику — окошко поверх вкладки с плитками (3–5 в ряд по количеству), вложенные открываются там же со стрелкой «назад»; внутри тоже правый клик и перетаскивание.
- Окно правки закладки и «Вернуть» из окошка папки — поверх него, а не за ним.
- «Все закладки» — всё дерево закладок браузера в стиле Torii (пункт в меню по правому клику).
- Растягивание у края: блок, прижатый к краю сетки, при тяге ручки в сторону края растёт в обратную сторону (внизу — вверх, справа — влево, сверху — вниз, слева — вправо), а ведёшь обратно — сжимается и возвращается к краю.
- Часы: новый вид «Дуо» — часы жирно над минутами тонко (в настройках блока и по правому клику).
- Погода «Сейчас» по-новому, в строку: градусы, город и под ним «12° / 1°», справа значок погоды с подписью «Дождь». В блоке в одну клетку «макс / мин» и подпись не пропадают, подпись всегда под значком; пока обновляется — подписи нет, только кружок.
- Погода открывается сразу из памяти: смотрели меньше 3 часов назад — показывается как обычно и тихо обновляется; раньше (до суток) — серым переливается, как скелетон, вместо значка кружок загрузки, а внизу «5 ч назад», пока не придёт свежая (без сети — приглушена, «5 ч назад · нет сети»). «Обновить сейчас» в меню — тоже переливанием.
- Донат по языку: по-русски — Boosty, на английском — Tribute (Telegram); в панели, в карточке «Нравится Torii?» и на сайте. На GitHub — кнопка Sponsor с обеими ссылками.

## 0.12.4
- Лицензия — GPL-3.0 (до этого MIT): форки и изменённые версии должны оставаться открытыми.
- Поиск по умолчанию — «Как в браузере»: запрос уходит поисковику, выбранному в настройках браузера (Chrome Search API, разрешение `search`). Другие поисковики и префиксы остаются — по выбору. Требование Chrome Web Store: новая вкладка не должна подменять поисковик.

## 0.12.3
- Описание в магазине и подпись «Поиска» в меню виджетов — без перечисления брендов поисковиков (Chrome Web Store отклонил как «злоупотребление ключевыми словами»).

## 0.12.2
- Карточка «Нравится Torii?» — не чаще раза в день. Исправлено: в 0.12.0 она считалась «отвеченной» уже в момент показа и могла пропасть навсегда, даже если её не заметили.

## 0.12.1
- Карточка «Нравится Torii?» показывается с третьего открытия вкладки каждый раз, пока не нажмёшь «Не сейчас» или «Поддержать» — после этого больше никогда.
- В подвале панели настроек — ссылки на сайт и GitHub.

## 0.12.0 — поддержать автора
- В «Ещё» — раздел «Поддержать» со ссылкой на Boosty.
- Один раз за всё время, на третьем открытии вкладки, — ненавязчивая карточка «Нравится Torii?» с кнопками «Поддержать» и «Не сейчас»; больше не появляется.
- Сайт: кнопка Boosty рабочая, скриншоты открываются в галерее с пролистыванием.

## 0.11.1
- Карточка для магазинов: описание на русском и английском, обоснования разрешений, политика конфиденциальности (`store/`).
- Скриншоты 1280×800 и промо-плитки на двух языках — `npm run store`.
- Название и краткое описание расширения переведены (`_locales`), в магазине на английском больше не будет русского названия.

## 0.11.0 — Firefox
- Сборка под магазины: `npm run build` → архивы для Chrome/Edge/Яндекса и для Firefox (свой манифест для addons.mozilla.org). Firefox-сборка проходит официальный валидатор Mozilla без ошибок.
- Смоук в движке Firefox (`npm run test:firefox`): все виджеты, редактор, раскладки, панель — без ошибок.
- Карточка «Разреши Torii приватные окна», если браузер не дал открыть поиск в инкогнито: в Chrome — кнопка в настройки расширения, в Firefox — подсказка, где включить; плюс «Открыть в обычной вкладке». Раньше в этом случае писалось «открыл в новой вкладке», но ничего не открывалось.
- Шрифты подключены форматом, который понимают все браузеры.
- Английский интерфейс: подсказка в «Заметках» теперь тоже переводится.

## 0.10.1
- Подтверждение удаления заметное: крестик у раскладки разворачивается в красную плашку «Удалить?» с покачиванием; «Сбросить раскладку» — так же.

## 0.10.0 — раскладка целиком
- У каждой раскладки свои настройки: фон (меш или своя картинка), эффекты, стекло, шрифты, заголовок и иконка вкладки, слайд-шоу. Общие — только язык и имя.
- «+ Стандартная» — стандартные блоки и оформление по умолчанию; «+ Копия текущей» — копия всего.
- Резервная копия хранит настройки и картинку каждой раскладки.

## 0.9.2
- Ссылки «Списком»: подсветка при наведении облегает иконку с названием (а не тянется на всю колонку), иконка не подпрыгивает.

## 0.9.1
- Погода в минимальном размере: «По часам» не прячет время, «Подробно» в низком блоке — в строку с показателями (а не как «Сейчас»).
- Ссылки в низком блоке — в один ряд, иконки ужимаются и остаются квадратными; «Список» и «Панель закладок» списком — по центру.
- Стрелочные часы в низком блоке: под циферблатом только дата, ничего не вылезает.
- Тест: вторая галерея — все виды виджетов в минимальном размере и проверка, что ничего не вылезает за блок.

## 0.9.0 — сохранённые раскладки
- Несколько раскладок (до 9): «Копия текущей» или «Стандартная», переименование, удаление; переключение из полосы редактора, из дока и по Alt+1…9 — на месте, без перезагрузки. Резервная копия сохраняет все.
- Погода: виды «Подробно» (ощущается, влажность, ветер, осадки, восход/закат) и «По часам».
- Привычки: календарная неделя — по-русски с понедельника; будущие дни не отмечаются.
- Выравнивание 3×3 у цитаты, слова дня и отсчёта.

## 0.8.4
- Редактор: плашка блока («Поиск ⚙ ✕») висит над блоком, а не поверх содержимого; кнопки внутри поиска в редакторе приглушены.
- Ссылки: в блоке высотой в одну клетку подписи больше не пропадают — ужимается иконка (прячем подписи только ниже 52px).
- Недавние запросы: крестик в чипсе с одинаковыми отступами.

## 0.8.3
- Поиск: при наведении на строку иконка поисковика плавно чуть крупнее и ярче; логотип DuckDuckGo (утка в кольце) крупнее остальных, чтобы не казался мелким.

## 0.8.2
- «Свой» стиль блока хранит только отличия от общих настроек: тень, скопированная при выборе «Свой», больше не залипает после выключения общей тени.

## 0.8.1
- Вкладка: иконка Torii больше не берётся из старого кэша Chrome, пустое название — «Torii».
- Меню виджетов: помодоро и отсчёт без цифр, курсы без подписей валют, новые контурные погода и «недавно закрытые», проще цитата и слово дня.

## 0.8.0 — скорость
- Картинка-фон хранится отдельно: настройки весят ~1 КБ вместо мегабайт, ползунки не тормозят (шаг 15 мс → доли мс).
- Нет долгих задач при открытии вкладки: картинки раскодируются вне главного потока, карты жидкого стекла кэшируются.
- Панель, миниатюры и меню виджетов собираются при первом открытии. Скрипт замеров `npm run perf`.
- Вкладка по умолчанию — «Torii» с иконкой-ториями. Меню виджетов — компактные монохромные макеты.
- Мелочи: заглушка и таймаут у «Картинки», значок загрузки у своей иконки вкладки, язык «Авто» без обрезки.

## 0.7.0 — Torii
- Новое название и иконка (ворота-тории).
- Жидкое стекло без «засвета» на тёмном фоне, предпросмотр шрифтов при наведении, полка недавних запросов, новый фокус поиска.
- Приветствие отдельным блоком и декоративные шрифты, тени блоков, «свой стиль» подложки, мини-погода, макеты в меню виджетов.

## 0.6.0 — стекло и языки
- Жидкое стекло, свои углы и стекло у блока, читаемость на пёстром фоне.
- Панель заново («Ещё», свои приветствия, картинка во «Фоне»), языки ru/en.

## 0.5.0 — поиск и ссылки
- Поиск 2.0: поисковики с префиксами, калькулятор, инкогнито, недавние запросы.
- Стили иконок ссылок, закладки браузера, иконки поисковиков из паков.

## 0.4.0 — виджеты
- Дела, помодоро, частые сайты, недавно закрытые, курсы ЦБ, отсчёт, привычки, цитаты, картинки.
- Инспектор блока, название и иконка вкладки, слайд-шоу, шейдер по частям без подвисаний.

## 0.3.0 — живой фон
- Меш-фон на WebGL с редактором, узоры и заготовки, эффекты для своей картинки, живые обои.

## 0.2.0 — экраны
- Раскладки под разные ширины экрана, свои контролы вместо системных, стрелочные часы.

## 0.1.0 — первая версия
- Свободная сетка: блоки двигаются и растягиваются, часы, поиск, ссылки, заметки, погода.
