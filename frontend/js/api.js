/**
 * api.js – ЕДИНСТВЕНАТА точка за комуникация с бекенда.
 * Собственик: Pod 2. Промени само след съгласуване в Issue.
 * При бъдеща миграция (Supabase / Cloudflare R2) се сменя само този файл.
 *
 * Шаблон: функциите връщат mock данни при USE_MOCK = true.
 * TODO (Pod 2, Седмица 2–3): реални заявки към Apps Script.
 */
const CONFIG = window.APP_CONFIG || { USE_MOCK: true };
const MOCK_URL = new URL("./mock-data.json", import.meta.url);

const TIMEOUT_MS = 15000;
const SERVER_ERROR = "Възникна грешка. Опитайте по-късно.";
const INVALID_RESPONSE = "Неочакван отговор от сървъра. Опитайте по-късно.";
const ACCESS_ERROR = "Нямате достъп. Влезте отново.";

// Пропускаме само договорените публични съобщения от API-то.
// Непознат текст може да съдържа вътрешни подробности или лични данни.
const PUBLIC_API_ERRORS = new Set([
  SERVER_ERROR,
  "Имотът не е намерен",
  "Непознато действие",
  "Невалидни данни",
  "Невалидна заявка",
  "Невалиден формат на заявката",
  "Необходим е вход",
  "Нямате достъп",
  "Сесията е изтекла",
  ACCESS_ERROR,
]);

/** Превръща грешките при fetch и четене на тялото в безопасни съобщения. */
function connectionError(error, signal) {
  if (signal.aborted || error?.name === "AbortError") {
    return new Error("Сървърът не отговаря. Опитайте отново.");
  }
  if (error instanceof SyntaxError) return new Error(INVALID_RESPONSE);
  return new Error("Няма връзка със сървъра. Проверете интернет връзката си.");
}

/** Проверява минималната структура на имот от JSON контракта. */
function isProperty(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    typeof value.id === "string" && value.id.length > 0;
}

/**
 * Изпраща заявка с timeout 15 секунди (включва четенето на отговора) и връща разчетения JSON.
 * Ползва се и от реалния API, и от mock режима, за да е еднакво поведението.
 * @param {string|URL} url Адрес на заявката.
 * @param {RequestInit} [options] Опции за fetch (метод, headers, body).
 * @returns {Promise<*>} Разчетеният JSON.
 * @throws {Error} Съобщение на български при timeout, мрежова, HTTP или JSON грешка.
 */
async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let response;
    try {
      response = await fetch(url, { ...options, signal: controller.signal });
    } catch (error) {
      throw connectionError(error, controller.signal);
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new Error(ACCESS_ERROR);
      throw new Error(SERVER_ERROR);
    }

    try {
      return await response.json();
    } catch (error) {
      throw connectionError(error, controller.signal);
    }
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Зарежда mock-data.json (ползва се при USE_MOCK = true).
 * @returns {Promise<{properties: Object[]}>} Съдържанието на mock файла.
 * @throws {Error} Съобщение на български при timeout, липса на мрежа или невалиден файл.
 */
async function loadMock() {
  const json = await fetchJson(MOCK_URL);
  if (json === null || typeof json !== "object" || !Array.isArray(json.properties) ||
      !json.properties.every(isProperty)) {
    throw new Error("Неуспешно зареждане на примерните данни. Опитайте по-късно.");
  }
  return json;
}

/**
 * Връща API_URL или хвърля грешка, ако конфигурацията е непълна.
 * @returns {string} Адресът на Apps Script Web App.
 * @throws {Error} Съобщение на български при липсващ или невалиден API_URL.
 */
function requireApiUrl() {
  if (!CONFIG.API_URL) throw new Error("Липсва адрес на сървъра. Свържете се с администратора.");
  try {
    const url = new URL(CONFIG.API_URL);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error();
    return url.href;
  } catch (ignored) {
    throw new Error("Невалиден адрес на сървъра. Свържете се с администратора.");
  }
}

/**
 * Изпраща заявка към API-то и връща `data` от отговора.
 * @param {string|URL} url Адрес на заявката.
 * @param {RequestInit} [options] Опции за fetch (метод, headers, body).
 * @returns {Promise<*>} `data` от `{ ok: true, data }`.
 * @throws {Error} Съобщение на български за: изтекло време, липса на мрежа,
 *   HTTP грешка, невалиден JSON, неочаквана форма или безопасна API грешка.
 */
async function request(url, options = {}) {
  const json = await fetchJson(url, options);
  if (json === null || typeof json !== "object" || Array.isArray(json) || typeof json.ok !== "boolean") {
    throw new Error(INVALID_RESPONSE);
  }
  if (!json.ok) {
    throw new Error(PUBLIC_API_ERRORS.has(json.error) ? json.error : SERVER_ERROR);
  }
  if (!Object.prototype.hasOwnProperty.call(json, "data")) throw new Error(INVALID_RESPONSE);
  return json.data;
}

/**
 * GET заявка към Apps Script.
 * @param {string} action Име на действието (напр. "listProperties").
 * @param {Object<string, string|number>} [params] Допълнителни параметри.
 * @returns {Promise<*>} `data` от отговора.
 * @throws {Error} Виж `request`.
 */
async function apiGet(action, params = {}) {
  const url = new URL(requireApiUrl());
  url.search = new URLSearchParams({ ...params, action }).toString();
  return request(url);
}

/**
 * POST заявка към Apps Script (text/plain, без CORS preflight).
 * @param {string} action Име на действието (напр. "createInquiry").
 * @param {Object} [body] Данни, които се изпращат в тялото.
 * @returns {Promise<*>} `data` от отговора.
 * @throws {Error} Виж `request`.
 */
async function apiPost(action, body = {}) {
  let payload;
  try {
    payload = JSON.stringify({ ...body, action });
  } catch (ignored) {
    throw new Error("Невалидни данни");
  }
  // text/plain избягва CORS preflight към Apps Script
  return request(requireApiUrl(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: payload,
  });
}

/**
 * Публичен каталог с имоти.
 * В mock режим филтрите се игнорират и се връщат всички имоти.
 * @param {Object} [filters] Филтри: { dealType, type, city, district, priceMin, priceMax, areaMin, areaMax }.
 * @returns {Promise<Object[]>} Масив от имоти по контракта на mock-data.json,
 *   напр. [{ id: "PS001", dealType: "sale", price: 185000, area: 68, photos: [...] }].
 * @throws {Error} Съобщение на български при проблем със заявката.
 */
export async function listProperties(filters = {}) {
  if (CONFIG.USE_MOCK) return (await loadMock()).properties;
  const properties = await apiGet("listProperties", filters);
  if (!Array.isArray(properties) || !properties.every(isProperty)) throw new Error(INVALID_RESPONSE);
  return properties;
}

/**
 * Детайли за един имот.
 * @param {string} id ID на имота, напр. "PS001".
 * @returns {Promise<Object>} Имотът по контракта на mock-data.json.
 * @throws {Error} „Имотът не е намерен“, ако няма такъв имот (еднакво в mock и в реален режим),
 *   или друго съобщение на български при проблем със заявката.
 */
export async function getProperty(id) {
  if (CONFIG.USE_MOCK) {
    const property = (await loadMock()).properties.find((p) => p.id === id);
    if (!property) throw new Error("Имотът не е намерен");
    return property;
  }
  const property = await apiGet("getProperty", { id });
  if (!isProperty(property)) throw new Error(INVALID_RESPONSE);
  return property;
}

/** Изпраща публична форма и проверява договора за ID на създадения запис. */
async function submitForm(action, data) {
  const result = await apiPost(action, data);
  if (!result || typeof result.id !== "string" || !result.id) {
    throw new Error(INVALID_RESPONSE);
  }
  return result;
}

/**
 * Запитване за оглед → КУПУВАЧИ.
 * @param {{name: string, phone: string, propertyId?: string, message?: string}} data Данни от формата.
 * @returns {Promise<{id: string}>} ID на записа, напр. { id: "K-MOCK" } в mock режим.
 * @throws {Error} Съобщение на български при невалидни данни или проблем със заявката.
 */
export async function createInquiry(data) {
  if (CONFIG.USE_MOCK) { console.info("[mock] createInquiry"); return { id: "K-MOCK" }; }
  return submitForm("createInquiry", data);
}

/**
 * „Заяви оценка“ → ПРОДАВАЧИ.
 * @param {{name: string, phone: string, address?: string, type?: string, message?: string}} data Данни от формата.
 * @returns {Promise<{id: string}>} ID на записа, напр. { id: "S-MOCK" } в mock режим.
 * @throws {Error} Съобщение на български при невалидни данни или проблем със заявката.
 */
export async function createValuation(data) {
  if (CONFIG.USE_MOCK) { console.info("[mock] createValuation"); return { id: "S-MOCK" }; }
  return submitForm("createValuation", data);
}

// TODO (Pod 2): dashboard, reminders, search, create, update, archive, uploadPhoto – с idToken от Google Sign-In.
