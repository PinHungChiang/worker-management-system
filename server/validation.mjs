/** Team WMS | 2026-12-03. Validate HR input before database requests.
 * Accepts untrusted JSON from the worker form. Trims strings and checks lengths and formats.
 * Normalizes work email and pay to a predictable representation.
 * Returns a validated record or throws a 400-compatible error. */
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export function validateWorker(input) {
  if (!input || typeof input !== "object") fail(400, "Invalid worker data.");
  const required = (key, max) => {
    const v = input[key];
    if (typeof v !== "string" || !v.trim() || v.trim().length > max)
      fail(400, `Invalid ${key}.`);
    return v.trim();
  };
  const full_name = required("full_name", 100),
    job_title = required("job_title", 100),
    team = required("team", 100),
    work_email = required("work_email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(work_email))
    fail(400, "Invalid work email.");
  const phone = input.phone ?? "";
  if (typeof phone !== "string" || phone.length > 40)
    fail(400, "Invalid phone.");
  if (
    !["string", "number"].includes(typeof input.hourly_pay) ||
    String(input.hourly_pay).trim() === ""
  )
    fail(400, "Hourly pay is required.");
  const hourly_pay = Number(input.hourly_pay);
  if (
    !Number.isFinite(hourly_pay) ||
    hourly_pay < 0 ||
    hourly_pay > 10000 ||
    Math.abs(hourly_pay * 100 - Math.round(hourly_pay * 100)) > 1e-6
  )
    fail(400, "Invalid hourly pay.");
  return {
    full_name,
    job_title,
    team,
    work_email,
    phone: phone.trim(),
    hourly_pay,
  };
}
export const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
