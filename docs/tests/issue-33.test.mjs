// Изолирани тестове за #33: node --test docs/tests/issue-33.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as api from "../../frontend/js/api.js";

const mockData = JSON.parse(readFileSync(new URL("../../frontend/js/mock-data.json", import.meta.url), "utf8"));
const sale = mockData.properties.find((property) => property.dealType === "sale");
const rent = mockData.properties.find((property) => property.dealType === "rent");
const portals = {
  "imot.bg": "https://www.imot.bg/",
  "alo.bg": "https://www.alo.bg/choose_subcat.php",
};
const prepare = (overrides = {}, portal = "imot.bg") => api.formatForPortal({ ...sale, ...overrides }, portal);

for (const property of mockData.properties) {
  for (const [portal, url] of Object.entries(portals)) {
    test(`${property.id}: ${property.type}, ${property.dealType}, ${portal}`, () => {
      const input = Object.freeze(structuredClone(property));
      const result = api.formatForPortal(input, portal);
      assert.equal(result.portal, portal);
      assert.equal(result.portalUrl, url);
      assert.equal(result.parameters.price, property.price);
      assert.equal(result.parameters.area, property.area);
      assert.equal(result.parameters.currency, "EUR");
      assert.equal(result.parameters.type, property.type);
      assert.equal(result.parameters.dealType, property.dealType === "sale" ? "Продажба" : "Наем");
      assert.equal(result.parameters.city, property.city);
      assert.equal(result.parameters.district, property.district);
      assert.ok(result.title.toLowerCase().includes(property.type.toLowerCase()));
      assert.ok(result.title.includes(property.city));
      assert.match(result.title, property.dealType === "sale" ? /Продава/u : /под наем/u);
      assert.match(result.clipboardText, /ЗАГЛАВИЕ\n\n[\s\S]+\n\nОПИСАНИЕ\n\n[\s\S]+\n\nПАРАМЕТРИ\n\n/u);
      assert.doesNotMatch(result.clipboardText, /undefined|null|NaN|https?:|@/u);
      assert.ok(!result.clipboardText.includes(property.address));
      assert.ok(!result.clipboardText.includes(String(property.lat)));
      assert.ok(!result.clipboardText.includes(String(property.lng)));
      if (property.type === "Парцел") {
        for (const field of ["rooms", "floor", "totalFloors", "yearBuilt", "exposure", "heating"]) {
          assert.ok(!Object.hasOwn(result.parameters, field));
        }
      } else {
        assert.equal(result.parameters.floor, property.floor);
      }
      assert.deepEqual(input, property);
      assert.deepEqual(api.formatForPortal(input, portal), result);
    });
  }
}

test("Липсващи заглавие, описание и незадължителни параметри", () => {
  const result = prepare({ title: undefined, description: "", district: null, rooms: undefined,
    floor: null, totalFloors: undefined, yearBuilt: 0, heating: "—", exposure: "", photos: [] });
  assert.equal(result.title, "Продава апартамент – София");
  assert.match(result.description, /Апартамент за продажба – София\. Площ: 68 кв\.м\./u);
  assert.deepEqual(result.parameters, { dealType: "Продажба", type: "Апартамент", city: "София",
    price: 185000, currency: "EUR", area: 68 });
  assert.match(result.warnings.join("\n"), /Липсва публично заглавие/u);
  assert.match(result.warnings.join("\n"), /Липсва публично описание/u);
  assert.match(result.warnings.join("\n"), /Липсват снимки/u);
  assert.doesNotMatch(result.clipboardText, /undefined|null|NaN/u);
});

test("Нулев етаж, дробна площ, голяма цена и валута", () => {
  const result = prepare({ floor: 0, totalFloors: 6, area: 92.5, price: 1234567.89 });
  assert.equal(result.parameters.floor, 0);
  assert.equal(result.parameters.price, 1234567.89);
  assert.match(result.clipboardText, /Етаж: 0 от 6/u);
  assert.match(result.clipboardText, /1 234 567,89 €/u);
  assert.match(result.clipboardText, /92,5 кв\.м\./u);
  assert.equal(prepare({ price: 0 }).parameters.price, 0);
  assert.match(prepare({ price: 0 }).warnings.join(" "), /0 €/u);
  assert.match(api.formatForPortal({ ...rent, price: 850 }, "alo.bg").clipboardText, /850 €\/месец/u);
});

test("Невалидни незадължителни числа се пропускат", () => {
  const result = prepare({ rooms: -1, floor: 9, totalFloors: 3, yearBuilt: Infinity });
  assert.equal(result.parameters.floor, 9);
  for (const field of ["rooms", "totalFloors", "yearBuilt"]) assert.ok(!Object.hasOwn(result.parameters, field));
  assert.match(result.warnings.join(" "), /надвишава/u);
  assert.ok(!Object.hasOwn(prepare({ floor: -1 }).parameters, "floor"));
});

for (const input of [null, undefined, "имот", 1, [], new Date(), new Map()]) {
  test(`Невалиден имот: ${String(input)}`, () => {
    assert.throws(() => api.formatForPortal(input, "imot.bg"), /Невалидни данни за имота/u);
  });
}
test("Празен имот, непозната сделка и липсващи задължителни текстове", () => {
  assert.throws(() => api.formatForPortal({}, "imot.bg"), /Невалиден вид сделка/u);
  assert.throws(() => prepare({ dealType: "lease" }), /Невалиден вид сделка/u);
  for (const overrides of [{ city: " " }, { city: null }, { city: "undefined" }, { type: "" }, { type: "Чужд тип" }]) {
    assert.throws(() => prepare(overrides), /Липсва необходимата информация/u);
  }
});

test("Невалидни цени и площи", () => {
  for (const price of [-1, NaN, Infinity, "1000", null, undefined]) {
    assert.throws(() => prepare({ price }), /Невалидна цена/u);
  }
  for (const area of [-1, 0, NaN, Infinity, "85", null, undefined]) {
    assert.throws(() => prepare({ area }), /Невалидна площ/u);
  }
});

test("Неподдържани портали и подмяна на URL", () => {
  for (const portal of [null, undefined, "https://www.imot.bg/", "IMOT.BG", "__proto__", "constructor", ["imot.bg"]]) {
    assert.throws(() => api.formatForPortal(sale, portal), /Неподдържан портал/u);
  }
  assert.equal(prepare({ portalUrl: "https://example.invalid/" }).portalUrl, portals["imot.bg"]);
});

test("Публично заглавие без повторена сделка и местоположение", () => {
  const result = prepare({ title: "  Продава   двустаен апартамент – София, Лозенец  " });
  assert.equal(result.title, "Продава двустаен апартамент – София, Лозенец");
  assert.equal(prepare({ title: "Под наем двустаен апартамент в Лозенец" }).title, result.title);
  assert.equal(prepare({ title: "" }).title, result.title);
});

test("Многоредов текст, кирилица, HTML и дълъг текст", () => {
  const result = prepare({ description: "<p>Първи   параграф.</p>\r\n<p>Втори параграф с <b>тераса</b>.</p>" });
  assert.equal(result.description, "Първи параграф.\n\nВтори параграф с тераса.");
  const html = prepare({ description: "<script>\nalert('secret')\n</script>" });
  assert.doesNotMatch(html.description, /script|alert|secret/u);
  assert.match(html.warnings.join(" "), /маркиране/u);
  const long = "Просторен имот. ".repeat(1000).trim();
  assert.equal(prepare({ description: long }, "alo.bg").description, long);
  assert.match(prepare({ description: long }, "alo.bg").warnings.join(" "), /дължината на текста/u);
});

test("Частни полета и чувствителни фрагменти от публичния текст", () => {
  const property = { ...sale, ownerName: "Тестов Собственик", phone: "0880 000 000", email: "test@example.invalid",
    internalNotes: "Само за екипа", idToken: "TEST-PRIVATE-TOKEN", apiKey: "TEST-KEY", sheetId: "TEST-SHEET",
    commission: 3, contractDetails: "Вътрешен договор", photos: ["https://drive.google.com/private-photo"],
    title: `Апартамент на ${sale.address}`, description: ["Южно изложение.", "Тестов Собственик",
      "0880 000 000", "test@example.invalid", "Само за екипа", "TEST-PRIVATE-TOKEN", "TEST-KEY", "TEST-SHEET",
      "Комисионна 3%", "Вътрешен договор", sale.address, `${sale.lat}, ${sale.lng}`, "https://drive.google.com/private-photo"].join("\n\n") };
  const result = api.formatForPortal(property, "alo.bg");
  assert.equal(result.description, "Южно изложение.");
  const serialized = JSON.stringify(result);
  for (const secret of [property.ownerName, property.phone, property.email, property.internalNotes, property.idToken,
    property.apiKey, property.sheetId, property.contractDetails, property.address, String(property.lat), String(property.lng),
    property.photos[0], property.id]) assert.ok(!serialized.includes(secret), "Частна стойност в резултата");
  assert.match(result.warnings.join(" "), /непублични данни/u);
  assert.deepEqual(Object.keys(result.parameters).sort(), ["dealType", "type", "city", "district", "price", "currency",
    "area", "rooms", "floor", "totalFloors", "yearBuilt", "exposure", "heating"].sort());
});

test("Чиста функция без мрежа, clipboard, DOM, отваряне на прозорец или логване", (t) => {
  const fail = () => assert.fail("Неочакван страничен ефект");
  t.mock.method(globalThis, "fetch", fail);
  t.mock.method(console, "log", fail);
  t.mock.method(console, "info", fail);
  t.mock.method(console, "error", fail);
  t.mock.getter(globalThis, "navigator", fail);
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, get: fail });
  try {
    assert.equal(prepare().portal, "imot.bg");
    assert.equal(prepare({}, "alo.bg").portal, "alo.bg");
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  }
});

test("Съществуващ API: mock каталог, детайли, запитване и оценка", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => mockData }));
  t.mock.method(console, "info", () => {});
  assert.deepEqual(await api.listProperties({ city: "Тест" }), mockData.properties);
  assert.deepEqual(await api.getProperty(sale.id), sale);
  await assert.rejects(api.getProperty("missing"), /Имотът не е намерен/u);
  assert.deepEqual(await api.createInquiry({}), { id: "K-MOCK" });
  assert.deepEqual(await api.createValuation({}), { id: "S-MOCK" });
});

test("Съществуващ реален API: GET, POST text/plain, timeout и съобщения", async (t) => {
  globalThis.window = { APP_CONFIG: { USE_MOCK: false, API_URL: "https://example.invalid/api" } };
  try {
    const realApi = await import("../../frontend/js/api.js?issue33-real");
    const requests = [];
    let response = { ok: true, data: mockData.properties };
    t.mock.method(globalThis, "fetch", async (url, options) => {
      requests.push({ url: new URL(url), options });
      return { ok: true, json: async () => response };
    });
    const originalSetTimeout = globalThis.setTimeout;
    const delays = [];
    t.mock.method(globalThis, "setTimeout", (callback, delay) => {
      delays.push(delay);
      return originalSetTimeout(callback, delay);
    });
    assert.deepEqual(await realApi.listProperties({ city: "София" }), response.data);
    assert.equal(requests[0].url.searchParams.get("action"), "listProperties");
    assert.equal(requests[0].url.searchParams.get("city"), "София");
    response = { ok: true, data: sale };
    assert.deepEqual(await realApi.getProperty(sale.id), sale);
    assert.equal(requests[1].url.searchParams.get("id"), sale.id);
    response = { ok: true, data: { id: "TEST" } };
    assert.deepEqual(await realApi.createInquiry({ name: "Тест" }), response.data);
    assert.deepEqual(await realApi.createValuation({ type: "Апартамент" }), response.data);
    for (const request of requests.slice(2)) {
      assert.equal(request.options.method, "POST");
      assert.equal(request.options.headers["Content-Type"], "text/plain;charset=utf-8");
      assert.ok(request.options.signal instanceof AbortSignal);
    }
    assert.equal(JSON.parse(requests[2].options.body).action, "createInquiry");
    assert.equal(JSON.parse(requests[3].options.body).action, "createValuation");
    assert.deepEqual(delays, [15000, 15000, 15000, 15000]);
    response = { ok: false, error: "Имотът не е намерен" };
    await assert.rejects(realApi.getProperty("missing"), /Имотът не е намерен/u);
    assert.equal(realApi.formatForPortal(sale, "imot.bg").parameters.price, sale.price);
  } finally {
    delete globalThis.window;
  }
});
