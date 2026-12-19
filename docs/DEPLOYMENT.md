# Деплой

> Собственик: **Pod 5**. Без тайни ключове, токени или пароли в Git.

## 1. Google Apps Script Web App (API)

1. Отвори Apps Script проекта, свързан с таблиците (достъп дава менторът).
2. Копирай файловете от `apps-script/` (или използвай `clasp push`; `.clasp.json` не се комитва).
3. **Project Settings → Script Properties** – тук се пазят конфигурациите:
   - `ALLOWED_EMAILS` – имейли със запетая, които имат достъп до админ панела
   - `SHEET_IDS` – JSON с ID-тата на 7-те таблици. По време на разработка – ID-тата на копията в `DEV – М&Ю Консулт` (`DEV_*`). Към оригиналните таблици се превключва само при продукционен деплой, с одобрение на ментора.
   - `PHOTOS_FOLDER_ID`, `REPORTS_FOLDER_ID`
   - `GOOGLE_CLIENT_ID` – OAuth Client ID за Google Sign-In
4. **Deploy → New deployment → Web app**: Execute as „Me“, Who has access „Anyone“.
5. Копирай URL-а на Web App-а в променливата `API_URL` в Cloudflare (виж т. 2). Локално – в своя `frontend/js/config.js` (не се комитва).
6. При нова версия: **Deploy → Manage deployments → Edit → New version** (URL-ът остава същият).

## 2. Cloudflare Pages (сайт + админ панел)

### Защо така (0 лв., без поддръжка на сървъри)

| Част | Къде | Защо |
|---|---|---|
| Сайт и админ панел (статични файлове) | Cloudflare Pages, безплатен план | Позволява комерсиална употреба, неограничен трафик, автоматичен деплой от GitHub, Preview URL за всеки PR, rollback с 1 клик. Няма сървър, който „заспива“ или се поддържа. |
| API | Google Apps Script Web App | Безплатен, винаги включен, работи с правата на собственика на таблиците. |
| Данни и снимки | Google Sheets + Drive | Брокерите вече ги ползват. |

**Собственост (важно за дългосрочна поддръжка):** Cloudflare акаунтът, Apps Script проектът и OAuth клиентът се създават от **акаунт на фирмата / ментора**, никога от личен акаунт на стажант. Иначе проектът спира, когато стажантът си тръгне.

### Структура на публикуването

Публикува се **само** папка `frontend/`:

```
frontend/              → https://<домейн>/
  index.html           → /
  catalog.html         → /catalog.html
  property.html        → /property.html
  admin/               → /admin/        (админ панел, Pod 5)
  js/api.js, js/config.js …
```

`apps-script/`, `docs/`, `scripts/` **не** се публикуват. Локално същото: `npx serve frontend` → сайт на `http://localhost:3000/`, админ на `/admin/`.

### Настройки в Cloudflare (Workers & Pages → Create → Pages → Connect to Git)

| Настройка | Стойност |
|---|---|
| Repository | `lechev95/my-consult-platform` (Private) |
| Production branch | `main` |
| Framework preset | None |
| Build command | `node scripts/build-config.mjs` |
| Build output directory | `frontend` |
| Root directory | _празно_ |
| Preview deployments | включени за всички бранчове (всеки PR получава Preview URL) |

### `config.js` в продукция: генерира се при build

`frontend/js/config.js` **не се комитва** (локално всеки го копира от `config.example.js`). В Cloudflare го създава `scripts/build-config.mjs` от environment variables. Стойностите **не са тайни** (URL-ът на Web App-а и OAuth Client ID-то се виждат в браузъра така или иначе); истинските тайни и правата за достъп са само в Script Properties на Apps Script.

Environment variables (Settings → Variables and Secrets), отделно за Production и Preview:

| Променлива | Production | Preview |
|---|---|---|
| `API_URL` | URL на продукционния Web App | URL на **тестов** Web App върху работните копия на таблиците (или празно) |
| `GOOGLE_CLIENT_ID` | OAuth Client ID | същото |
| `USE_MOCK` | `false` | `true`, докато няма тестов Web App |

Така Preview сайтовете на PR-ите **никога не пишат** тестови запитвания в реалните КУПУВАЧИ/ПРОДАВАЧИ.

Изисквания към `scripts/build-config.mjs` (Pod 5, Issue #22) – Node без външни пакети:
1. Чете `API_URL`, `GOOGLE_CLIENT_ID`, `USE_MOCK` от `process.env`.
2. Записва `frontend/js/config.js` като `window.APP_CONFIG = {…};` (стойностите през `JSON.stringify`).
3. Без `API_URL` → `USE_MOCK: true`.
4. Ако `CF_PAGES_BRANCH` е `main` и `API_URL` липсва или `USE_MOCK` не е `false` → **build-ът пада** с ясно съобщение. Така продукцията никога не тръгва тихо с примерни данни.
5. Извежда в лога кои стойности е записал.

### Защита на админ панела

1. **Задължително:** всяко защитено действие в Apps Script проверява Google ID token-а (`aud`, `email_verified`, `exp`) и имейла спрямо `ALLOWED_EMAILS`. Без валиден токен API-то не връща нищо. Самите HTML файлове на админа са публични, но без данни от API-то са празна обвивка.
2. `<meta name="robots" content="noindex, nofollow">` на админ страниците (и по желание файл `frontend/_headers` с `X-Robots-Tag: noindex` за `/admin/*`).
3. **По желание:** Cloudflare Access (Zero Trust) пред `/admin/*` като втори слой – само ако безплатният план се активира, без да иска карта.

### Google Sign-In

В Google Cloud Console → OAuth Client → **Authorized JavaScript origins**: `http://localhost:3000`, `https://<проект>.pages.dev` и собственият домейн, когато има такъв. Preview URL-ите на PR-ите са различни, затова там входът в админа не работи (тествай с mock или локално).

### Безплатни лимити (Cloudflare Pages Free)

500 build-а на месец, до 20 000 файла на сайт, неограничен трафик за статичните файлове. При нормална работа на екипа (няколко десетки PR-а седмично) това е достатъчно.

### Собствен домейн

Custom domains → добавяне на домейна на клиента (самият домейн се плаща при регистратора; Cloudflare Pages не таксува за връзката). Без домейн сайтът е на `https://<проект>.pages.dev`.

## 3. Управление на ALLOWED_EMAILS

Добавяне/премахване на брокер: Script Properties → `ALLOWED_EMAILS` → запиши → изчисти кеша (`CacheService`) с функцията `clearCache()`.

## 4. Резервни копия

Преди всяка промяна по структурата на таблиците: копие на всички таблици в папка `BACKUP_ГГГГ-ММ-ДД`. Първото копие е `BACKUP_START` (19.12.2026).

## 5. Release процес

`develop` → PR към `main` → одобрение от ментора → merge → GitHub Release с таг `vX.Y.Z` → Cloudflare деплойва автоматично.

Ако новата версия има проблем: Cloudflare → Deployments → предишния успешен деплой → **Rollback** (секунди, без нов build). Apps Script: Manage deployments → Edit → избери предишната версия.
