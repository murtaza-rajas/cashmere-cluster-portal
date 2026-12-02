"use client";

import { useState } from "react";
import Link from "next/link";
import { applyAsDesigner } from "@/lib/designer-api";

type Key = "name" | "email" | "studioName" | "country" | "website" | "instagram" | "designFocus" | "bio";

interface Field {
  key: Key;
  label: string;
  max: number;
  required?: boolean;
  type?: string;
  placeholder?: string;
  wide?: boolean;
  rows?: number;
}

const FIELDS: Field[] = [
  { key: "name", label: "Your name", max: 120, required: true },
  { key: "email", label: "Email (used to sign in)", max: 254, required: true, type: "email" },
  { key: "studioName", label: "Studio or brand name", max: 120 },
  { key: "country", label: "Country", max: 80 },
  { key: "website", label: "Website or portfolio", max: 300, placeholder: "https://" },
  { key: "instagram", label: "Instagram", max: 120, placeholder: "@yourstudio" },
  { key: "designFocus", label: "What you design", max: 300, wide: true, placeholder: "e.g. knitwear, outerwear, accessories" },
  { key: "bio", label: "About you and your work", max: 3000, wide: true, rows: 5 },
];

const empty = Object.fromEntries(FIELDS.map(({ key }) => [key, ""])) as Record<Key, string>;

// Level 1 – the public designer application. The "Apply" button on
// CashmereCluster.com (WordPress) links here. After applying, the designer
// signs in at /designer with their email to follow and update it.
export default function DesignerApplyPage() {
  const [form, setForm] = useState(empty);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneEmail, setDoneEmail] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as Record<Key, string>;
      const res = await applyAsDesigner({ ...trimmed, acceptPrivacy: accepted });
      setDoneEmail(res.email);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const input = "mt-1 w-full rounded-lg border border-cashmere-border bg-white px-3 py-2 text-sm text-cashmere-text";

  return (
    <div className="min-h-screen bg-cashmere-bg">
      <header className="bg-cashmere-navy text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <p className="leading-tight">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
              Digital Cashmere Cluster
            </span>
            <span className="font-serif text-xl">Designer Hub</span>
          </p>
          <Link href="/designer" className="rounded-full border border-white/30 px-4 py-1.5 text-sm hover:bg-white/10">
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:px-8">
        {doneEmail ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-cashmere-border bg-white p-6">
            <h1 className="font-serif text-3xl text-cashmere-text">Application received</h1>
            <p className="text-cashmere-text-muted">
              Thank you. The DCC team will review your application. You can follow its status and update it at any
              time by signing in with <b className="text-cashmere-text">{doneEmail}</b>. We&apos;ll email you a one-time
              code; no password needed.
            </p>
            <Link
              href="/designer"
              className="w-fit rounded-full bg-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-white hover:bg-cashmere-accent"
            >
              Sign in to follow your application
            </Link>
          </div>
        ) : (
          <>
            <div>
              <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">Apply to join the DCC Designer Hub</h1>
              <p className="mt-1 text-cashmere-text-muted">
                Tell us about you and your work. After you apply, you can sign in to follow your application through
                review, meeting, assessment and agreement, and update it if needed.
              </p>
            </div>
            <form onSubmit={submit} className="flex flex-col gap-6">
              <section className="grid grid-cols-1 gap-4 rounded-2xl border border-cashmere-border bg-white p-6 sm:grid-cols-2">
                {FIELDS.map(({ key, label, max, required, type, placeholder, wide, rows }) => {
                  const props = {
                    id: `apply-${key}`,
                    maxLength: max,
                    required,
                    placeholder,
                    value: form[key],
                    className: input,
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                      setForm((f) => ({ ...f, [key]: e.target.value })),
                  };
                  return (
                    <label key={key} htmlFor={props.id} className={`text-sm text-cashmere-text ${wide ? "sm:col-span-2" : ""}`}>
                      {label}
                      {required && <span className="text-cashmere-text-muted"> (required)</span>}
                      {rows ? <textarea rows={rows} {...props} /> : <input type={type ?? "text"} {...props} />}
                    </label>
                  );
                })}
              </section>
              <label htmlFor="apply-privacy" className="flex items-start gap-2 text-sm text-cashmere-text">
                <input
                  id="apply-privacy"
                  type="checkbox"
                  required
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I agree that DCC may store and process this information to assess the application, as described in the{" "}
                  <Link href="/privacy-policy" target="_blank" className="text-cashmere-accent-dark underline underline-offset-2">
                    privacy policy
                  </Link>
                  .
                </span>
              </label>
              {error && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-fit rounded-full bg-cashmere-accent-dark px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent disabled:opacity-60"
              >
                {busy ? "Sending…" : "Send application"}
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
