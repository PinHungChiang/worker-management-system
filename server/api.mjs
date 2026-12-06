/** Team WMS | 2026-12-03. REST application routing and authorization.
 * Input: HTTP methods, bearer tokens, worker IDs and JSON. Each request verifies identity and role.
 * Managers receive directory data only; HR can maintain worker profiles.
 * Responses are asynchronous JSON with explicit success and error statuses. */
import { fail, validateWorker, uuid } from "./validation.mjs";
export function createApi(adapter) {
  return async function handle(req, res) {
    const send = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(JSON.stringify(data));
    };
    try {
      const url = new URL(req.url, "http://localhost"),
        method = req.method;
      if (url.pathname === "/api/health" && method === "GET")
        return send(200, { status: "ok" });
      const auth = req.headers.authorization?.match(/^Bearer (\S+)$/i);
      if (!auth) fail(401, "Authentication required.");
      const token = auth[1],
        user = await adapter.authenticate(token);
      if (url.pathname === "/api/me" && method === "GET")
        return send(200, user);
      if (!["hr", "manager"].includes(user.role))
        fail(403, "Access has not been assigned.");
      const match = url.pathname.match(/^\/api\/workers(?:\/([^/]+))?$/);
      if (!match) fail(404, "Not found.");
      const id = match[1];
      if (id && !uuid.test(id)) fail(400, "Invalid worker ID.");
      if (method === "GET" && !id) {
        const page = Number(url.searchParams.get("page") ?? 1),
          query = url.searchParams.get("q") ?? "";
        if (
          !Number.isInteger(page) ||
          page < 1 ||
          page > 500 ||
          query.length > 100
        )
          fail(400, "Invalid search.");
        return send(
          200,
          await adapter.list(token, user, {
            page,
            query,
            inactive: url.searchParams.get("inactive") === "true",
          }),
        );
      }
      if (method === "GET" && id)
        return send(200, await adapter.detail(token, user, id));
      if (!["POST", "PUT", "PATCH", "DELETE"].includes(method))
        fail(405, "Method not allowed.");
      if (user.role !== "hr") fail(403, "HR access required.");
      if (method === "DELETE" && id)
        return send(200, await adapter.deactivate(token, id));
      if (
        (method === "POST" && !id) ||
        (method === "PUT" && id) ||
        (method === "PATCH" && id)
      ) {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 16384) fail(413, "Request too large.");
        }
        let parsed;
        try {
          parsed = JSON.parse(body);
        } catch {
          fail(400, "Invalid JSON.");
        }
        if (method === "PATCH") {
          if (parsed?.active !== false || Object.keys(parsed).length !== 1)
            fail(400, "PATCH supports deactivation only.");
          return send(200, await adapter.deactivate(token, id));
        }
        return send(
          id ? 200 : 201,
          await adapter.save(token, id ?? null, validateWorker(parsed)),
        );
      }
      fail(405, "Method not allowed.");
    } catch (error) {
      send(error.status ?? 500, {
        error: error.status ? error.message : "Unexpected server error.",
      });
    }
  };
}
