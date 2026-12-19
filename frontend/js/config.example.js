// Копирай този файл като config.js (config.js НЕ се комитва – виж .gitignore).
// Тук няма тайни: API_URL и GOOGLE_CLIENT_ID са публични стойности.
window.APP_CONFIG = {
  // URL на Google Apps Script Web App (виж docs/DEPLOYMENT.md)
  API_URL: "https://script.google.com/macros/s/XXXXXXXX/exec",
  // true = чете frontend/js/mock-data.json вместо API (за Pod 3, 4, 5 до готовност на API-то)
  USE_MOCK: true,
  // OAuth Client ID за Google Sign-In в админ панела
  GOOGLE_CLIENT_ID: "XXXXXXXX.apps.googleusercontent.com",
};
