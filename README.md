# М&Ю Консулт – Уеб платформа (`my-consult-platform`)

Уеб платформа за „М&Ю Консулт“ ООД / M&Y Consult – посредничество при сделки с недвижими имоти, финансови и правни консултации, медиаторство и бизнес планове.

Проектът се разработва от ученици по специалност „Приложно програмиране“ (МПОО Дейност 8, 240 астрономически часа на ученик).

## Линкове

| Ресурс | Линк |
|---|---|
| Публичен сайт (продукция) | https://my-consult-platform.pages.dev (Cloudflare Pages проект `my-consult-platform`; работи след първия успешен build на `main`) |
| Preview за всеки PR | автоматично от Cloudflare Pages: `https://<бранч>.my-consult-platform.pages.dev` (с `USE_MOCK=true`) |
| Админ панел | https://my-consult-platform.pages.dev/admin/ |
| Apps Script Web App (API) | _TBD – виж [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)_ |
| Google Drive (Sheets, PHOTOS, ОТЧЕТИ) | достъп само за екипа – попитай ментора |
| Kanban дъска | [М&Ю Консулт – Kanban](https://github.com/users/lechev95/projects/7) |

## Стек (0 лв. разходи)

- **Frontend:** HTML5, Tailwind CSS, Vanilla JavaScript (ES6+), Lucide Icons, Chart.js, Leaflet.js + OpenStreetMap
- **Backend / API:** Google Apps Script (`doGet` / `doPost`, CacheService, XML Feed)
- **База данни:** Google Sheets + Google Drive (PHOTOS, ОТЧЕТИ)
- **Auth (админ):** Google Identity Services, проверка в Apps Script спрямо `ALLOWED_EMAILS`
- **Хостинг:** Cloudflare Pages (папка `frontend/`) + Apps Script Web App

Забранено: библиотеки или услуги, които изискват кредитна карта, платен план или отделен платен сървър.

## Структура

```
apps-script/        Google Apps Script бекенд (db_*.gs – Pod 1, api_*.gs – Pod 2)
frontend/           Всичко, което се публикува (Cloudflare Pages output directory)
  index.html …      Публичен сайт → https://<домейн>/
  admin/            Админ панел (Pod 5) → https://<домейн>/admin/
  js/api.js         ЕДИНСТВЕНАТА точка за заявки към бекенда
  js/mock-data.json JSON контракт – 10 примерни имота
  js/config.example.js  шаблон за config.js (config.js не се комитва; в продукция се генерира при build)
scripts/            Build скрипт за Cloudflare (генерира frontend/js/config.js)
docs/               Техническа документация + manuals/ (ръководства)
```

Подробно: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Локален старт

```bash
git clone https://github.com/lechev95/my-consult-platform.git
cd my-consult-platform
git checkout develop
cp frontend/js/config.example.js frontend/js/config.js   # попълни API_URL или остави USE_MOCK: true
npx serve frontend     # или Live Server във VS Code с папка frontend
# сайт: http://localhost:3000/   админ: http://localhost:3000/admin/
```

При `USE_MOCK: true` фронтендът чете `frontend/js/mock-data.json`, затова Pod 3, 4 и 5 могат да работят, без да чакат API-то.

## Насоки за стажантите

**Започни оттук:** [docs/guides/](docs/guides/README.md) – общи правила (Git, работа с AI), насоки по задачи за всеки Pod и чеклист „готово ли е“.
AI асистентите (Cursor, Copilot, Claude Code, Codex) четат автоматично [AGENTS.md](AGENTS.md); ако ползваш AI в браузъра, копирай го в началото на разговора.

## Git правила

- `main` – продукция, защитен, merge само чрез PR и одобрение от ментора.
- `develop` – интеграция; всички PR-и се правят към `develop`.
- Бранчове: `feature/<issue-id>-<кратко-име>` и `fix/<issue-id>-<кратко-име>`, напр. `feature/12-catalog-filters`.
- Комит съобщения: `[#12] Добавя филтър по цена` (номерът на Issue-то отпред).
- PR описанието съдържа `Closes #12`.
- Пипай САМО файловете на своя Pod. Общи файлове (`frontend/js/api.js`, `frontend/js/mock-data.json`) се променят след съгласуване в Issue.
- Ако PR-ът променя колони в Sheets, API параметри или добавя функционалност, обнови съответния файл в `/docs` в същия PR – иначе няма merge.

## Pods (потоци)

| Pod | Отговорност | Файлове |
|---|---|---|
| Pod 1 – Data/Sheets | поправка на таблиците, DASHBOARD, архив | `apps-script/db_*.gs`, `docs/ARCHITECTURE.md` |
| Pod 2 – API/Portals | REST API, кеш, Google Sign-In, снимки, XML Feed | `apps-script/api_*.gs`, `frontend/js/api.js` |
| Pod 3 – Public Catalog | дизайн система, начална страница, каталог, филтри | `frontend/index.html`, `frontend/catalog.html`, `frontend/js/catalog.js`, `frontend/css/` |
| Pod 4 – Details/Tools | детайлна страница, галерия, карта, калкулатор, форми | `frontend/property.html`, `frontend/js/property.js`, `frontend/js/calculator.js` |
| Pod 5 – Admin/QA/Docs | админ панел, Chart.js, QA, деплой, ръководства | `frontend/admin/*`, `docs/DEPLOYMENT.md`, `docs/HANDOVER_ROADMAP.md`, `docs/manuals/*` |

### Екип от 10 ученика

- Всеки Pod има **Разработчик А (Ядро)** и **Разработчик Б (Надграждане)** – по 240 ч. всеки. Задачите на Б са с етикет `developer-b`.
- **Лидери** (етикет `lead`):
  - Pod 2 · Б – **Backend лидер** за Pod 1 и Pod 2
  - Pod 5 · Б – **Frontend/QA лидер** за Pod 3, Pod 4 и Pod 5
- Лидерите правят първото ревю на PR-ите, помагат при Git конфликти и блокери и пишат седмично обобщение. Финалното одобрение и merge в `main` остават при ментора.

## Версии

v0.1.0 (Седм. 1) → v0.2.0 → v0.3.0 → v0.4.0 → v0.5.0 → v1.0.0 (Седм. 6). Виж [docs/CHANGELOG.md](docs/CHANGELOG.md).
