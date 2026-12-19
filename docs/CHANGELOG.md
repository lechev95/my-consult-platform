# Changelog

Форматът следва [Keep a Changelog](https://keepachangelog.com/bg/1.1.0/), версиите – [SemVer](https://semver.org/).

## [Unreleased]

### Добавено
- Начална структура на репото: `apps-script/`, `frontend/`, `admin/`, `docs/`, `docs/manuals/`.
- Шаблони `frontend/js/api.js`, `frontend/js/mock-data.json`, `frontend/js/config.example.js`.
- Технически документи: README, ARCHITECTURE, DEPLOYMENT, CHANGELOG, HANDOVER_ROADMAP.
- Шаблони за потребителско и администраторско ръководство в `docs/manuals/`.
- Насоки за стажантите (`docs/guides/`) и правила за AI асистенти (`AGENTS.md`).

### Променено
- Админ панелът е преместен в `frontend/admin/`, за да се публикува заедно със сайта (сайт на `/`, админ на `/admin/`).

## План на версиите

| Версия | Седмица | Съдържание |
|---|---|---|
| v0.1.0 | 1 | Оправени таблици/DASHBOARD, mock-data.json, дизайн скелет, Kanban, Cloudflare |
| v0.2.0 | 2 | Apps Script REST API + CacheService; каталог/детайли/админ върху mock |
| v0.3.0 | 3 | Връзка с реалните Sheets, Google Sign-In, Leaflet карта, мобилна версия |
| v0.4.0 | 4 | Форми към КУПУВАЧИ/ПРОДАВАЧИ, CRUD и архив в админа, надграждащи модули |
| v0.5.0 | 5 | „Подготви за imot.bg / alo.bg“, XML Feed, QA, чернови на ръководствата, демо |
| v1.0.0 | 6 | Обратна връзка от клиента, финална документация и ръководства, Handover |
