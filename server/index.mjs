/** Team WMS | 2026-12-03. HTTP entry point for the worker directory.
 * Accepts API calls and static frontend requests. Routes API calls to the authorized adapter.
 * Reads only files within the compiled dist directory. Uses asynchronous file and HTTP operations.
 * Returns JSON or the React application with safe content types. */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { createApi } from "./api.mjs";
import { makeAdapter } from "./supabase.mjs";
const api = createApi(
  makeAdapter(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY),
);
const root = resolve("dist");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};
http
  .createServer(async (req, res) => {
    if (req.url.startsWith("/api/")) return api(req, res);
    try {
      const path = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      const target = resolve(root, "." + (path === "/" ? "/index.html" : path));
      if (!target.startsWith(root + sep)) throw Error("Invalid path");
      const data = await readFile(target);
      res.writeHead(200, {
        "Content-Type": types[extname(target)] ?? "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  })
  .listen(Number(process.env.PORT ?? 3001), "0.0.0.0", () =>
    console.log("WMS server ready"),
  );
