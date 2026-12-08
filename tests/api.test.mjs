/** Team WMS | 2026-12-03. HTTP integration tests using an in-memory adapter.
 * Sends requests with test identities, invalid data and concurrent reads.
 * Checks routing, role restrictions, validation and response status.
 * Does not claim to test hosted Supabase or the browser. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApi } from "../server/api.mjs";
const id = "00000000-0000-4000-8000-000000000001";
let saved;
let server, base;
const row = {
  full_name: "Test Worker",
  job_title: "Supervisor",
  work_email: "worker@example.test",
  team: "Sales",
  phone: "555-0100",
  hourly_pay: 25,
};
const adapter = {
  async authenticate(token) {
    return {
      role: ["hr", "manager"].includes(token) ? token : "pending",
      team: "Sales",
    };
  },
  async list(_, user) {
    return {
      workers: [
        user.role === "hr"
          ? row
          : {
              full_name: row.full_name,
              job_title: row.job_title,
              work_email: row.work_email,
            },
      ],
      hasMore: false,
    };
  },
  async detail(_, user) {
    return user.role === "hr"
      ? row
      : {
          full_name: row.full_name,
          job_title: row.job_title,
          work_email: row.work_email,
        };
  },
  async save(_, workerId, w) {
    saved = w;
    return { id: workerId ?? id };
  },
  async deactivate() {
    return { id, active: false };
  },
};
before(async () => {
  server = http.createServer(createApi(adapter));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((r) => server.close(r)));
async function req(path, token, method = "GET", body) {
  const r = await fetch(base + "/api" + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
}
test("health", async () => assert.equal((await req("/health")).status, 200));
test("anonymous denied", async () =>
  assert.equal((await req("/workers")).status, 401));
test("pending registration denied", async () =>
  assert.equal((await req("/workers", "pending")).status, 403));
test("manager list omits confidential pay and phone", async () => {
  const r = await req("/workers", "manager");
  assert.equal(r.status, 200);
  assert.equal("hourly_pay" in r.data.workers[0], false);
  assert.equal("phone" in r.data.workers[0], false);
});
test("manager detail omits confidential fields", async () =>
  assert.equal(
    "hourly_pay" in (await req("/workers/" + id, "manager")).data,
    false,
  ));
test("manager cannot create", async () =>
  assert.equal((await req("/workers", "manager", "POST", row)).status, 403));
test("manager cannot update", async () =>
  assert.equal(
    (await req("/workers/" + id, "manager", "PUT", row)).status,
    403,
  ));
test("manager cannot deactivate", async () =>
  assert.equal((await req("/workers/" + id, "manager", "DELETE")).status, 403));
test("HR creates worker", async () => {
  assert.equal((await req("/workers", "hr", "POST", row)).status, 201);
  assert.deepEqual(saved, row);
});
test("HR updates worker", async () =>
  assert.equal(
    (await req("/workers/" + id, "hr", "PUT", { ...row, job_title: "Lead" }))
      .status,
    200,
  ));
test("HR deactivates via DELETE without deleting profile", async () =>
  assert.equal(
    (await req("/workers/" + id, "hr", "DELETE")).data.active,
    false,
  ));
test("HR deactivates via PATCH", async () =>
  assert.equal(
    (await req("/workers/" + id, "hr", "PATCH", { active: false })).status,
    200,
  ));
test("rejects invalid email", async () =>
  assert.equal(
    (await req("/workers", "hr", "POST", { ...row, work_email: "invalid" }))
      .status,
    400,
  ));
test("rejects negative pay", async () =>
  assert.equal(
    (await req("/workers", "hr", "POST", { ...row, hourly_pay: -1 })).status,
    400,
  ));
test("invalid pay on create and edit leaves the last save untouched", async () => {
  assert.equal((await req("/workers", "hr", "POST", row)).status, 201);
  const previous = saved;
  const invalid = ["", null, true, -1, "10000.01", "19.999", "0.000000001", "0x20", "1e2"];
  const routes = [["POST", "/workers"], ["PUT", "/workers/" + id]];
  for (const pay of invalid) {
    for (const [method, path] of routes) {
      const result = await req(path, "hr", method, { ...row, hourly_pay: pay });
      assert.equal(result.status, 400, method + " pay " + String(pay));
      assert.strictEqual(saved, previous);
    }
  }
});
test("accepts zero, cents and the maximum hourly pay", async () => {
  for (const pay of [0, ".50", 19.99, " 25.50 ", "10000.00"]) {
    const result = await req("/workers", "hr", "POST", { ...row, hourly_pay: pay });
    assert.equal(result.status, 201);
    assert.equal(saved.hourly_pay, Number(pay));
  }
});
test("rejects missing name", async () =>
  assert.equal(
    (await req("/workers", "hr", "POST", { ...row, full_name: "" })).status,
    400,
  ));
test("rejects invalid pagination", async () =>
  assert.equal((await req("/workers?page=0", "hr")).status, 400));
test("20 simultaneous HTTP requests", async () => {
  const responses = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      req("/workers", i % 2 ? "hr" : "manager"),
    ),
  );
  assert.equal(responses.filter((r) => r.status === 200).length, 20);
});
