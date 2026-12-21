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

/**
 * Изпраща заявка с timeout 15 секунди (включва четенето на отговора) и връща разчетения JSON.
 * Ползва се и от реалния API, и от mock режима, за да е еднакво поведението.
 * @param {string|URL} url Адрес на заявката.
 * @param {RequestInit} [options] Опции за fetch (метод, headers, body).
 * @returns {Promise<*>} Разчетеният JSON.
 * @throws {Error} Съобщение на български за: изтекло време, липса на мрежа или отговор, който не е JSON.
 */
async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return await res.json();
  } catch (err) {
    if (err.name === "AbortError") throw new Error("Сървърът не отговаря. Опитайте отново.");
    if (err instanceof SyntaxError) throw new Error("Неочакван отговор от сървъра. Опитайте по-късно.");
    throw new Error("Няма връзка със сървъра. Проверете интернет връзката си.");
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
  if (json === null || typeof json !== "object" || !Array.isArray(json.properties)) {
    throw new Error("Неуспешно зареждане на примерните данни. Опитайте по-късно.");
  }
  return json;
}

/**
 * Връща API_URL или хвърля грешка, ако конфигурацията е непълна.
 * @returns {string} Адресът на Apps Script Web App.
 * @throws {Error} „Липсва адрес на сървъра…“ ако API_URL не е зададен.
 */
function requireApiUrl() {
  if (!CONFIG.API_URL) throw new Error("Липсва адрес на сървъра. Свържете се с администратора.");
  return CONFIG.API_URL;
}

/**
 * Изпраща заявка към API-то и връща `data` от отговора.
 * @param {string|URL} url Адрес на заявката.
 * @param {RequestInit} [options] Опции за fetch (метод, headers, body).
 * @returns {Promise<*>} `data` от `{ ok: true, data }`.
 * @throws {Error} Съобщение на български за: изтекло време, липса на мрежа,
 *   отговор, който не е JSON или няма очакваната форма, или `{ ok: false, error }` от сървъра.
 */
async function request(url, options = {}) {
  const json = await fetchJson(url, options);
  if (json === null || typeof json !== "object" || typeof json.ok !== "boolean") {
    throw new Error("Неочакван отговор от сървъра. Опитайте по-късно.");
  }
  if (!json.ok) {
    throw new Error(typeof json.error === "string" && json.error ? json.error : "Възникна грешка. Опитайте по-късно.");
  }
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
  url.search = new URLSearchParams({ action, ...params }).toString();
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
  // text/plain избягва CORS preflight към Apps Script
  return request(requireApiUrl(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...body }),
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
  return apiGet("listProperties", filters);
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
  return apiGet("getProperty", { id });
}

/**
 * Запитване за оглед → КУПУВАЧИ.
 * @param {{name: string, phone: string, propertyId?: string, message?: string}} data Данни от формата.
 * @returns {Promise<{id: string}>} ID на записа, напр. { id: "K-MOCK" } в mock режим.
 * @throws {Error} Съобщение на български при невалидни данни или проблем със заявката.
 */
export async function createInquiry(data) {
  if (CONFIG.USE_MOCK) { console.info("[mock] createInquiry"); return { id: "K-MOCK" }; }
  return apiPost("createInquiry", data);
}

/**
 * „Заяви оценка“ → ПРОДАВАЧИ.
 * @param {{name: string, phone: string, address?: string, type?: string, message?: string}} data Данни от формата.
 * @returns {Promise<{id: string}>} ID на записа, напр. { id: "S-MOCK" } в mock режим.
 * @throws {Error} Съобщение на български при невалидни данни или проблем със заявката.
 */
export async function createValuation(data) {
  if (CONFIG.USE_MOCK) { console.info("[mock] createValuation"); return { id: "S-MOCK" }; }
  return apiPost("createValuation", data);
}

// TODO (Pod 2): dashboard, reminders, search, create, update, archive, uploadPhoto – с idToken от Google Sign-In.
