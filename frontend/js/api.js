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

async function loadMock() {
  const res = await fetch(MOCK_URL);
  if (!res.ok) throw new Error("Неуспешно зареждане на mock-data.json");
  return res.json();
}

async function apiGet(action, params = {}) {
  const url = new URL(CONFIG.API_URL);
  url.search = new URLSearchParams({ action, ...params }).toString();
  const res = await fetch(url);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "API грешка");
  return json.data;
}

async function apiPost(action, body = {}) {
  // text/plain избягва CORS preflight към Apps Script
  const res = await fetch(CONFIG.API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...body }),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "API грешка");
  return json.data;
}

/** Публичен каталог. filters: { dealType, type, city, district, priceMin, priceMax, areaMin, areaMax } */
export async function listProperties(filters = {}) {
  if (CONFIG.USE_MOCK) return (await loadMock()).properties;
  return apiGet("listProperties", filters);
}

/** Детайли за един имот */
export async function getProperty(id) {
  if (CONFIG.USE_MOCK) return (await loadMock()).properties.find((p) => p.id === id) || null;
  return apiGet("getProperty", { id });
}

/** Запитване за оглед → КУПУВАЧИ */
export async function createInquiry(data) {
  if (CONFIG.USE_MOCK) { console.info("[mock] createInquiry", data); return { id: "K-MOCK" }; }
  return apiPost("createInquiry", data);
}

/** „Заяви оценка“ → ПРОДАВАЧИ */
export async function createValuation(data) {
  if (CONFIG.USE_MOCK) { console.info("[mock] createValuation", data); return { id: "S-MOCK" }; }
  return apiPost("createValuation", data);
}

// TODO (Pod 2): dashboard, reminders, search, create, update, archive, uploadPhoto – с idToken от Google Sign-In.
