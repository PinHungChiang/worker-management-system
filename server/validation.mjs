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
  // Check the original decimal text so tiny fractions cannot round to whole cents.
  const payText = String(input.hourly_pay).trim();
  const hourly_pay = Number(payText);
  const decimalAmount = /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/;
  if (!decimalAmount.test(payText) || hourly_pay > 10000)
    fail(400, "Enter a decimal amount from 0 to 10000 with at most two decimal places.");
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
