// Team WMS, 6 December 2026. This isolated PostgreSQL test loads the actual schema.
// A session setting stands in for Supabase identity. Synthetic workers span two teams.
// Assertions check visibility and writes. No hosted records are modified.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(
  "create role anon; create role authenticated; create schema auth; grant usage on schema auth to authenticated; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$",
);
await db.exec(readFileSync("database/schema.sql", "utf8"));
const id = (i) => "00000000-0000-4000-8000-00000000000" + i;
for (const i of [1, 2, 3])
  await db.query("insert into auth.users values ($1)", [id(i)]);
await db.query(
  "insert into wms_memberships values ($1,'hr','HR'),($2,'manager','Sales')",
  [id(1), id(2)],
);
await db.exec("set role authenticated");
const login = (i) =>
  db.query("select set_config('test.uid',$1,false)", [id(i)]);
const add = (team, n) =>
  db.query(
    "select wms_save_worker(null,'Test','Analyst',$1,$2,'4035550123',20)",
    [n + "@example.org", team],
  );
const rows = async (table) => (await db.query("select * from " + table)).rows;
await login(1);
const firstId = (await add("Sales", 1)).rows[0].wms_save_worker;
await add("Other", 2);
await add("Sales", 3);
const edit = (email, pay) => db.query(
  "select wms_save_worker($1,'Test','Team Lead',$2,'Sales','4035550123',$3)",
  [firstId, email, pay],
);
await edit("1@EXAMPLE.ORG", 31.75);
await assert.rejects(add("Sales", 1), { code: "23505" });
await assert.rejects(edit("2@EXAMPLE.ORG", 40), { code: "23505" });
const stored = await db.query(
  `select work_email, job_title, hourly_pay::text as pay
   from wms_workers join wms_private on worker_id = id where id = $1`,
  [firstId],
);
assert.deepEqual(stored.rows, [
  { work_email: "1@example.org", job_title: "Team Lead", pay: "31.75" },
]);
await db.exec(
  "update wms_workers set active=false where work_email='3@example.org'",
);
assert.equal((await rows("wms_private")).length, 3);
await login(2);
assert.deepEqual(
  (await rows("wms_workers")).map((w) => w.work_email),
  ["1@example.org"],
);
assert.deepEqual(await rows("wms_private"), []);
await assert.rejects(add("Sales", 4), /HR access required/);
await login(3);
assert.deepEqual(await rows("wms_workers"), []);
await db.close();
console.log("Local PostgreSQL policies PASS");
