"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Factory } from "lucide-react";
import { useStaff, staffHasAnyRole } from "@/contexts/staff-context";
import { fetchProducers, inviteProducer, updateProducer, type StaffProducer } from "@/lib/staff-api";
import { PRODUCER_STATUS_LABEL, type ProducerStatus } from "@/lib/producer-api";

// DCC Producer Portal admin (2026-11-30): add factories, see their profile,
// suspend or re-activate them. Not the Mongolia "Producers" page, which is
// CLC content about Mongolian producers. Content Manager, like Designers
// (Super Administrator always has access).
export default function FactoriesAdminPage() {
  const staff = useStaff();
  const router = useRouter();
  const allowed = staffHasAnyRole(staff, ["Content Manager"]);
  const [producers, setProducers] = useState<StaffProducer[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchProducers()
      .then(setProducers)
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!allowed) {
      router.replace("/staff");
      return;
    }
    load();
  }, [allowed, router, load]);

  if (!allowed) return null;

  return (
    <div className="flex w-full flex-col gap-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">Factories</h1>
        <p className="mt-1 max-w-3xl text-cashmere-text-muted">
          DCC Producer Portal. Factories apply at <b>members.cashmerehouse.com/producer/apply</b>, or you add them here.
          They sign in at <b>members.cashmerehouse.com/producer</b> with their email and a one-time code. Move an
          application through the steps with its status; <b>Approved</b> opens the Producer Workspace (Level 2).
        </p>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <AddForm onAdded={load} />

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-xl text-cashmere-text">All factories</h2>
        {producers === null && !error && <p className="text-cashmere-text-muted">Loading…</p>}
        {producers?.length === 0 && (
          <p className="rounded-2xl border border-cashmere-border bg-white px-6 py-8 text-center text-sm text-cashmere-text-muted">
            No factories yet. Add the first one above.
          </p>
        )}
        {producers && producers.length > 0 && (
          <>
            {producers.filter(isApplication).length > 0 && (
              <h3 className="text-sm font-semibold uppercase tracking-wide text-cashmere-text-muted">Applications</h3>
            )}
            {producers.filter(isApplication).map((p) => (
              <ProducerCard key={p.id} producer={p} onChanged={load} />
            ))}
            {producers.some(isApplication) && producers.some((p) => !isApplication(p)) && (
              <h3 className="mt-2 text-sm font-semibold uppercase tracking-wide text-cashmere-text-muted">Approved, declined and suspended</h3>
            )}
            {producers.filter((p) => !isApplication(p)).map((p) => (
              <ProducerCard key={p.id} producer={p} onChanged={load} />
            ))}
          </>
        )}
      </section>
    </div>
  );
}

function AddForm({ onAdded }: { onAdded: () => void }) {
  const empty = { companyName: "", email: "", contactName: "", country: "" };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const p = await inviteProducer({
        companyName: form.companyName.trim(),
        email: form.email.trim(),
        contactName: form.contactName.trim() || undefined,
        country: form.country.trim() || undefined,
      });
      setMessage({ ok: true, text: `${p.companyName} can now sign in at members.cashmerehouse.com/producer with ${p.email}.` });
      setForm(empty);
      onAdded();
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const field = "w-full rounded-lg border border-cashmere-border px-3 py-2 text-sm";
  const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-cashmere-border bg-white p-6">
      <h2 className="flex items-center gap-2 font-serif text-xl text-cashmere-text">
        <Factory size={18} /> Add a factory
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label htmlFor="factory-company" className="flex flex-col gap-1 text-sm text-cashmere-text">
          Company name
          <input id="factory-company" required maxLength={160} value={form.companyName} onChange={set("companyName")} className={field} />
        </label>
        <label htmlFor="factory-email" className="flex flex-col gap-1 text-sm text-cashmere-text">
          Email (used to sign in)
          <input id="factory-email" type="email" required value={form.email} onChange={set("email")} className={field} />
        </label>
        <label htmlFor="factory-contact" className="flex flex-col gap-1 text-sm text-cashmere-text">
          Contact person (optional)
          <input id="factory-contact" maxLength={120} value={form.contactName} onChange={set("contactName")} className={field} />
        </label>
        <label htmlFor="factory-country" className="flex flex-col gap-1 text-sm text-cashmere-text">
          Country (optional)
          <input id="factory-country" maxLength={80} value={form.country} onChange={set("country")} className={field} />
        </label>
      </div>
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`rounded-lg px-4 py-3 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>
          {message.text}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="w-fit rounded-full bg-cashmere-accent-dark px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent disabled:opacity-60"
      >
        {busy ? "Adding…" : "Add factory"}
      </button>
    </form>
  );
}

// Still in Level 1 (being reviewed).
const isApplication = (p: StaffProducer) => !["ACTIVE", "DECLINED", "SUSPENDED"].includes(p.status);

// In order: the Level 1 steps, approval, then the end states.
const STATUS_OPTIONS: ProducerStatus[] = ["APPLIED", "IN_REVIEW", "MEETING", "ASSESSMENT", "AGREEMENT", "ACTIVE", "DECLINED", "SUSPENDED"];

const PROFILE_ROWS: { key: keyof StaffProducer; label: string }[] = [
  { key: "products", label: "Makes" },
  { key: "materials", label: "Materials" },
  { key: "minimumOrder", label: "Minimum order" },
  { key: "leadTime", label: "Lead time" },
  { key: "monthlyCapacity", label: "Capacity per month" },
  { key: "certifications", label: "Certifications" },
  { key: "website", label: "Website" },
  { key: "about", label: "About" },
];

function ProducerCard({ producer, onChanged }: { producer: StaffProducer; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filled = PROFILE_ROWS.filter(({ key }) => producer[key]);

  async function changeStatus(status: ProducerStatus) {
    setBusy(true);
    setError(null);
    try {
      await updateProducer(producer.id, { status });
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const place = [producer.city, producer.country].filter(Boolean).join(", ");
  return (
    <div className="rounded-2xl border border-cashmere-border bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <p className="font-medium text-cashmere-text">{producer.companyName}</p>
          <p className="text-sm text-cashmere-text-muted">
            {[producer.contactName, producer.email, place].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 text-xs text-cashmere-text-muted">
            {isApplication(producer) && `Applied ${new Date(producer.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · `}
            Last sign-in:{" "}
            {producer.lastSignInAt
              ? new Date(producer.lastSignInAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
              : "Never"}
          </p>
        </div>
        <label htmlFor={`factory-status-${producer.id}`} className="flex items-center gap-2 text-sm text-cashmere-text-muted">
          Status
          <select
            id={`factory-status-${producer.id}`}
            value={producer.status}
            disabled={busy}
            onChange={(e) => changeStatus(e.target.value as ProducerStatus)}
            className={`rounded-lg border border-cashmere-border bg-white px-2 py-1.5 text-sm disabled:opacity-60 ${
              producer.status === "ACTIVE" ? "text-green-800" : ["DECLINED", "SUSPENDED"].includes(producer.status) ? "text-red-700" : "text-cashmere-text"
            }`}
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {PRODUCER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p role="alert" className="px-5 pb-3 text-sm text-red-700">{error}</p>}
      <div className="border-t border-cashmere-border px-5 py-3">
        {filled.length === 0 ? (
          <p className="text-sm text-cashmere-text-muted">The factory hasn&apos;t filled in its profile yet.</p>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="flex items-center gap-1.5 text-sm text-cashmere-accent-dark"
            >
              <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} />
              {open ? "Hide factory profile" : "Show factory profile"}
            </button>
            {open && (
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
                {filled.map(({ key, label }) => (
                  <div key={key} className="contents">
                    <dt className="text-cashmere-text-muted">{label}</dt>
                    <dd className="whitespace-pre-line text-cashmere-text">{producer[key]}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        )}
      </div>
    </div>
  );
}
