# Worker Management System – Phase 2

Team WMS: Pin Hung Chiang, Ahamid Adam, Habin Park. This is a new implementation draft derived from the Phase 1 Worker Management System outline; it is separate from the IMR movie catalogue. Actual Phase 2 contributions must be confirmed by members against their commits before submission.

## Scope and stack
React hooks and TailwindCSS frontend; Node.js asynchronous REST server; Supabase Auth and hosted PostgreSQL. HR can create, search, view, update and deactivate workers (including pay and contact details). Managers see active staff from their own team and only the directory fields in API responses. New signups remain pending until a database owner assigns membership. List pages display 20 workers; the server requests one extra to identify the next page. DELETE is soft deactivation, consistent with Phase 1.

## Setup
1. Use a dedicated Supabase project for WMS (not IMR). Run `database/schema.sql` once in its SQL editor. Configure allowed auth redirect URLs and email confirmation. Do not use actual employee personal data for the class demo.
2. Copy `.env.example` to `.env`; enter the dedicated project URL and publishable key in both pairs. Never put secret/service role keys in frontend variables or Git.
3. Install Node.js 22 and run `npm ci`, then `npm test`, `npm run build`, and `npm start`. Open http://localhost:3001. For development, run `npm run server` and `npm run dev` in separate terminals.
4. Register HR and manager accounts and confirm emails. The Supabase project owner assigns actual user IDs to `wms_memberships` via the example SQL comments. Do not use user-editable metadata for roles. Set manager team to Sales and create test employees in at least two teams.
5. Verify HR can create/edit/deactivate; manager can only see active workers in their team, and cannot read private pay/contact via REST or direct PostgREST; pending/anonymous accounts must be denied. Confirm password login, signup, signout and pagination. Run 10–20 concurrent authenticated requests against the live database (the local tests use a fake adapter, not Supabase).

## REST routes
|Method|Route|Access|
|---|---|---|
|GET|/api/health|Public|
|GET|/api/me|Signed-in account|
|GET|/api/workers?q=&page=1|HR/manager, scoped|
|GET|/api/workers/:id|HR/manager, scoped|
|POST|/api/workers|HR|
|PUT|/api/workers/:id|HR|
|PATCH|/api/workers/:id|HR, deactivation only|
|DELETE|/api/workers/:id|HR, soft deactivation|

## Verification status
The production build passed with test configuration. All 18 local tests passed, including 20 concurrent HTTP requests with an in-memory adapter and PostgreSQL policy checks with simulated identities. Chromium passed six UI checks at 390 and 1280 pixels using mocked Auth and API responses. Hosted Supabase and live concurrent access remain unverified. For the optional browser checks install Python Playwright and Chromium. In a separate test copy set both URLs to http://localhost:3001 and both keys to test, build and start, then run python tests/browser.py. Rebuild with real settings for live use.

Supabase references: https://supabase.com/docs/guides/database/postgres/row-level-security and https://supabase.com/docs/reference/javascript/auth-getuser
