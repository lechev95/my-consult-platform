// Изолирани тестове за #32. Стартиране от корена: node --test docs/tests/issue-32.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const loggerSource = readFileSync(new URL("../../apps-script/api_log.gs", import.meta.url), "utf8");
const mockData = JSON.parse(readFileSync(new URL("../../frontend/js/mock-data.json", import.meta.url), "utf8"));
const apiUrl = new URL("../../frontend/js/api.js", import.meta.url);
const genericError = "Възникна грешка. Опитайте по-късно.";
const invalidResponse = "Неочакван отговор от сървъра. Опитайте по-късно.";
const fallbackLog = "Неочаквана вътрешна грешка.";
const sampleSecret = "Test Person, test@example.invalid, 0880000000, token=TEST-SECRET, password=TEST-PASSWORD";
let apiTestNumber = 0;

function loggerWithMocks(initialRows = null) {
  const state = {
    rows: initialRows,
    configuration: JSON.stringify({ LOG: "test-spreadsheet" }),
    mayLock: true,
    locked: false,
    releases: 0,
    created: 0,
    consoleMessages: [],
    flushes: 0,
    beforeAppend: () => {},
  };
  const sheet = {
    getLastRow: () => state.rows.length,
    getLastColumn: () => Math.max(...state.rows.map(row => row.length)),
    getRange(row, column, height, width) {
      if (row === "A:A") return { setNumberFormat: value => { state.dateFormat = value; } };
      return {
        getValues: () => [state.rows[row - 1].slice(0, width)],
        setValues: values => {
          assert.equal(state.locked, true);
          state.rows.push(Array.from(values[0]));
        },
      };
    },
    appendRow(row) {
      assert.equal(state.locked, true);
      state.beforeAppend();
      state.rows.push(Array.from(row));
    },
  };
  const context = vm.createContext({
    Date,
    console: { error: message => state.consoleMessages.push(message) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: key => {
          assert.equal(key, "SHEET_IDS");
          return state.configuration;
        },
      }),
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          if (!state.mayLock) return false;
          assert.equal(state.locked, false);
          state.locked = true;
          return true;
        },
        releaseLock: () => {
          assert.equal(state.locked, true);
          state.locked = false;
          state.releases++;
        },
      }),
    },
    SpreadsheetApp: {
      openById(id) {
        assert.equal(id, "test-spreadsheet");
        return {
          getSheetByName: name => {
            assert.equal(name, "LOG");
            return state.rows === null ? null : sheet;
          },
          insertSheet: name => {
            assert.equal(name, "LOG");
            state.created++;
            state.rows = [];
            return sheet;
          },
        };
      },
      flush() {
        assert.equal(state.locked, true);
        state.flushes++;
      },
    },
  });
  vm.runInContext(loggerSource, context);
  return { state, log: context.logError, failure: context.apiLoggedFailure };
}

test("LOG: създаване, заглавия, дата, действие и съобщение", () => {
  const { state, log } = loggerWithMocks();
  assert.equal(log("getProperty", "SHEET_READ_FAILED"), true);
  assert.equal(state.created, 1);
  assert.deepEqual(state.rows[0], ["Date", "Action", "Message"]);
  assert.ok(state.rows[1][0] instanceof Date);
  assert.deepEqual(state.rows[1].slice(1), ["getProperty", "Неуспешно четене от таблица."]);
  assert.equal(state.dateFormat, "dd.MM.yyyy HH:mm:ss");
  assert.equal(state.flushes, 1);
  assert.equal(state.releases, 1);
});

test("LOG: празен лист, повторни записи и запазване на заглавията", () => {
  const { state, log } = loggerWithMocks([]);
  assert.equal(log("create", "SHEET_WRITE_FAILED"), true);
  const firstRecord = state.rows[1].slice();
  assert.equal(log("update", "PROPERTY_OPERATION_FAILED"), true);
  assert.equal(state.created, 0);
  assert.equal(state.rows.length, 3);
  assert.deepEqual(state.rows[1], firstRecord);
  assert.equal(state.rows[2][1], "update");
});

test("LOG: пренаредени колони и стари записи", () => {
  const existing = [["Action", "Note", "Message", "Date"], ["old", "keep", "old message", "old date"]];
  const { state, log } = loggerWithMocks(existing);
  assert.equal(log("archive", "PROPERTY_OPERATION_FAILED"), true);
  assert.deepEqual(state.rows[1], ["old", "keep", "old message", "old date"]);
  assert.equal(state.rows[2][0], "archive");
  assert.equal(state.rows[2][2], "Неуспешна операция с имот.");
  assert.ok(state.rows[2][3] instanceof Date);
});

test("LOG: неподходящи или дублирани заглавия не се презаписват", () => {
  for (const headers of [["Date", "Message"], ["Date", "Action", "Action", "Message"]]) {
    const { state, log } = loggerWithMocks([headers, ["old"]]);
    assert.equal(log("search", "SHEET_READ_FAILED"), false);
    assert.deepEqual(state.rows, [headers, ["old"]]);
    assert.equal(state.releases, 1);
  }
});

test("LOG: празни и неочаквани стойности, лични данни, формули и дълъг текст", () => {
  const { state, log } = loggerWithMocks();
  const errors = [undefined, null, "", 42, {}, new Error(sampleSecret), sampleSecret,
    "=HYPERLINK(\"https://example.invalid\",\"test\")", "+12345", "-12345", "@test", "x".repeat(900)];
  for (const error of errors) assert.equal(log(sampleSecret, error), true);
  for (const row of state.rows.slice(1)) {
    assert.equal(row[1], "unknown");
    assert.equal(row[2], fallbackLog);
    assert.ok(row[2].length <= 500);
    assert.doesNotMatch(row[1], /^[=+\-@]/);
    assert.doesNotMatch(row[2], /^[=+\-@]/);
  }
  assert.equal(state.consoleMessages.length, 0);
  assert.equal(JSON.stringify(state.rows).includes("TEST-SECRET"), false);
});

test("LOG: липсваща/невалидна конфигурация връща false и освобождава lock", () => {
  for (const configuration of [null, "{bad-json", "{}", '{"LOG":42}']) {
    const { state, log } = loggerWithMocks();
    state.configuration = configuration;
    assert.equal(log("health", "INTERNAL_ERROR"), false);
    assert.equal(state.rows, null);
    assert.equal(state.releases, 1);
  }
});

test("LOG: зает lock — без запис, след освобождаване записът е възможен", () => {
  const { state, log } = loggerWithMocks();
  state.mayLock = false;
  assert.equal(log("health", "INTERNAL_ERROR"), false);
  assert.equal(state.rows, null);
  assert.equal(state.releases, 0);
  state.mayLock = true;
  assert.equal(log("health", "INTERNAL_ERROR"), true);
  assert.equal(state.releases, 1);
});

test("LOG: рекурсивно извикване не създава втори запис", () => {
  const { state, log } = loggerWithMocks();
  state.beforeAppend = () => assert.equal(log("health", "INTERNAL_ERROR"), false);
  assert.equal(log("health", "INTERNAL_ERROR"), true);
  assert.equal(state.rows.length, 2);
});

test("LOG: грешка при запис не променя API отговора и не изтича в конзолата", () => {
  const { state, failure, log } = loggerWithMocks();
  state.beforeAppend = () => { throw new Error(sampleSecret); };
  assert.equal(JSON.stringify(failure("create", "SHEET_WRITE_FAILED")), JSON.stringify({
    ok: false, error: genericError,
  }));
  assert.equal(state.rows.length, 1);
  assert.equal(state.releases, 1);
  assert.doesNotMatch(state.consoleMessages.join(" "), /TEST-SECRET|test@example/);
  state.beforeAppend = () => {};
  assert.equal(log("create", "SHEET_WRITE_FAILED"), true);
});

test("LOG: общият API обработчик записва веднъж и връща безопасна грешка", () => {
  const { state, failure } = loggerWithMocks();
  const response = failure("xmlFeed", "EXTERNAL_SERVICE_FAILED");
  assert.equal(response.ok, false);
  assert.equal(response.error, genericError);
  assert.equal(state.rows.length, 2);
  assert.equal(state.rows[1][2], "Грешка при външна услуга.");
});

async function loadApi(t, fetcher, config = { USE_MOCK: false, API_URL: "https://example.invalid/exec" }) {
  const oldWindow = globalThis.window;
  const oldFetch = globalThis.fetch;
  globalThis.window = { APP_CONFIG: config };
  globalThis.fetch = fetcher;
  t.after(() => {
    globalThis.window = oldWindow;
    globalThis.fetch = oldFetch;
  });
  return import(apiUrl.href + "?test=" + ++apiTestNumber);
}

test("API: успешни listProperties и getProperty запазват формата", async t => {
  const property = mockData.properties[0];
  const api = await loadApi(t, async url => {
    const query = new URL(url).searchParams;
    if (query.get("action") === "listProperties") {
      assert.equal(query.get("dealType"), "sale");
      return Response.json({ ok: true, data: [property] });
    }
    assert.equal(query.get("id"), property.id);
    return Response.json({ ok: true, data: property });
  });
  assert.deepEqual(await api.listProperties({ dealType: "sale" }), [property]);
  assert.deepEqual(await api.getProperty(property.id), property);
});

test("API: createInquiry и createValuation запазват POST контракта", async t => {
  const actions = [];
  const api = await loadApi(t, async (url, options) => {
    assert.equal(options.method, "POST");
    assert.equal(options.headers["Content-Type"], "text/plain;charset=utf-8");
    const request = JSON.parse(options.body);
    actions.push(request.action);
    assert.equal(request.name, "Test");
    return Response.json({ ok: true, data: { id: "TEST" } });
  });
  assert.deepEqual(await api.createInquiry({ name: "Test" }), { id: "TEST" });
  assert.deepEqual(await api.createValuation({ name: "Test" }), { id: "TEST" });
  assert.deepEqual(actions, ["createInquiry", "createValuation"]);
});

test("API: mock режим и липсващ имот", async t => {
  const api = await loadApi(t, async () => Response.json(mockData), { USE_MOCK: true });
  assert.deepEqual(await api.listProperties(), mockData.properties);
  assert.deepEqual(await api.getProperty(mockData.properties[0].id), mockData.properties[0]);
  await assert.rejects(api.getProperty("MISSING"), { message: "Имотът не е намерен" });
  assert.deepEqual(await api.createInquiry({}), { id: "K-MOCK" });
  assert.deepEqual(await api.createValuation({}), { id: "S-MOCK" });
});

test("API: мрежова грешка без изтичане на технически подробности", async t => {
  let attempts = 0;
  const api = await loadApi(t, async () => {
    attempts++;
    throw new Error(sampleSecret);
  });
  await assert.rejects(api.createInquiry({ name: "Test" }), {
    message: "Няма връзка със сървъра. Проверете интернет връзката си.",
  });
  assert.equal(attempts, 1);
});

test("API: неочакван JSON и липсващо data", async t => {
  const invalid = [null, [], { ok: "true" }, { ok: true }];
  const api = await loadApi(t, async () => Response.json(invalid.shift()));
  for (let i = 0; i < 4; i++) await assert.rejects(api.listProperties(), { message: invalidResponse });
});

test("API: HTML вместо JSON", async t => {
  const api = await loadApi(t, async () => new Response("<html>error</html>"));
  await assert.rejects(api.listProperties(), { message: invalidResponse });
});

test("API: неочаквани данни в успешен отговор за каталог, имот и форма", async t => {
  const data = [null, [{}], {}, { id: 5 }];
  const api = await loadApi(t, async () => Response.json({ ok: true, data: data.shift() }));
  await assert.rejects(api.listProperties(), { message: invalidResponse });
  await assert.rejects(api.listProperties(), { message: invalidResponse });
  await assert.rejects(api.getProperty("TEST"), { message: invalidResponse });
  await assert.rejects(api.createInquiry({}), { message: invalidResponse });
});

test("API: mock данни без идентификатор на имот", async t => {
  const api = await loadApi(t, async () => Response.json({ properties: [{}] }), { USE_MOCK: true });
  await assert.rejects(api.listProperties(), {
    message: "Неуспешно зареждане на примерните данни. Опитайте по-късно.",
  });
});

test("API: HTTP 401/403 и сървърни HTTP грешки", async t => {
  const statuses = [401, 403, 429, 500];
  const api = await loadApi(t, async () => new Response(sampleSecret, { status: statuses.shift() }));
  for (let i = 0; i < 2; i++) {
    await assert.rejects(api.listProperties(), { message: "Нямате достъп. Влезте отново." });
  }
  for (let i = 0; i < 2; i++) await assert.rejects(api.listProperties(), { message: genericError });
});

test("API: договорено съобщение и безопасен fallback за произволни съобщения", async t => {
  const errors = ["Имотът не е намерен", "Невалидни данни", sampleSecret, "", { raw: sampleSecret }];
  const api = await loadApi(t, async () => Response.json({ ok: false, error: errors.shift() }));
  await assert.rejects(api.getProperty("MISSING"), { message: "Имотът не е намерен" });
  await assert.rejects(api.createValuation({}), { message: "Невалидни данни" });
  for (let i = 0; i < 3; i++) await assert.rejects(api.listProperties(), { message: genericError });
});

test("API: timeout при четене на тялото", async t => {
  const api = await loadApi(t, async (_url, { signal }) => ({
    ok: true,
    json: () => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("abort", "AbortError")));
    }),
  }));
  t.mock.method(globalThis, "setTimeout", (callback, delay) => {
    assert.equal(delay, 15000);
    // Позволяваме на fetch да върне отговор и чак тогава прекъсваме четенето.
    setImmediate(callback);
    return 0;
  });
  await assert.rejects(api.listProperties(), { message: "Сървърът не отговаря. Опитайте отново." });
});

test("API: невалиден URL в конфигурацията", async t => {
  const api = await loadApi(t, async () => assert.fail("Не трябва да има заявка"), {
    USE_MOCK: false, API_URL: "invalid",
  });
  await assert.rejects(api.listProperties(), {
    message: "Невалиден адрес на сървъра. Свържете се с администратора.",
  });
});

test("API: timeout преди получаване на отговор", async t => {
  const api = await loadApi(t, async (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("abort", "AbortError")));
  }));
  t.mock.method(globalThis, "setTimeout", (callback, delay) => {
    assert.equal(delay, 15000);
    setImmediate(callback);
    return 0;
  });
  await assert.rejects(api.listProperties(), { message: "Сървърът не отговаря. Опитайте отново." });
});

test("API: липсващ URL в конфигурацията", async t => {
  const api = await loadApi(t, async () => assert.fail("Не трябва да има заявка"), { USE_MOCK: false });
  await assert.rejects(api.listProperties(), {
    message: "Липсва адрес на сървъра. Свържете се с администратора.",
  });
});

test("API: невалидни за сериализация данни в POST", async t => {
  const api = await loadApi(t, async () => assert.fail("Не трябва да има заявка"));
  const data = {};
  data.self = data;
  await assert.rejects(api.createInquiry(data), { message: "Невалидни данни" });
});
