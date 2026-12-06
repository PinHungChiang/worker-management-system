/** Team WMS | 2026-12-03. Adapter for Supabase Auth and PostgREST.
 * Input is a verified browser bearer token and query parameters. Every request uses that token.
 * The database enforces row access and separates HR-only information.
 * Output is a JSON result or a controlled error, never a service-role key. */
import { fail } from "./validation.mjs";
export function makeAdapter(url, key) {
  if (!url || !key)
    throw new Error("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.");
  async function request(path, token, { method = "GET", body } = {}) {
    const r = await fetch(`${url.replace(/\/$/, "")}${path}`, {
      method,
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    const data = await r.json().catch(() => null);
    if (!r.ok) {
      if (r.status === 401) fail(401, "Sign in again.");
      if (r.status === 403 || data?.code === "42501")
        fail(403, "Access denied.");
      if (data?.code === "23505") fail(409, "Work email already exists.");
      fail(r.status === 400 ? 400 : 502, "Database request failed.");
    }
    return data;
  }
  const rest = (table, params, token, opts) =>
    request(`/rest/v1/${table}?${new URLSearchParams(params)}`, token, opts);
  return {
    async authenticate(token) {
      const user = await request("/auth/v1/user", token);
      const roles = await rest(
        "wms_memberships",
        { select: "role,team", user_id: `eq.${user.id}` },
        token,
      );
      return {
        id: user.id,
        email: user.email,
        role: roles?.[0]?.role ?? "pending",
        team: roles?.[0]?.team ?? null,
      };
    },
    async list(token, user, { query, page, inactive }) {
      const params = {
        select:
          user.role === "hr"
            ? "id,full_name,job_title,work_email,team,active"
            : "id,full_name,job_title,work_email",
        order: "full_name.asc,id.asc",
        limit: "21",
        offset: String((page - 1) * 20),
      };
      if (user.role === "manager") {
        params.team = `eq.${user.team}`;
        params.active = "eq.true";
      } else if (!inactive) params.active = "eq.true";
      if (query) params.full_name = `ilike.*${query.replace(/[%_*]/g, "")}*`;
      const rows = await rest("wms_workers", params, token);
      return { workers: rows.slice(0, 20), hasMore: rows.length > 20 };
    },
    async detail(token, user, id) {
      const rows = await rest(
        "wms_workers",
        {
          id: `eq.${id}`,
          select:
            user.role === "hr"
              ? "id,full_name,job_title,work_email,team,active,wms_private(phone,hourly_pay)"
              : "id,full_name,job_title,work_email",
        },
        token,
      );
      if (!rows.length) fail(404, "Worker not found.");
      const { wms_private, ...worker } = rows[0];
      return user.role === "hr"
        ? {
            ...worker,
            ...(Array.isArray(wms_private) ? wms_private[0] : wms_private),
          }
        : worker;
    },
    async save(token, id, w) {
      const workerId = await request("/rest/v1/rpc/wms_save_worker", token, {
        method: "POST",
        body: {
          p_id: id,
          p_name: w.full_name,
          p_title: w.job_title,
          p_email: w.work_email,
          p_team: w.team,
          p_phone: w.phone,
          p_pay: w.hourly_pay,
        },
      });
      return { id: workerId };
    },
    async deactivate(token, id) {
      const rows = await rest("wms_workers", { id: `eq.${id}` }, token, {
        method: "PATCH",
        body: { active: false },
      });
      if (!rows.length) fail(404, "Worker not found.");
      return { id, active: false };
    },
  };
}
