"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { Heart, MessageSquare, ThumbsUp, Trash2, Upload } from "lucide-react";
import {
  deleteMyDesign,
  fetchMyDesignFeedback,
  fetchMyDesigns,
  removeMyDesignImage,
  submitMyDesign,
  updateMyDesign,
  uploadMyDesignImage,
  type DesignerDesign,
  type DesignerFeedback,
  type DesignerImageSlot,
} from "@/lib/designer-api";
import { DesignReviewBadge } from "@/components/design-review-badge";

const SLOTS: { slot: DesignerImageSlot; label: string; hint: string; field: keyof DesignerDesign }[] = [
  { slot: "hero", label: "Main image", hint: "Worn or styled — shown first. Required.", field: "heroImageUrl" },
  { slot: "swatch", label: "Fabric close-up", hint: "Yarn, knit or texture.", field: "swatchImageUrl" },
  { slot: "sketch", label: "Sketch", hint: "Flat sketch or technical drawing.", field: "sketchImageUrl" },
];

// Edit one design: details, the three images, then submit for review. Locked
// while being reviewed and once published in the Design Lab.
export default function DesignEditorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [design, setDesign] = useState<DesignerDesign | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", description: "", tags: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchMyDesigns()
      .then((designs) => {
        const found = designs.find((d) => d.id === id);
        if (!found) {
          setLoadError("This design wasn't found in your account.");
          return;
        }
        setDesign(found);
        setForm({ title: found.title, description: found.description ?? "", tags: found.tags.join(", ") });
      })
      .catch((err: Error) => setLoadError(err.message));
  }, [id]);

  if (loadError) {
    return (
      <div className="flex flex-col gap-3">
        <Link href="/designer/designs" className="text-sm text-cashmere-accent-dark underline underline-offset-2">
          ← My designs
        </Link>
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</p>
      </div>
    );
  }
  if (!design) return <p className="text-cashmere-text-muted">Loading design…</p>;

  const editable = design.reviewStatus === "DRAFT" || design.reviewStatus === "CHANGES_REQUESTED";

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  // Keeps the vote/save counts, which only the list endpoint returns.
  const merge = (updated: DesignerDesign) =>
    setDesign((prev) => (prev ? { ...prev, ...updated, voteCount: prev.voteCount, favoriteCount: prev.favoriteCount, feedbackCount: prev.feedbackCount } : updated));

  const saveDetails = async () =>
    merge(
      await updateMyDesign(design.id, {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
      }),
    );

  const save = () =>
    run("save", async () => {
      await saveDetails();
      setNotice("Saved.");
    });

  // Saves the details first, so nothing typed is lost; stops if that fails.
  const submit = () =>
    run("submit", async () => {
      await saveDetails();
      merge(await submitMyDesign(design.id));
      setNotice("Submitted for review. We'll publish it in the Design Lab once it's approved.");
    });

  const remove = () => {
    if (!window.confirm(`Delete "${design.title}"? This can't be undone.`)) return;
    void run("delete", async () => {
      await deleteMyDesign(design.id);
      router.push("/designer/designs");
    });
  };

  const field = "mt-1 w-full rounded-lg border border-cashmere-border bg-white px-3 py-2 text-sm text-cashmere-text disabled:bg-cashmere-sidebar/40";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/designer/designs" className="text-sm text-cashmere-accent-dark underline underline-offset-2">
          ← My designs
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">{design.title}</h1>
          <DesignReviewBadge status={design.reviewStatus} />
        </div>
        {design.reviewStatus === "SUBMITTED" && (
          <p className="mt-2 text-cashmere-text-muted">This design is being reviewed. You&apos;ll be able to make changes again if the team asks for any.</p>
        )}
        {design.reviewStatus === "APPROVED" && (
          <p className="mt-2 flex flex-wrap gap-4 text-cashmere-text-muted">
            <span>Published in the Design Lab.</span>
            <span className="flex items-center gap-1.5"><ThumbsUp size={14} /> {design.voteCount} {design.voteCount === 1 ? "vote" : "votes"}</span>
            <span className="flex items-center gap-1.5"><Heart size={14} /> {design.favoriteCount} saved</span>
            <span className="flex items-center gap-1.5"><MessageSquare size={14} /> {design.feedbackCount} feedback</span>
          </p>
        )}
      </div>

      {design.reviewStatus === "CHANGES_REQUESTED" && design.reviewNote && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-semibold">Changes requested</p>
          <p className="mt-1 whitespace-pre-line">{design.reviewNote}</p>
        </div>
      )}

      {design.reviewStatus === "APPROVED" && <MemberFeedback designId={design.id} />}

      <section className="rounded-2xl border border-cashmere-border bg-white p-6">
        <h2 className="font-serif text-xl text-cashmere-text">Photos</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {SLOTS.map(({ slot, label, hint, field: key }) => (
            <ImageSlot
              key={slot}
              label={label}
              hint={hint}
              url={design[key] as string | null}
              editable={editable}
              busy={busy === slot}
              onUpload={(file) => run(slot, async () => merge(await uploadMyDesignImage(design.id, slot, file)))}
              onRemove={() => run(slot, async () => merge(await removeMyDesignImage(design.id, slot)))}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-cashmere-text-muted">JPEG, PNG or WebP, up to 5 MB each.</p>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-cashmere-border bg-white p-6">
        <h2 className="font-serif text-xl text-cashmere-text">Details</h2>
        <label htmlFor="edit-title" className="text-sm text-cashmere-text">
          Title
          <input id="edit-title" required maxLength={160} disabled={!editable} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className={field} />
        </label>
        <label htmlFor="edit-description" className="text-sm text-cashmere-text">
          Description
          <textarea id="edit-description" rows={6} maxLength={5000} disabled={!editable} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className={field} />
        </label>
        <label htmlFor="edit-tags" className="text-sm text-cashmere-text">
          Tags <span className="text-cashmere-text-muted">(separate with commas)</span>
          <input id="edit-tags" disabled={!editable} value={form.tags} onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))} className={field} />
        </label>
      </section>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</p>}

      {editable && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={busy !== null || !form.title.trim()}
            className="rounded-full border border-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-cashmere-text transition-colors hover:bg-cashmere-sidebar disabled:opacity-60"
          >
            {busy === "save" ? "Saving…" : "Save draft"}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy !== null || !form.title.trim() || !design.heroImageUrl}
            className="rounded-full bg-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent disabled:opacity-60"
          >
            {busy === "submit" ? "Submitting…" : "Submit for review"}
          </button>
          {!design.heroImageUrl && <span className="text-sm text-cashmere-text-muted">Add a main image to submit.</span>}
          <button
            type="button"
            onClick={remove}
            disabled={busy !== null}
            className="ml-auto flex items-center gap-1.5 text-sm text-red-700 underline underline-offset-2 disabled:opacity-60"
          >
            <Trash2 size={14} /> Delete design
          </button>
        </div>
      )}
    </div>
  );
}

function ImageSlot({
  label,
  hint,
  url,
  editable,
  busy,
  onUpload,
  onRemove,
}: {
  label: string;
  hint: string;
  url: string | null;
  editable: boolean;
  busy: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-sm font-medium text-cashmere-text">{label}</p>
        <p className="text-xs text-cashmere-text-muted">{hint}</p>
      </div>
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-cashmere-sidebar/70">
        {url ? (
          <Image src={url} alt={label} fill className="object-contain" sizes="(min-width: 640px) 33vw, 100vw" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-cashmere-text-muted">No image</div>
        )}
      </div>
      {editable && (
        <div className="flex gap-3 text-sm">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label={`Upload ${label}`}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload(file);
              e.target.value = "";
            }}
          />
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex items-center gap-1.5 text-cashmere-accent-dark underline underline-offset-2 disabled:opacity-60">
            <Upload size={14} /> {busy ? "Uploading…" : url ? "Replace" : "Upload"}
          </button>
          {url && (
            <button type="button" disabled={busy} onClick={onRemove} className="text-cashmere-text-muted underline underline-offset-2 disabled:opacity-60">
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const feedbackDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

// Written feedback from Founding Members. Shown without any member details:
// the API never sends who wrote it.
function MemberFeedback({ designId }: { designId: string }) {
  const [items, setItems] = useState<DesignerFeedback[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMyDesignFeedback(designId)
      .then(setItems)
      .catch((err: Error) => setError(err.message));
  }, [designId]);

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-cashmere-border bg-white p-6">
      <div>
        <h2 className="font-serif text-xl text-cashmere-text">Member feedback</h2>
        <p className="mt-0.5 text-sm text-cashmere-text-muted">
          Written by Founding Members in the Design Lab. Feedback is anonymous and only you and DCC can read it.
        </p>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!items && !error && <p className="text-sm text-cashmere-text-muted">Loading feedback…</p>}
      {items && items.length === 0 && (
        <p className="rounded-xl bg-cashmere-sidebar/60 px-4 py-3 text-sm text-cashmere-text-muted">
          No feedback yet. It appears here as soon as members write it.
        </p>
      )}
      {items && items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((f) => (
            <li key={f.id} className="rounded-xl bg-cashmere-sidebar/60 px-4 py-3">
              <p className="whitespace-pre-line break-words text-sm text-cashmere-text">{f.body}</p>
              <p className="mt-1 text-xs text-cashmere-text-muted">Founding Member · {feedbackDate.format(new Date(f.createdAt))}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
