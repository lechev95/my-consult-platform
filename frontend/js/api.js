/**
 * api.js – ЕДИНСТВЕНАТА точка за комуникация с бекенда.
 * Собственик: Pod 2. Промени само след съгласуване в Issue.
 * При бъдеща миграция (Supabase / Cloudflare R2) се сменя само този файл.
 *
 * Шаблон: функциите връщат mock данни при USE_MOCK = true.
 * TODO (Pod 2, Седмица 2–3): реални заявки към Apps Script.
 */
const CONFIG = globalThis.window?.APP_CONFIG || { USE_MOCK: true };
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

// Issue #33: локална подготовка за ръчно публикуване. URL адресите са константи,
// независими от данните на имота и от настройките за Apps Script.
const PORTAL_CONFIG = {
  "imot.bg": {
    url: "https://www.imot.bg/",
    navigationWarning: "Влезте в профила си в imot.bg и изберете „Добави обява“.",
  },
  "alo.bg": {
    url: "https://www.alo.bg/choose_subcat.php",
    navigationWarning: "Влезте в профила си в alo.bg и изберете категория за публикуване.",
  },
};

const RESIDENTIAL_TYPES = new Set(["Апартамент", "Къща", "Гарсониера"]);
const PROPERTY_TYPES = new Set([...RESIDENTIAL_TYPES, "Офис", "Магазин", "Парцел"]);
const LISTING_NUMBER = new Intl.NumberFormat("bg-BG", { maximumSignificantDigits: 21 });

// Тези стойности служат единствено за откриване на частни данни, попаднали
// по погрешка в публичен текст. Никоя от тях не се добавя към обявата.
const PRIVATE_FIELDS = [
  "id", "address", "lat", "lng", "name", "owner", "client", "tenant", "landlord", "seller", "buyer",
  "ownerName", "clientName", "tenantName",
  "landlordName", "sellerName", "buyerName", "brokerName", "phone", "email",
  "ownerPhone", "tenantPhone", "landlordPhone", "sellerPhone", "buyerPhone",
  "clientPhone", "ownerEmail", "clientEmail", "tenantEmail", "sellerEmail", "buyerEmail",
  "notes", "internalNotes", "contractDetails", "idToken", "token", "apiKey", "sheetId",
  "spreadsheetId", "internalId", "privateLink", "password", "accessToken",
];

function normalizedText(value) {
  return typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "";
}

function isPrivateText(text, privateValues) {
  const lower = text.toLocaleLowerCase("bg-BG");
  // Контакти, URL, кодове, адреси и изрично обозначена вътрешна информация.
  const contactPattern = /@|https?:|www\.|(?:[\p{L}\d-]+\.)+(?:bg|com|net|org|io|info|eu)(?![\p{L}\d])|(?:\+?\d[\s().-]*){9,}/iu;
  const addressPattern = /(?:^|[^\p{L}])(?:ул\.|бул\.|адрес\s*:|тел\.)/iu;
  const privateLabelPattern = /(?:^|[^\p{L}])(?:телефон|e-mail|имейл|email|егн|собственик|наемател|наемодател|продавач|купувач|клиент|комисион\p{L}*|договор\p{L}*|бележки|парола|token|bearer|api[_ -]?key|sheet[_ -]?id)(?!\p{L})/iu;
  return contactPattern.test(text) || addressPattern.test(text) || privateLabelPattern.test(text)
    || privateValues.some((value) => lower.includes(value));
}

function publicText(value, privateValues, warnings, label, multiline = false) {
  if (typeof value !== "string") return "";
  // Допускаме само обикновени знаци за форматиране и параграфи; непознато
  // маркиране или код се пропуска заедно със засегнатия фрагмент.
  const plain = value.replace(/\r\n?/g, "\n")
    .replace(/<\/?(?:p|div)>|<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/?(?:b|strong|i|em|u)>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*\*|__|`/g, "");
  if (/[<>]|&(?:#\w+|\w+);|[\p{Cf}]/u.test(plain)) {
    warnings.push(`„${label}“ съдържа непознато маркиране. Текстът е пропуснат.`);
    return "";
  }
  const fragments = (multiline ? plain.split(/\n+/) : [plain]).map(normalizedText).filter(Boolean);
  const safe = fragments.filter((fragment) => !/[\p{Cc}]|\b(?:undefined|null|NaN)\b/u.test(fragment) && !isPrivateText(fragment, privateValues));
  if (safe.length !== fragments.length) {
    warnings.push(`„${label}“ съдържа потенциално непублични данни или маркиране. Засегнатият текст е пропуснат.`);
  }
  return safe.filter((fragment) => !/^(?:[-–—]+|null|undefined|nan)$/iu.test(fragment)).join(multiline ? "\n\n" : " ");
}

function formatListingNumber(value) {
  return LISTING_NUMBER.format(value).replace(/[\u00a0\u202f]/g, " ");
}

function listingTitle(source, parameters) {
  const { dealType, type, rooms, city, district } = parameters;
  const apartmentNames = ["", "Едностаен", "Двустаен", "Тристаен", "Четиристаен"];
  const apartmentName = rooms >= 5 ? "Многостаен" : apartmentNames[rooms];
  const fallback = type === "Апартамент" && apartmentName ? `${apartmentName} апартамент` : type;
  // Използваме смисленото публично заглавие, като премахваме повторени
  // обозначения за сделка. При липса на тип използваме фактическия шаблон.
  let title = source.replace(/(?:^|\s)(?:продава се|продава|продажба на|за продажба|отдава се под наем|отдава под наем|под наем|за наем|продажба:|наем:)(?=\s|$)/giu, " ");
  title = normalizedText(title).replace(/^[\s,–-]+|[\s,–-]+$/g, "");
  if (type === "Апартамент" && !/апартамент/iu.test(title)) {
    title = title.replace(/^(едностаен|двустаен|тристаен|четиристаен|многостаен)(?=\s|$)/iu, "$1 апартамент");
  }
  if (!title.toLocaleLowerCase("bg-BG").includes(type.toLocaleLowerCase("bg-BG"))) title = fallback;

  // Премахваме точните завършващи локации (например „в Лозенец“),
  // като запазваме съществената част от заглавието.
  for (const location of [district, city].filter(Boolean)) {
    const escaped = location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    title = title.replace(new RegExp(`(?:\\s+(?:в|гр\\.|кв\\.)\\s+|\\s*[–,-]\\s*)${escaped}$`, "iu"), "");
  }
  const lower = title.toLocaleLowerCase("bg-BG");
  const locations = [city, district].filter((location, index, values) => location
    && values.indexOf(location) === index && !lower.includes(location.toLocaleLowerCase("bg-BG"))
    && !(location === "Център" && /центъра/iu.test(title)));
  const withDeal = dealType === "Продажба"
    ? `Продава ${title[0].toLocaleLowerCase("bg-BG")}${title.slice(1)}` : `${title} под наем`;
  return locations.length ? `${withDeal} – ${locations.join(", ")}` : withDeal;
}

function listingParameterLines(parameters) {
  const { dealType, type, city, district, price, area, rooms, floor, totalFloors, yearBuilt, exposure, heating } = parameters;
  const lines = [`Вид сделка: ${dealType}`, `Вид имот: ${type}`, `Град: ${city}`];
  if (district) lines.push(`Квартал: ${district}`);
  const priceLine = `${formatListingNumber(price)} €`;
  lines.push(dealType === "Наем" ? `Месечен наем: ${priceLine}/месец` : `Цена: ${priceLine}`);
  lines.push(`Площ: ${formatListingNumber(area)} кв.м.`);
  if (rooms !== undefined) lines.push(`Брой стаи: ${rooms}`);
  if (floor !== undefined) lines.push(`Етаж: ${floor}${totalFloors === undefined ? "" : ` от ${totalFloors}`}`);
  else if (totalFloors !== undefined) lines.push(`Общо етажи: ${totalFloors}`);
  if (yearBuilt !== undefined) lines.push(`Година на строителство: ${yearBuilt} г.`);
  if (exposure) lines.push(`Изложение: ${exposure}`);
  if (heating) lines.push(`Отопление: ${heating}`);
  return lines;
}

/**
 * Подготвя публичен текст за преглед и ръчно публикуване в избрания портал.
 * @param {Object} property Имот по JSON контракта в docs/ARCHITECTURE.md §4.
 * @param {"imot.bg"|"alo.bg"} portal Портал за ръчно публикуване.
 * @returns {{portal: string, title: string, description: string, parameters: {
 *   dealType: "Продажба"|"Наем", type: string, city: string, district?: string,
 *   price: number, currency: "EUR", area: number, rooms?: number, floor?: number,
 *   totalFloors?: number, yearBuilt?: number, exposure?: string, heating?: string
 * }, clipboardText: string, portalUrl: string, warnings: string[]}} Данни за преглед.
 * @throws {Error} Българско съобщение при невалиден имот, портал, сделка или задължително поле.
 */
export function formatForPortal(property, portal) {
  if (!property || typeof property !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(property))) {
    throw new Error("Невалидни данни за имота.");
  }
  if (typeof portal !== "string" || !Object.hasOwn(PORTAL_CONFIG, portal)) throw new Error("Неподдържан портал за публикуване.");
  if (property.dealType !== "sale" && property.dealType !== "rent") throw new Error("Невалиден вид сделка.");

  const warnings = [];
  const privateValues = PRIVATE_FIELDS.map((field) => property[field])
    .filter((value) => typeof value === "string" || typeof value === "number")
    .map((value) => normalizedText(String(value)).toLocaleLowerCase("bg-BG"))
    .filter((value) => value.length >= 3);
  const type = publicText(property.type, privateValues, warnings, "Вид имот");
  const city = publicText(property.city, privateValues, warnings, "Град");
  if (!PROPERTY_TYPES.has(type) || !city) throw new Error("Липсва необходимата информация за имота (вид или град).");
  if (!Number.isFinite(property.price) || property.price < 0) throw new Error("Невалидна цена на имота.");
  if (!Number.isFinite(property.area) || property.area <= 0) throw new Error("Невалидна площ на имота.");

  const parameters = { dealType: property.dealType === "sale" ? "Продажба" : "Наем", type, city };
  function addText(field, label) {
    const value = publicText(property[field], privateValues, warnings, label);
    if (value) parameters[field] = value;
    else warnings.push(`Липсва валидна информация за „${label}“.`);
  }
  function addInteger(field, label, min) {
    const value = property[field];
    if (Number.isSafeInteger(value) && value >= min) parameters[field] = value;
    else warnings.push(`Липсва валидна информация за „${label}“.`);
  }
  addText("district", "Квартал");
  Object.assign(parameters, { price: property.price, currency: "EUR", area: property.area });
  if (property.price === 0) warnings.push("Цената е 0 €. Проверете я преди публикуване.");
  if (RESIDENTIAL_TYPES.has(type)) addInteger("rooms", "Брой стаи", 1);
  if (type !== "Парцел") {
    addInteger("floor", "Етаж", 0);
    addInteger("totalFloors", "Общо етажи", 1);
    if (parameters.floor > parameters.totalFloors) {
      delete parameters.totalFloors;
      warnings.push("Етажът надвишава общия брой етажи. Общият брой е пропуснат.");
    }
    addInteger("yearBuilt", "Година на строителство", 1);
    addText("exposure", "Изложение");
    addText("heating", "Отопление");
  }

  const sourceTitle = publicText(property.title, privateValues, warnings, "Заглавие");
  if (!sourceTitle) warnings.push("Липсва публично заглавие. Използван е фактически шаблон.");
  const title = listingTitle(sourceTitle, parameters);
  const sourceDescription = publicText(property.description, privateValues, warnings, "Описание", true);
  const description = sourceDescription
    || `${parameters.type} ${property.dealType === "sale" ? "за продажба" : "под наем"} – ${[city, parameters.district].filter(Boolean).join(", ")}. Площ: ${formatListingNumber(parameters.area)} кв.м.`;
  if (!sourceDescription) warnings.push("Липсва публично описание. Използван е фактически шаблон.");
  const clipboardText = ["ЗАГЛАВИЕ", title, "ОПИСАНИЕ", description, "ПАРАМЕТРИ", listingParameterLines(parameters).join("\n")].join("\n\n");
  const config = PORTAL_CONFIG[portal];
  warnings.push(config.navigationWarning, "Проверете категорията, задължителните полета и дължината на текста във формуляра на портала.");
  warnings.push(Array.isArray(property.photos) && property.photos.length
    ? "Качете само одобрени за публикуване снимки ръчно."
    : "Липсват снимки за имота. Добавете одобрени снимки ръчно при необходимост.");
  warnings.push("Прегледайте текста за лични и вътрешни данни преди копиране и публикуване.");
  return { portal, title, description, parameters, clipboardText, portalUrl: config.url, warnings };
}
