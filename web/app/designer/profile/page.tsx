"use client";

/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import { Eye, Upload, UserRound } from "lucide-react";
import { useDesigner, useSetDesigner } from "@/contexts/designer-context";
import {
  isApprovedDesigner,
  removeDesignerPhoto,
  submitPublicProfile,
  updateDesignerProfile,
  uploadDesignerPhoto,
  withdrawPublicProfile,
  PUBLIC_PROFILE_FIELDS,
  type Designer,
  type PublicProfile,
  type PublicProfileField,
} from "@/lib/designer-api";
import { DesignerProfileCard } from "@/components/designer-profile-card";

type Form = {
  name: string;
  studioName: string;
  bio: string;
  country: string;
  website: string;
  instagram: string;
  designFocus: string;
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

// Same rule as the API: the name always, plus only the ticked details.
function previewOf(form: Form, chosen: Set<PublicProfileField>, photoUrl: string | null): PublicProfile {
  const p: PublicProfile = { name: form.name.trim() };
  if (chosen.has("photo") && photoUrl) p.photoUrl = photoUrl;
  for (const key of ["studioName", "bio", "country", "website", "instagram", "designFocus"] as const) {
    const value = form[key].trim();
    if (chosen.has(key) && value) p[key] = value;
  }
  return p;
}

function formFrom(d: Designer): Form {
  return {
    name: d.name,
    studioName: d.studioName ?? "",
    bio: d.bio ?? "",
    country: d.country ?? "",
    website: d.website ?? "",
    instagram: d.instagram ?? "",
    designFocus: d.designFocus ?? "",
  };
}

// The designer's own profile. It is private (and part of the application at
// Level 1). Approved designers can choose details for a public profile in
// the CLC Design Lab; DCC approves it, and any later change, before it shows.
export default function DesignerProfilePage() {
  const designer = useDesigner();
  const setDesigner = useSetDesigner();
  const approved = isApprovedDesigner(designer);
  const [form, setForm] = useState<Form>(() => formFrom(designer));
  const [chosen, setChosen] = useState<Set<PublicProfileField>>(() => new Set(designer.publicFields ?? []));
  const [busy, setBusy] = useState<null | "save" | "submit" | "photo" | "withdraw">(null);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const input = () => ({ ...form, publicFields: PUBLIC_PROFILE_FIELDS.filter((f) => chosen.has(f)) });

  async function run(kind: NonNullable<typeof busy>, action: () => Promise<Designer>, message?: string) {
    setBusy(kind);
    setError(null);
    setNotice(null);
    setSaved(false);
    try {
      setDesigner(await action());
      if (kind === "save") setSaved(true);
      if (message) setNotice(message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run("save", () => updateDesignerProfile(input()));
  };

  const submit = () =>
    run(
      "submit",
      async () => {
        await updateDesignerProfile(input());
        return submitPublicProfile();
      },
      "Sent to DCC for approval. We'll publish it once it's approved.",
    );

  const withdraw = () => {
    if (!window.confirm("Take your public profile down? Members will no longer see it. Your profile here is kept.")) return;
    run("withdraw", withdrawPublicProfile, "Your public profile has been taken down.");
  };

  const set = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setSaved(false);
  };
  const toggle = (key: PublicProfileField) => {
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    setSaved(false);
  };

  const preview = previewOf(form, chosen, designer.photoUrl);
  const field = "mt-1 w-full rounded-lg border border-cashmere-border bg-white px-3 py-2 text-sm text-cashmere-text";

  // A small "Show publicly" tick next to a field label (approved designers only).
  const publicTick = (name: PublicProfileField) =>
    approved ? (
      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-cashmere-text-muted">
        <input
          type="checkbox"
          id={`public-${name}`}
          checked={chosen.has(name)}
          onChange={() => toggle(name)}
          className="h-3.5 w-3.5 accent-cashmere-accent-dark"
        />
        Show publicly
      </label>
    ) : null;

  const fieldLabel = (htmlFor: string, text: string, name?: PublicProfileField) => (
    <span className="flex items-center justify-between gap-3">
      <label htmlFor={htmlFor} className="text-sm text-cashmere-text">
        {text}
      </label>
      {name && publicTick(name)}
    </span>
  );

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">Profile</h1>
        <p className="mt-1 text-cashmere-text-muted">
          Signed in as {designer.email}. Your studio name (or your name) is shown with your designs in the Design Lab.
          {!approved && " Your profile is part of your application, so keep it up to date while we review it."}
        </p>
      </div>

      {approved && <PublicProfileStatus designer={designer} busy={busy} onSubmit={submit} onWithdraw={withdraw} />}

      <form onSubmit={save} className="flex flex-col gap-5 rounded-2xl border border-cashmere-border bg-white p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative h-24 w-24 overflow-hidden rounded-2xl bg-cashmere-sidebar">
            {designer.photoUrl ? (
              <img src={designer.photoUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-cashmere-text-muted">
                <UserRound size={32} strokeWidth={1.25} />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-cashmere-text">Profile photo</p>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Upload profile photo"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) run("photo", () => uploadDesignerPhoto(file));
                e.target.value = "";
              }}
            />
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => photoInput.current?.click()}
                className="flex items-center gap-1.5 text-cashmere-accent-dark underline underline-offset-2 disabled:opacity-60"
              >
                <Upload size={14} /> {busy === "photo" ? "Uploading…" : designer.photoUrl ? "Replace" : "Upload"}
              </button>
              {designer.photoUrl && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => run("photo", removeDesignerPhoto)}
                  className="text-cashmere-text-muted underline underline-offset-2 disabled:opacity-60"
                >
                  Remove
                </button>
              )}
              {publicTick("photo")}
            </div>
            <p className="text-xs text-cashmere-text-muted">A portrait or studio photo. JPEG, PNG or WebP, up to 5 MB.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <span className="flex items-center justify-between gap-3">
              <label htmlFor="profile-name" className="text-sm text-cashmere-text">
                Name
              </label>
              {approved && <span className="text-xs text-cashmere-text-muted">Always shown</span>}
            </span>
            <input id="profile-name" required maxLength={120} value={form.name} onChange={set("name")} className={field} />
          </div>
          <div>
            {fieldLabel("profile-studio", "Studio or brand name", "studioName")}
            <input id="profile-studio" maxLength={120} value={form.studioName} onChange={set("studioName")} className={field} />
          </div>
          <div className="sm:col-span-2">
            {fieldLabel("profile-focus", "What you design", "designFocus")}
            <input
              id="profile-focus"
              maxLength={300}
              value={form.designFocus}
              onChange={set("designFocus")}
              placeholder="e.g. knitwear, outerwear, accessories"
              className={field}
            />
          </div>
          <div className="sm:col-span-2">
            {fieldLabel("profile-bio", "About you", "bio")}
            <textarea id="profile-bio" rows={5} maxLength={3000} value={form.bio} onChange={set("bio")} className={field} />
          </div>
          <div>
            {fieldLabel("profile-country", "Country", "country")}
            <input id="profile-country" maxLength={80} value={form.country} onChange={set("country")} className={field} />
          </div>
          <div>
            {fieldLabel("profile-instagram", "Instagram", "instagram")}
            <input id="profile-instagram" maxLength={120} value={form.instagram} onChange={set("instagram")} placeholder="@yourstudio" className={field} />
          </div>
          <div className="sm:col-span-2">
            {fieldLabel("profile-website", "Website or portfolio", "website")}
            <input id="profile-website" maxLength={300} value={form.website} onChange={set("website")} placeholder="https://" className={field} />
          </div>
        </div>

        {approved && (
          <p className="text-xs text-cashmere-text-muted">
            Your email is never shown publicly. Ticking &ldquo;Show publicly&rdquo; doesn&apos;t publish anything by itself:
            your public profile only changes when you submit it and DCC approves it.
          </p>
        )}

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy !== null}
            className="rounded-full border border-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-cashmere-text transition-colors hover:bg-cashmere-sidebar disabled:opacity-60"
          >
            {busy === "save" ? "Saving…" : "Save profile"}
          </button>
          {approved && (
            <button
              type="button"
              onClick={submit}
              disabled={busy !== null || !form.name.trim()}
              className="rounded-full bg-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent disabled:opacity-60"
            >
              {busy === "submit" ? "Sending…" : "Save and submit public profile"}
            </button>
          )}
          {saved && <p role="status" className="text-sm text-green-800">Saved</p>}
        </div>
      </form>

      {approved && (
        <section className="flex flex-col gap-3 rounded-2xl border border-dashed border-cashmere-border bg-white/60 p-6">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-cashmere-text-muted">
            <Eye size={13} /> Preview of your public profile
          </p>
          <DesignerProfileCard profile={preview} />
        </section>
      )}
    </div>
  );
}

function PublicProfileStatus({
  designer,
  busy,
  onSubmit,
  onWithdraw,
}: {
  designer: Designer;
  busy: string | null;
  onSubmit: () => void;
  onWithdraw: () => void;
}) {
  const live = designer.publicProfile !== null;
  const status = designer.profileReviewStatus;

  let title: string;
  let body: string;
  let tone = "border-cashmere-border bg-white";
  if (status === "SUBMITTED") {
    title = "Waiting for DCC approval";
    body = `Sent ${designer.profileSubmittedAt ? dateFormat.format(new Date(designer.profileSubmittedAt)) : ""}. ${
      live ? "Your current public profile stays as it is until the new version is approved." : "It will be shown in the Design Lab once approved."
    }`;
    tone = "border-amber-200 bg-amber-50";
  } else if (status === "CHANGES_REQUESTED") {
    title = "DCC asked for changes";
    body = live
      ? "Your current public profile stays as it is. Update your profile below and submit it again."
      : "Update your profile below and submit it again.";
    tone = "border-red-200 bg-red-50";
  } else if (live) {
    title = designer.hasUnsubmittedChanges ? "Live — with changes not yet submitted" : "Live in the Design Lab";
    body = designer.hasUnsubmittedChanges
      ? "You have changed your profile since it was approved. Submit the changes for approval to update your public profile."
      : `Approved ${designer.publicProfileApprovedAt ? dateFormat.format(new Date(designer.publicProfileApprovedAt)) : ""}.`;
    tone = "border-green-200 bg-green-50";
  } else {
    title = "Not public yet";
    body = "Choose which details to show with “Show publicly”, then submit your public profile for DCC approval.";
  }

  return (
    <section className={`flex flex-col gap-2 rounded-2xl border p-5 ${tone}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-cashmere-text-muted">Public profile</p>
      <p className="font-medium text-cashmere-text">{title}</p>
      <p className="text-sm text-cashmere-text">{body}</p>
      {status === "CHANGES_REQUESTED" && designer.profileReviewNote && (
        <p className="whitespace-pre-line rounded-lg bg-white/70 px-3 py-2 text-sm text-red-900">{designer.profileReviewNote}</p>
      )}
      {(live || status === "SUBMITTED") && (
        <div className="flex flex-wrap gap-4 pt-1 text-sm">
          {live && designer.hasUnsubmittedChanges && status !== "SUBMITTED" && (
            <button type="button" disabled={busy !== null} onClick={onSubmit} className="font-medium text-cashmere-accent-dark underline underline-offset-2 disabled:opacity-60">
              Submit changes for approval
            </button>
          )}
          <button type="button" disabled={busy !== null} onClick={onWithdraw} className="text-cashmere-text-muted underline underline-offset-2 disabled:opacity-60">
            {live ? "Take public profile down" : "Withdraw submission"}
          </button>
        </div>
      )}
    </section>
  );
}
