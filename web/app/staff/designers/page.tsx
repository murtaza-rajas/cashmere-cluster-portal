"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { useStaff, staffHasAnyRole } from "@/contexts/staff-context";
import {
  fetchDesignCatalog,
  fetchDesigners,
  inviteDesigner,
  reviewDesign,
  updateDesigner,
  type StaffDesign,
  type StaffDesigner,
} from "@/lib/staff-api";

// DCC Designer Hub admin (2026-11-30): invite designers, suspend or re-activate
// them, and review the designs they submit. Approved designs appear in the
// CLC Design Lab under the designer's studio name. Content Manager, like the
// Design Lab (Super Administrator always has access).
export default function DesignersAdminPage() {
  const staff = useStaff();
  const router = useRouter();
  const allowed = staffHasAnyRole(staff, ["Content Manager"]);
  const [designers, setDesigners] = useState<StaffDesigner[] | null>(null);
  const [submitted, setSubmitted] = useState<StaffDesign[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([fetchDesigners(), fetchDesignCatalog()])
      .then(([list, designs]) => {
        setDesigners(list);
        setSubmitted(designs.filter((d) => d.designer && d.reviewStatus === "SUBMITTED"));
      })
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
        <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">Designers</h1>
        <p className="mt-1 max-w-3xl text-cashmere-text-muted">
          DCC Designer Hub. Invited designers sign in at <b>members.cashmerehouse.com/designer</b> with their email and a
          one-time code, add their designs and submit them. Approved designs appear in the Design Lab.
        </p>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <InviteForm onInvited={load} />

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-xl text-cashmere-text">Designs to review ({submitted.length})</h2>
        {submitted.length === 0 ? (
          <p className="rounded-2xl border border-cashmere-border bg-white px-6 py-8 text-center text-sm text-cashmere-text-muted">
            Nothing waiting for review.
          </p>
        ) : (
          submitted.map((d) => <ReviewCard key={d.id} design={d} onReviewed={load} />)
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-xl text-cashmere-text">All designers</h2>
        {designers === null && !error && <p className="text-cashmere-text-muted">Loading…</p>}
        {designers?.length === 0 && (
          <p className="rounded-2xl border border-cashmere-border bg-white px-6 py-8 text-center text-sm text-cashmere-text-muted">
            No designers yet. Invite the first one above.
          </p>
        )}
        {designers && designers.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-cashmere-border bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-cashmere-border bg-cashmere-sidebar/60 text-xs uppercase tracking-wide text-cashmere-text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Designer</th>
                    <th className="px-5 py-3 font-medium">Designs</th>
                    <th className="px-5 py-3 font-medium">Last sign-in</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cashmere-border">
                  {designers.map((d) => (
                    <DesignerRow key={d.id} designer={d} onChanged={load} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function InviteForm({ onInvited }: { onInvited: () => void }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [studioName, setStudioName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const d = await inviteDesigner({ email: email.trim(), name: name.trim(), studioName: studioName.trim() || undefined });
      setMessage({ ok: true, text: `${d.name} can now sign in at members.cashmerehouse.com/designer with ${d.email}.` });
      setEmail("");
      setName("");
      setStudioName("");
      onInvited();
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const field = "w-full rounded-lg border border-cashmere-border px-3 py-2 text-sm";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-cashmere-border bg-white p-6">
      <h2 className="flex items-center gap-2 font-serif text-xl text-cashmere-text">
        <UserPlus size={18} /> Add a designer
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label htmlFor="invite-name" className="flex flex-col gap-1 text-sm text-cashmere-text">
          Name
          <input id="invite-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={field} />
        </label>
        <label htmlFor="invite-email" className="flex flex-col gap-1 text-sm text-cashmere-text">
          Email
          <input id="invite-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
        </label>
        <label htmlFor="invite-studio" className="flex flex-col gap-1 text-sm text-cashmere-text">
          Studio or brand (optional)
          <input id="invite-studio" maxLength={120} value={studioName} onChange={(e) => setStudioName(e.target.value)} className={field} />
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
        {busy ? "Adding…" : "Add designer"}
      </button>
    </form>
  );
}

function ReviewCard({ design, onReviewed }: { design: StaffDesign; onReviewed: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "APPROVE" | "REQUEST_CHANGES") {
    if (decision === "REQUEST_CHANGES" && !note.trim()) {
      setError("Write a short note so the designer knows what to change.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await reviewDesign(design.id, decision, note.trim() || undefined);
      onReviewed();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const images = [design.heroImageUrl, design.swatchImageUrl, design.sketchImageUrl].filter((u): u is string => Boolean(u));
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-cashmere-border bg-white p-5 md:flex-row">
      <div className="grid w-full grid-cols-3 gap-2 md:w-72 md:shrink-0">
        {images.map((url) => (
          <div key={url} className="relative aspect-square overflow-hidden rounded-lg bg-cashmere-sidebar/60">
            <Image src={url} alt="" fill className="object-cover" sizes="96px" />
          </div>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="font-serif text-lg text-cashmere-text">{design.title}</p>
        <p className="text-xs text-cashmere-text-muted">
          by {design.designer?.studioName || design.designer?.name}
          {design.submittedAt && ` · submitted ${new Date(design.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
        </p>
        {design.description && <p className="whitespace-pre-line text-sm text-cashmere-text">{design.description}</p>}
        {design.tags.length > 0 && <p className="text-xs text-cashmere-text-muted">{design.tags.join(" · ")}</p>}
        <label htmlFor={`note-${design.id}`} className="mt-1 text-xs uppercase tracking-wide text-cashmere-text-muted">
          Note to the designer (required when asking for changes)
        </label>
        <textarea id={`note-${design.id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-cashmere-border px-3 py-2 text-sm" />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => decide("APPROVE")}
            className="rounded-full bg-cashmere-accent-dark px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent disabled:opacity-60"
          >
            Approve and publish
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => decide("REQUEST_CHANGES")}
            className="rounded-full border border-cashmere-border px-4 py-2 text-sm font-medium text-cashmere-text transition-colors hover:border-cashmere-accent disabled:opacity-60"
          >
            Ask for changes
          </button>
        </div>
      </div>
    </div>
  );
}

function DesignerRow({ designer, onChanged }: { designer: StaffDesigner; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const suspended = designer.status === "SUSPENDED";

  async function toggle() {
    setBusy(true);
    try {
      await updateDesigner(designer.id, { status: suspended ? "ACTIVE" : "SUSPENDED" });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr>
      <td className="px-5 py-4">
        <p className="font-medium text-cashmere-text">{designer.name}</p>
        <p className="text-cashmere-text-muted">
          {designer.studioName ? `${designer.studioName} · ` : ""}
          {designer.email}
        </p>
      </td>
      <td className="whitespace-nowrap px-5 py-4 text-cashmere-text-muted">
        {designer.designCount} total · {designer.publishedCount} published
        {designer.submittedCount > 0 && <span className="font-medium text-amber-800"> · {designer.submittedCount} to review</span>}
      </td>
      <td className="whitespace-nowrap px-5 py-4 text-cashmere-text-muted">
        {designer.lastSignInAt
          ? new Date(designer.lastSignInAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
          : "Never"}
      </td>
      <td className="whitespace-nowrap px-5 py-4">
        <span className={suspended ? "text-red-700" : "text-green-800"}>{suspended ? "Suspended" : "Active"}</span>
        <button type="button" disabled={busy} onClick={toggle} className="ml-3 text-cashmere-accent-dark underline underline-offset-2 disabled:opacity-60">
          {suspended ? "Re-activate" : "Suspend"}
        </button>
      </td>
    </tr>
  );
}
