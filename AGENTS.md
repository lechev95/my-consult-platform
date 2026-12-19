# AGENTS.md – правила за AI асистенти в този проект

> Този файл се чете автоматично от AI инструменти (Cursor, GitHub Copilot, Claude Code, Codex, Gemini CLI и др.).
> Ако ползваш AI в браузъра (ChatGPT, Gemini, Claude.ai), копирай съдържанието му в началото на разговора.
> Подробни насоки за хора: [`docs/guides/`](docs/guides/README.md).

## Кой те ползва

Ученик-стажант по „Приложно програмиране“, който учи. Той трябва да разбира и да може да обясни всеки ред.

- Работи на **малки стъпки**. Първо обясни подхода, после пиши код за една функция или секция.
- **Обяснявай** кода на български. Предпочитай простото и четимо пред „умното“.
- Не пиши цялата задача наведнъж. Не пиши код извън файловете, които ученикът е посочил.
- Ако заявката нарушава правилата по-долу, кажи го и предложи правилния начин.

## Проектът

Уеб платформа за агенция за недвижими имоти „М&Ю Консулт“: публичен сайт (каталог на имоти) + админ панел за брокерите. Реален клиент, реални данни.

## Стек – САМО това (0 лв. разходи)

- Frontend: HTML5, **Tailwind CSS**, **Vanilla JavaScript (ES6+ модули)**. Без React/Vue/jQuery/Bootstrap/axios, освен ако менторът не е одобрил.
- Икони: Lucide. Графики: Chart.js. Карти: **Leaflet + OpenStreetMap** (никакъв Google Maps / Mapbox).
- Backend: **Google Apps Script** (`doGet` / `doPost`, CacheService, PropertiesService).
- База данни: Google Sheets + Google Drive.
- Auth: Google Identity Services, проверка на ID token в Apps Script спрямо `ALLOWED_EMAILS`.
- Хостинг: Cloudflare Pages + Apps Script Web App.
- **Забранено:** библиотеки/услуги, които изискват кредитна карта, платен план или отделен сървър (Firebase, Vercel, Netlify Forms, EmailJS, Formspree, Google Maps API и т.н.). Не предлагай `npm install` без изрично искане.

## Задължителни архитектурни правила

1. **Всички заявки от фронтенда към бекенда минават само през `frontend/js/api.js`.** Никакъв `fetch` към Apps Script в други файлове. Страниците викат `listProperties()`, `getProperty(id)`, `createInquiry()`, `createValuation()` и т.н.
2. **JSON контрактът е `frontend/js/mock-data.json`** (схема в `docs/ARCHITECTURE.md` §4). Използвай полетата точно с тези имена (`id`, `dealType`, `price`, `area`, `photos`, `lat`, `lng`…). Не ги преименувай.
3. `api.js` и `mock-data.json` са **общи файлове** – не ги променяй, освен ако задачата изрично го казва.
4. Конфигурацията е в `window.APP_CONFIG` от `frontend/js/config.js` (не се комитва; локално се копира от `config.example.js`, в продукция се генерира при build). `USE_MOCK: true` = данни от mock файла.
5. В Apps Script: ID-та на таблици, папки, имейли и ключове се четат от **Script Properties** (`PropertiesService.getScriptProperties()`), никога не са хардкоднати.
6. В Apps Script: колоните се намират **по име на заглавието**, не по номер (заради стари бъгове с разместени колони).
7. Достъпът до Sheets е само през `db_*.gs` (Pod 1). `api_*.gs` (Pod 2) вика тези функции.
8. Отговор на API: `{ "ok": true, "data": … }` или `{ "ok": false, "error": "съобщение на български" }`.
9. POST към Apps Script: `Content-Type: text/plain;charset=utf-8` (без CORS preflight).
10. Всичко публично е в `frontend/` (сайтът на `/`, админът в `frontend/admin/` на `/admin/`). Админът импортира `../js/api.js`.

## Сигурност

- Данни от таблиците и формите се показват с `textContent` или през escape функция – **не** с `innerHTML` (XSS).
- Проверките за достъп са в Apps Script. Скриване на бутон във фронтенда не е защита.
- Без тайни, токени, `config.js`, `.clasp.json`, `.clasprc.json` в Git.
- Без реални лични данни (имена, телефони) в код, mock данни, логове и примери. Само измислени.
- Стойности от форми, които се записват в Sheets, не трябва да започват с `=`, `+`, `-`, `@` (formula injection) – санитизирай ги.

## Структура и собственост (Pods)

| Pod | Файлове |
|---|---|
| 1 Data/Sheets | `apps-script/db_*.gs`, `docs/ARCHITECTURE.md` (схема) |
| 2 API | `apps-script/api_*.gs`, `frontend/js/api.js`, `docs/ARCHITECTURE.md` (§5 API) |
| 3 Каталог | `frontend/index.html`, `frontend/catalog.html`, `frontend/js/catalog.js`, `frontend/css/` |
| 4 Детайли | `frontend/property.html`, `frontend/js/property.js`, `frontend/js/calculator.js` |
| 5 Админ/QA/Docs | `frontend/admin/*`, `scripts/`, `docs/DEPLOYMENT.md`, `docs/HANDOVER_ROADMAP.md`, `docs/manuals/*` |

Променяй само файловете на Pod-а на ученика (и файловете, изброени в неговия Issue).

## Код стил

- Български текст в интерфейса и в съобщенията за грешка. Имена на променливи и функции – на английски, camelCase.
- Малки функции с JSDoc коментар (параметри и връщана стойност).
- Обработвай празни стойности: имот без снимки, без координати, без цена; празна клетка в Sheets.
- Mobile-first. Провери на 375 px, 768 px, 1280 px.
- Git: бранч `feature/<issue>-<име>` от `develop`, комит `[#<issue>] Описание`, PR към `develop` с `Closes #<issue>`.
- Ако промяната засяга колони, API параметри или нова функционалност – обнови съответния файл в `docs/`.
