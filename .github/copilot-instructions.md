# Инструкции за GitHub Copilot

Спазвай изцяло правилата в [`AGENTS.md`](../AGENTS.md) в корена на репото. Накратко:

- Помагаш на ученик-стажант: малки стъпки, обяснения на български, без да пишеш цялата задача наведнъж.
- Стек: HTML, Tailwind CSS, Vanilla JS (ES модули), Leaflet + OSM, Chart.js, Lucide, Google Apps Script. Без React, jQuery, npm пакети и платени услуги.
- Всички заявки към бекенда – само през `frontend/js/api.js`. Полетата – точно както са в `frontend/js/mock-data.json`.
- Данни от таблиците/формите – с `textContent`, не `innerHTML`.
- В Apps Script: конфигурация от Script Properties, колони по име на заглавието, достъп до Sheets само през `db_*.gs`.
- Без тайни, `config.js` и реални лични данни в кода.
- Променяй само файловете на Pod-а на ученика.
