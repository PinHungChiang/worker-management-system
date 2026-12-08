/** Team WMS | 2026-12-03. React interface for a small-company worker directory.
 * Users enter credentials and HR staff submit validated employee details.
 * Hooks maintain session, search, pagination and form state; asynchronous fetch calls use the API.
 * Results include a role-filtered directory, worker profile and accessible status messages. */
import React, { useEffect, useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import "./index.css";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = url && key ? createClient(url, key) : null;
const empty = {
  full_name: "",
  job_title: "",
  work_email: "",
  team: "",
  phone: "",
  hourly_pay: "",
};
async function api(session, path, options = {}) {
  const r = await fetch("/api" + path, {
    ...options,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Request failed.");
  return data;
}
function Auth({ notice, setNotice }) {
  const [signup, setSignup] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const result = signup
        ? await supabase.auth.signUp({
            email,
            password,
          })
        : await supabase.auth.signInWithPassword({
            email,
            password,
          });
      if (result.error) throw result.error;
      if (signup && !result.data.session)
        setNotice(
          "Check your email to confirm your account. Your administrator must assign access.",
        );
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel mx-auto mt-14 max-w-md space-y-4" onSubmit={submit}>
      <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
        Staff access
      </p>
      <h2 className="text-2xl font-bold">
        {signup ? "Create your account" : "Welcome back"}
      </h2>
      <label className="block text-sm font-medium">
        Work email
        <input
          className="field mt-1"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          className="field mt-1"
          type="password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <button className="primary w-full" disabled={busy}>
        {busy ? "Please wait…" : signup ? "Sign up" : "Sign in"}
      </button>
      <button
        className="text-sm font-semibold text-teal-700"
        type="button"
        onClick={() => setSignup(!signup)}
      >
        {signup ? "Already registered? Sign in" : "Need an account? Sign up"}
      </button>
      {notice && (
        <p role="status" className="text-sm text-slate-700">
          {notice}
        </p>
      )}
    </form>
  );
}
function WorkerForm({ worker, onSave, onCancel, busy }) {
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    ...empty,
    ...worker,
  });
  const fields = [
    ["full_name", "Full name", "text"],
    ["job_title", "Job title", "text"],
    ["work_email", "Work email", "email"],
    ["team", "Department / team", "text"],
    ["phone", "Contact phone", "tel"],
    ["hourly_pay", "Hourly pay (CAD)", "number"],
  ];
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          await onSave(form);
        } catch (err) {
          setError(err.message);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(([k, label, type]) => (
          <label key={k} className="text-sm font-medium">
            {label}
            <input
              className="field mt-1"
              type={type}
              value={form[k] ?? ""}
              disabled={busy}
              required={k !== "phone"}
              min={type === "number" ? 0 : undefined}
              max={type === "number" ? 10000 : undefined}
              step={type === "number" ? "0.01" : undefined}
              onChange={(e) =>
                setForm({
                  ...form,
                  [k]: e.target.value,
                })
              }
            />
          </label>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button className="primary" disabled={busy}>
          Save worker
        </button>
        <button className="secondary" type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
// Pin Hung Chiang | 2026-12-06: page summary, mobile cards and retry.
function Directory({ session, user, setNotice }) {
  const [q, setQ] = useState(""),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [inactive, setInactive] = useState(false),
    [result, setResult] = useState({
      workers: [],
      hasMore: false,
    }),
    [selected, setSelected] = useState(null),
    [editing, setEditing] = useState(false),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  // Bring the profile into view even below a full page of mobile cards.
  const panel = React.useRef(null);
  useEffect(() => {
    panel.current?.focus();
  }, [selected, editing]);
  const hr = user.role === "hr";
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    api(
      session,
      `/workers?${new URLSearchParams({
        q: search,
        page: String(page),
        inactive: String(inactive),
      })}`,
    )
      .then((r) => {
        if (!cancelled) setResult(r);
      })
      .catch((e) => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, search, page, inactive, revision, setNotice]);
  async function open(id) {
    setBusy(true);
    setNotice("");
    try {
      setSelected(await api(session, `/workers/${id}`));
      setEditing(false);
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(form) {
    setBusy(true);
    setNotice("");
    try {
      await api(
        session,
        selected?.id ? `/workers/${selected.id}` : "/workers",
        {
          method: selected?.id ? "PUT" : "POST",
          body: JSON.stringify(form),
        },
      );
      setNotice("Worker saved.");
      setSelected(null);
      setEditing(false);
      setRevision((r) => r + 1);
    } finally {
      setBusy(false);
    }
  }
  async function deactivate() {
    if (
      !window.confirm(
        "Mark this worker inactive? Their profile will be retained.",
      )
    )
      return;
    setBusy(true);
    try {
      await api(session, `/workers/${selected.id}`, {
        method: "DELETE",
      });
      setSelected(null);
      setRevision((r) => r + 1);
      setNotice("Worker marked inactive.");
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 py-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
            {hr ? "Human resources" : "Manager • " + user.team}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            Worker directory
          </h1>
          <p className="mt-1 text-slate-600">
            {hr
              ? "Maintain accurate employee profiles and pay information."
              : "View active workers assigned to your team."}
          </p>
        </div>
        {hr && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              setSelected(null);
              setEditing(true);
            }}
          >
            + Add worker
          </button>
        )}
      </div>
      <section className="panel space-y-4">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(q);
            setPage(1);
          }}
        >
          <input
            className="field flex-1 min-w-40"
            aria-label="Search by worker name"
            placeholder="Search by name"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button className="secondary">Search</button>
          {hr && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={inactive}
                onChange={(e) => {
                  setInactive(e.target.checked);
                  setPage(1);
                }}
              />
              Include inactive
            </label>
          )}
        </form>
        {!loading && !failed && (
          <DirectoryOverview
            workers={result.workers}
            hr={hr}
            busy={busy}
            open={open}
          />
        )}
        {failed ? (
          <div role="alert">
            Could not load workers.{" "}
            <button
              className="secondary"
              onClick={() => setRevision((v) => v + 1)}
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <p role="status">Loading workers…</p>
        ) : result.workers.length === 0 ? (
          <p className="py-8 text-center text-slate-500">
            No matching workers.
          </p>
        ) : (
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  {[
                    "Name",
                    "Job title",
                    "Work email",
                    ...(hr ? ["Team", "Status"] : []),
                    "Profile",
                  ].map((x) => (
                    <th key={x} className="p-3">
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.workers.map((w) => (
                  <tr key={w.id} className="border-b border-slate-100">
                    <td className="p-3 font-semibold">{w.full_name}</td>
                    <td className="p-3">{w.job_title}</td>
                    <td className="p-3">{w.work_email}</td>
                    {hr && (
                      <>
                        <td className="p-3">{w.team}</td>
                        <td className="p-3">
                          {w.active ? "Active" : "Inactive"}
                        </td>
                      </>
                    )}
                    <td className="p-3">
                      <button
                        className="font-semibold text-teal-700"
                        disabled={busy}
                        onClick={() => open(w.id)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            className="secondary"
            disabled={page === 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>
          <span className="text-sm text-slate-600">Page {page}</span>
          <button
            className="secondary"
            disabled={failed || !result.hasMore || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      </section>
      {(selected || editing) && (
        <section
          ref={panel}
          tabIndex={-1}
          aria-label="Worker profile"
          className="panel mt-5 space-y-4 [overflow-wrap:anywhere]"
        >
          <h2 className="text-xl font-bold">
            {editing
              ? selected
                ? "Edit worker"
                : "New worker"
              : selected.full_name}
          </h2>
          {editing ? (
            <WorkerForm
              key={selected?.id ?? "new"}
              worker={selected}
              onSave={save}
              onCancel={() => {
                setEditing(false);
                if (!selected) setSelected(null);
              }}
              busy={busy}
            />
          ) : (
            <>
              <dl className="grid gap-3 sm:grid-cols-2">
                {Object.entries(selected)
                  .filter(([k]) =>
                    hr
                      ? k !== "id"
                      : ["full_name", "job_title", "work_email"].includes(k),
                  )
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs uppercase text-slate-500">
                        {k.replaceAll("_", " ")}
                      </dt>
                      <dd className="font-medium">
                        {k === "hourly_pay"
                          ? `$${Number(v).toFixed(2)}`
                          : typeof v === "boolean"
                            ? v
                              ? "Yes"
                              : "No"
                            : String(v ?? "—")}
                      </dd>
                    </div>
                  ))}
              </dl>
              <div className="flex flex-wrap gap-2">
                {hr && (
                  <>
                    <button
                      className="primary"
                      onClick={() => setEditing(true)}
                    >
                      Edit
                    </button>
                    {selected.active && (
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={deactivate}
                      >
                        Mark inactive
                      </button>
                    )}
                  </>
                )}
                <button className="secondary" onClick={() => setSelected(null)}>
                  Close
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
function App() {
  const [session, setSession] = useState(null),
    [user, setUser] = useState(null),
    [notice, setNotice] = useState(""),
    [ready, setReady] = useState(false);
  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let ignore = false;
    setUser(null);
    if (session)
      api(session, "/me")
        .then((u) => {
          if (!ignore) setUser(u);
        })
        .catch((e) => {
          if (!ignore) setNotice(e.message);
        });
    return () => {
      ignore = true;
    };
  }, [session]);
  const signout = useCallback(async () => {
    await supabase.auth.signOut();
    setNotice("");
  }, []);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4">
          <div>
            <span className="text-lg font-black text-teal-700">WMS</span>
            <span className="ml-2 hidden text-sm text-slate-600 sm:inline">
              Worker Management System
            </span>
          </div>
          {session && (
            <button className="secondary" onClick={signout}>
              Sign out
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-12">
        {!supabase ? (
          <p className="panel mt-8">
            Configure the Supabase environment variables before running the
            application.
          </p>
        ) : !ready ? (
          <p className="mt-6">Loading session…</p>
        ) : !session ? (
          <Auth notice={notice} setNotice={setNotice} />
        ) : user?.role === "pending" ? (
          <p className="panel mt-8">
            Account created. Access is pending HR administrator approval.
          </p>
        ) : user ? (
          <Directory
            key={JSON.stringify([session.user.id, user.role, user.team])}
            session={session}
            user={user}
            setNotice={setNotice}
          />
        ) : (
          <p className="mt-6">Checking access…</p>
        )}
        {session && notice && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-slate-200 bg-white p-3 text-sm"
          >
            {notice}
          </p>
        )}
      </main>
      <footer className="border-t border-slate-200 py-5 text-center text-sm text-slate-500">
        Worker Management System · Team WMS
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
import DirectoryOverview from "./DirectoryOverview.jsx";
