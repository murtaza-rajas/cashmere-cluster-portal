"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createMyDesign } from "@/lib/designer-api";

// Step 1 of a new design: title, description and tags. Images are added on
// the next page.
export default function NewDesignPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const design = await createMyDesign({
        title: title.trim(),
        description: description.trim() || undefined,
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      });
      router.push(`/designer/designs/${design.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const field = "mt-1 w-full rounded-lg border border-cashmere-border bg-white px-3 py-2 text-sm text-cashmere-text";
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <Link href="/designer/designs" className="text-sm text-cashmere-accent-dark underline underline-offset-2">
          ← My designs
        </Link>
        <h1 className="mt-2 font-serif text-3xl tracking-tight text-cashmere-text">New design</h1>
        <p className="mt-1 text-cashmere-text-muted">You can add photos on the next step, and change everything until you submit it.</p>
      </div>
      <form onSubmit={create} className="flex flex-col gap-4 rounded-2xl border border-cashmere-border bg-white p-6">
        <label htmlFor="design-title" className="text-sm text-cashmere-text">
          Title
          <input id="design-title" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
        </label>
        <label htmlFor="design-description" className="text-sm text-cashmere-text">
          Description
          <textarea
            id="design-description"
            rows={5}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Yarn, construction, fit, the idea behind it…"
            className={field}
          />
        </label>
        <label htmlFor="design-tags" className="text-sm text-cashmere-text">
          Tags <span className="text-cashmere-text-muted">(separate with commas)</span>
          <input id="design-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Knitwear, Lightweight, Everyday" className={field} />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-fit rounded-full bg-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent disabled:opacity-60"
        >
          {busy ? "Creating…" : "Create and add photos"}
        </button>
      </form>
    </div>
  );
}
