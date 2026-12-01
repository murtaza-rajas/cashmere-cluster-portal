"use client";

import { useState } from "react";
import { useProducer } from "@/contexts/producer-context";
import { updateProducerProfile, type Producer } from "@/lib/producer-api";

type FieldKey = Exclude<keyof Producer, "id" | "email" | "status" | "createdAt">;

interface Field {
  key: FieldKey;
  label: string;
  placeholder?: string;
  max: number;
  wide?: boolean;
  rows?: number;
}

const COMPANY: Field[] = [
  { key: "companyName", label: "Company name", max: 160 },
  { key: "contactName", label: "Contact person", max: 120 },
  { key: "country", label: "Country", max: 80 },
  { key: "city", label: "City", max: 80 },
  { key: "website", label: "Website", placeholder: "https://", max: 300, wide: true },
  { key: "about", label: "About the company", max: 3000, wide: true, rows: 4 },
];

const PRODUCTION: Field[] = [
  { key: "products", label: "What you make", placeholder: "e.g. knitwear, scarves, blankets", max: 500, wide: true },
  { key: "materials", label: "Materials", placeholder: "e.g. cashmere, yak, merino", max: 500, wide: true },
  { key: "minimumOrder", label: "Minimum order", placeholder: "e.g. 50 pieces per style", max: 120 },
  { key: "leadTime", label: "Lead time", placeholder: "e.g. 6–8 weeks", max: 120 },
  { key: "monthlyCapacity", label: "Capacity per month", placeholder: "e.g. 2,000 pieces", max: 120 },
  { key: "certifications", label: "Certifications", placeholder: "e.g. GOTS, SFA", max: 300 },
];

const toForm = (p: Producer) =>
  Object.fromEntries([...COMPANY, ...PRODUCTION].map(({ key }) => [key, p[key] ?? ""])) as Record<FieldKey, string>;

// The company profile — the application at Level 1 (applicants keep it up
// to date during review), and what DCC and designers need to know to place a
// sample or production order once approved.
export default function ProducerProfilePage() {
  const { producer, setProducer } = useProducer();
  const [form, setForm] = useState(() => toForm(producer));
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    setError(null);
    try {
      const updated = await updateProducerProfile(form);
      setProducer(updated);
      setForm(toForm(updated));
      setStatus("saved");
    } catch (err) {
      setError((err as Error).message);
      setStatus("idle");
    }
  }

  const input = "mt-1 w-full rounded-lg border border-cashmere-border bg-white px-3 py-2 text-sm text-cashmere-text";

  const renderFields = (fields: Field[]) =>
    fields.map(({ key, label, placeholder, max, wide, rows }) => {
      const props = {
        id: `producer-${key}`,
        maxLength: max,
        placeholder,
        value: form[key],
        required: key === "companyName",
        className: input,
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
          setForm((f) => ({ ...f, [key]: e.target.value }));
          setStatus("idle");
        },
      };
      return (
        <label key={key} htmlFor={props.id} className={`text-sm text-cashmere-text ${wide ? "sm:col-span-2" : ""}`}>
          {label}
          {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
        </label>
      );
    });

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">Company profile</h1>
        <p className="mt-1 text-cashmere-text-muted">
          This tells the DCC team and designers what you make and how you work.
          {producer.status !== "ACTIVE" && " It is part of your application, so keep it up to date while we review it."}
        </p>
      </div>
      <form onSubmit={save} className="flex flex-col gap-6">
        <section className="grid grid-cols-1 gap-4 rounded-2xl border border-cashmere-border bg-white p-6 sm:grid-cols-2">
          <h2 className="font-serif text-xl text-cashmere-text sm:col-span-2">Company</h2>
          {renderFields(COMPANY)}
        </section>
        <section className="grid grid-cols-1 gap-4 rounded-2xl border border-cashmere-border bg-white p-6 sm:grid-cols-2">
          <h2 className="font-serif text-xl text-cashmere-text sm:col-span-2">Production</h2>
          {renderFields(PRODUCTION)}
        </section>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={status === "saving"}
            className="rounded-full bg-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent disabled:opacity-60"
          >
            {status === "saving" ? "Saving…" : "Save profile"}
          </button>
          {status === "saved" && <p role="status" className="text-sm text-green-800">Saved</p>}
        </div>
      </form>
    </div>
  );
}
