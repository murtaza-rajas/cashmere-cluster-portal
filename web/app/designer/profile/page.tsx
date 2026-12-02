"use client";

import { useState } from "react";
import { useDesigner, useSetDesigner } from "@/contexts/designer-context";
import { updateDesignerProfile } from "@/lib/designer-api";

// The designer's own profile. The studio name (or the name) is shown on
// published designs in the Design Lab.
export default function DesignerProfilePage() {
  const designer = useDesigner();
  const setDesigner = useSetDesigner();
  const [form, setForm] = useState({
    name: designer.name,
    studioName: designer.studioName ?? "",
    bio: designer.bio ?? "",
    country: designer.country ?? "",
    website: designer.website ?? "",
    instagram: designer.instagram ?? "",
    designFocus: designer.designFocus ?? "",
  });
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    setError(null);
    try {
      setDesigner(await updateDesignerProfile(form));
      setStatus("saved");
    } catch (err) {
      setError((err as Error).message);
      setStatus("idle");
    }
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setStatus("idle");
  };
  const field = "mt-1 w-full rounded-lg border border-cashmere-border bg-white px-3 py-2 text-sm text-cashmere-text";

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">Profile</h1>
        <p className="mt-1 text-cashmere-text-muted">
          Signed in as {designer.email}. Your studio name (or your name) is shown with your designs in the Design Lab.
          {designer.status !== "ACTIVE" && " Your profile is part of your application, so keep it up to date while we review it."}
        </p>
      </div>
      <form onSubmit={save} className="grid grid-cols-1 gap-4 rounded-2xl border border-cashmere-border bg-white p-6 sm:grid-cols-2">
        <label htmlFor="profile-name" className="text-sm text-cashmere-text">
          Name
          <input id="profile-name" required maxLength={120} value={form.name} onChange={set("name")} className={field} />
        </label>
        <label htmlFor="profile-studio" className="text-sm text-cashmere-text">
          Studio or brand name
          <input id="profile-studio" maxLength={120} value={form.studioName} onChange={set("studioName")} className={field} />
        </label>
        <label htmlFor="profile-focus" className="text-sm text-cashmere-text sm:col-span-2">
          What you design
          <input
            id="profile-focus"
            maxLength={300}
            value={form.designFocus}
            onChange={set("designFocus")}
            placeholder="e.g. knitwear, outerwear, accessories"
            className={field}
          />
        </label>
        <label htmlFor="profile-bio" className="text-sm text-cashmere-text sm:col-span-2">
          About you
          <textarea id="profile-bio" rows={5} maxLength={3000} value={form.bio} onChange={set("bio")} className={field} />
        </label>
        <label htmlFor="profile-country" className="text-sm text-cashmere-text">
          Country
          <input id="profile-country" maxLength={80} value={form.country} onChange={set("country")} className={field} />
        </label>
        <label htmlFor="profile-instagram" className="text-sm text-cashmere-text">
          Instagram
          <input id="profile-instagram" maxLength={120} value={form.instagram} onChange={set("instagram")} placeholder="@yourstudio" className={field} />
        </label>
        <label htmlFor="profile-website" className="text-sm text-cashmere-text sm:col-span-2">
          Website or portfolio
          <input id="profile-website" maxLength={300} value={form.website} onChange={set("website")} placeholder="https://" className={field} />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</p>}
        <div className="flex items-center gap-3 sm:col-span-2">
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
