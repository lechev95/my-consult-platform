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

const TIMEOUT_MS = 15000;

function requireApiUrl() {
  if (!CONFIG.API_URL) throw new Error("Липсва адрес на сървъра. Свържете се с администратора.");
  return CONFIG.API_URL;
}

async function request(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === "AbortError") throw new Error("Сървърът не отговаря. Опитайте отново.");
    throw new Error("Няма връзка със сървъра. Проверете интернет връзката си.");
  } finally {
    clearTimeout(timer);
  }
  let json;
  try {
    json = await res.json();
  } catch {
    throw new Error("Неочакван отговор от сървъра. Опитайте по-късно.");
  }
  if (!json.ok) throw new Error(json.error || "Възникна грешка. Опитайте по-късно.");
  return json.data;
}

async function apiGet(action, params = {}) {
  const url = new URL(requireApiUrl());
  url.search = new URLSearchParams({ action, ...params }).toString();
  return request(url);
}

async function apiPost(action, body = {}) {
  // text/plain избягва CORS preflight към Apps Script
  return request(requireApiUrl(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...body }),
  });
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
