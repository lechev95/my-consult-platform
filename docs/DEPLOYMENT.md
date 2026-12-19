# Деплой

> Собственик: **Pod 5**. Без тайни ключове, токени или пароли в Git.

## 1. Google Apps Script Web App (API)

1. Отвори Apps Script проекта, свързан с таблиците (достъп дава менторът).
2. Копирай файловете от `apps-script/` (или използвай `clasp push`; `.clasp.json` не се комитва).
3. **Project Settings → Script Properties** – тук се пазят конфигурациите:
   - `ALLOWED_EMAILS` – имейли със запетая, които имат достъп до админ панела
   - `SHEET_IDS` – JSON с ID-тата на 7-те таблици
   - `PHOTOS_FOLDER_ID`, `REPORTS_FOLDER_ID`
   - `GOOGLE_CLIENT_ID` – OAuth Client ID за Google Sign-In
4. **Deploy → New deployment → Web app**: Execute as „Me“, Who has access „Anyone“.
5. Копирай URL-а на Web App-а в `frontend/js/config.js` (`API_URL`) – файлът не се комитва; в Cloudflare се подава като build променлива (виж т. 2).
6. При нова версия: **Deploy → Manage deployments → Edit → New version** (URL-ът остава същият).

## 2. Cloudflare Pages (фронтенд)

- Workers & Pages → Create → Pages → Connect to Git → `lechev95/my-consult-platform` (Private).
- Production branch: `main`
- Build command: _празно_ (или скрипт, който генерира `config.js` от env променливи)
- Build output directory: `frontend`
- Preview deployments: включени за всички бранчове → всеки PR получава Preview URL.
- Environment variables: `API_URL`, `GOOGLE_CLIENT_ID` (публичен, не е тайна).
- Собствен домейн: Custom domains → добавяне на домейна на клиента (Фаза 2 / при наличие).

## 3. Управление на ALLOWED_EMAILS

Добавяне/премахване на брокер: Script Properties → `ALLOWED_EMAILS` → запиши → изчисти кеша (`CacheService`) с функцията `clearCache()`.

## 4. Резервни копия

Преди всяка промяна по структурата на таблиците: копие на всички таблици в папка `BACKUP_ГГГГ-ММ-ДД`. Първото копие е `BACKUP_START` (19.12.2026).

## 5. Release процес

`develop` → PR към `main` → одобрение от ментора → merge → GitHub Release с таг `vX.Y.Z` → Cloudflare деплойва автоматично.
