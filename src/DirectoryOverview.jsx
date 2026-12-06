/** Pin Hung Chiang | 2026-12-06
 * The directory supplies one page of authorized search results.
 * Counts describe that page only and exclude other pages.
 * HR sees the active and inactive breakdown.
 * On small screens, cards replace the wide table.
 * Each profile button requests details through the parent directory.
 */
import React from "react";

export default function DirectoryOverview({ workers, hr, busy, open }) {
  const active = workers.filter((worker) => worker.active).length;
  return (
    <>
      <div role="status" className="rounded-xl bg-teal-900 p-4 text-white">
        <strong>Workers on this page · {workers.length}</strong>
        {hr && (
          <p>
            {active} active · {workers.length - active} inactive
          </p>
        )}
      </div>
      <ul className="divide-y divide-slate-200 md:hidden">
        {workers.map((worker) => (
          <li key={worker.id} className="space-y-1 break-words py-4 text-sm">
            <h2 className="text-lg font-semibold">{worker.full_name}</h2>
            <p>{worker.job_title}</p>
            <p>{worker.work_email}</p>
            {hr && (
              <p>
                {worker.team} · {worker.active ? "Active" : "Inactive"}
              </p>
            )}
            <button
              className="secondary"
              disabled={busy}
              aria-label={"View " + worker.full_name}
              onClick={() => open(worker.id)}
            >
              View profile
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
