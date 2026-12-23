/**
 * Централизирано логване за API. В листа попадат само стойности от тези списъци.
 * Сурови изключения, параметри на заявки и текст от потребители не се записват.
 */
const API_LOG_ACTIONS = [
  "health", "listProperties", "getProperty", "createInquiry", "createValuation",
  "dashboard", "reminders", "search", "create", "update", "archive",
  "uploadPhoto", "xmlFeed"
];

const API_LOG_MESSAGES = Object.freeze({
  INTERNAL_ERROR: "Неочаквана вътрешна грешка.",
  INVALID_ACTION: "Непознато действие.",
  INVALID_REQUEST: "Невалиден формат на заявката.",
  VALIDATION_FAILED: "Невалидни данни.",
  SHEET_READ_FAILED: "Неуспешно четене от таблица.",
  SHEET_WRITE_FAILED: "Неуспешен запис в таблица.",
  PROPERTY_OPERATION_FAILED: "Неуспешна операция с имот.",
  EXTERNAL_SERVICE_FAILED: "Грешка при външна услуга.",
  AUTH_FAILED: "Неуспешна проверка на достъпа."
});

const API_LOG_HEADERS = ["Date", "Action", "Message"];
let apiLogInProgress = false;

/**
 * Превръща грешката в безопасно съобщение от фиксирания списък (до 500 символа).
 * @param {*} error Код от API_LOG_MESSAGES или неочаквана стойност.
 * @returns {string} Безопасно съобщение.
 */
function sanitizeLogMessage_(error) {
  const known = typeof error === "string" &&
    Object.prototype.hasOwnProperty.call(API_LOG_MESSAGES, error);
  return (known ? API_LOG_MESSAGES[error] : API_LOG_MESSAGES.INTERNAL_ERROR).slice(0, 500);
}

/**
 * Записва една грешка в LOG. В случай на неуспех връща false,
 * за да може извикващият код да върне оригиналния API отговор.
 * @param {*} action Действие от API спецификацията.
 * @param {*} error Код на грешката или изключение (с безопасен fallback).
 * @returns {boolean} Успешен ли е записът.
 */
function logError(action, error) {
  if (apiLogInProgress) return false;
  apiLogInProgress = true;
  let lock;
  let acquired = false;
  try {
    lock = LockService.getScriptLock();
    acquired = lock.tryLock(1000);
    if (!acquired) {
      console.error("LOG: неуспешно получаване на заключване.");
      return false;
    }

    const sheet = getApiLogSheet_();
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const columns = API_LOG_HEADERS.map(header => headers.indexOf(header));
    if (columns.some(index => index < 0) ||
        API_LOG_HEADERS.some(header => headers.filter(value => value === header).length !== 1)) {
      throw new Error("Invalid LOG headers");
    }

    const row = Array(headers.length).fill("");
    row[columns[0]] = new Date();
    row[columns[1]] = API_LOG_ACTIONS.includes(action) ? action : "unknown";
    row[columns[2]] = sanitizeLogMessage_(error);
    sheet.appendRow(row);
    SpreadsheetApp.flush();
    return true;
  } catch (ignored) {
    // Никога не изпращаме суровата грешка към конзолата и не логваме повторно.
    console.error("LOG: неуспешен запис.");
    return false;
  } finally {
    try {
      if (acquired) lock.releaseLock();
    } catch (ignored) {
      console.error("LOG: неуспешно освобождаване на заключване.");
    } finally {
      apiLogInProgress = false;
    }
  }
}

/**
 * Намира LOG в изрично конфигурираната таблица от SHEET_IDS.LOG.
 * Заглавия се създават само в празен лист, без промени по другите листове.
 * @returns {GoogleAppsScript.Spreadsheet.Sheet}
 */
function getApiLogSheet_() {
  const rawIds = PropertiesService.getScriptProperties().getProperty("SHEET_IDS");
  const ids = JSON.parse(rawIds || "{}");
  if (!ids || typeof ids.LOG !== "string" || !ids.LOG.trim()) {
    throw new Error("Missing LOG spreadsheet configuration");
  }

  const spreadsheet = SpreadsheetApp.openById(ids.LOG.trim());
  const sheet = spreadsheet.getSheetByName("LOG") || spreadsheet.insertSheet("LOG");
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, API_LOG_HEADERS.length).setValues([API_LOG_HEADERS]);
    sheet.getRange("A:A").setNumberFormat("dd.MM.yyyy HH:mm:ss");
  }
  return sheet;
}

/**
 * Общ отговор за неочаквана API грешка. Рутерът го вика веднъж
 * след освобождаване на заключванията от операцията.
 * @param {*} action Действие в API.
 * @param {*} error Код на категорията или изключение.
 * @returns {{ok: false, error: string}} Стандартизиран публичен отговор.
 */
function apiLoggedFailure(action, error) {
  logError(action, error);
  return { ok: false, error: "Възникна грешка. Опитайте по-късно." };
}
