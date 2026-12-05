"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { BarChart3, Heart, MessageSquare, Palette, Sparkles } from "lucide-react";
import {
  favoriteDesign,
  unfavoriteDesign,
  unvoteDesign,
  voteDesign,
  type MemberDesign,
} from "@/lib/api";

// Member-facing status badge on the photo. Client wording (2026-09-15/17):
// "Coming to Production", not the technical status name.
const STATUS_BADGE: Partial<Record<MemberDesign["status"], string>> = {
  SELECTED_FOR_DEVELOPMENT: "Selected for Development",
  SELECTED_FOR_PRODUCTION: "Coming to Production",
};

/** Save, vote and feedback actions shared by every page that lists designs. */
export function useDesignActions(reload: () => void) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedbackFor, setFeedbackFor] = useState<MemberDesign | null>(null);

  async function run(id: string, action: () => Promise<void>) {
    setBusyId(id);
    try {
      await action();
      reload();
    } finally {
      setBusyId(null);
    }
  }

  return {
    busyId,
    feedbackFor,
    setFeedbackFor,
    toggleFavorite: (d: MemberDesign) =>
      run(d.id, () => (d.isFavorited ? unfavoriteDesign(d.id) : favoriteDesign(d.id))),
    toggleVote: (d: MemberDesign) => run(d.id, () => (d.isVoted ? unvoteDesign(d.id) : voteDesign(d.id))),
  };
}

// One design in the Founders' Design Lab: worn photo, fabric close-up and
// sketch, then Save / Vote (Founding only, decided by the API) and Give
// feedback (Founding only). No public vote counts (client, 2026-09-15).
export function DesignCard({
  design,
  busy,
  memberFavourite = false,
  showDesigner = true,
  onToggleFavorite,
  onToggleVote,
  onFeedback,
}: {
  design: MemberDesign;
  busy: boolean;
  memberFavourite?: boolean;
  showDesigner?: boolean;
  onToggleFavorite: () => void;
  onToggleVote: () => void;
  onFeedback: () => void;
}) {
  const badge = memberFavourite ? "Member Favourite" : STATUS_BADGE[design.status];
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-cashmere-border bg-white p-4">
      <div className="flex gap-2">
        <div className="relative h-48 flex-1 overflow-hidden rounded-xl bg-cashmere-sidebar/60">
          {design.heroImageUrl ? (
            <Image src={design.heroImageUrl} alt="" fill className="object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Palette size={28} strokeWidth={1.5} className="text-cashmere-text-muted" />
            </div>
          )}
          {badge && (
            <span
              className={`absolute left-2 top-2 flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white ${
                memberFavourite ? "bg-[#5c6b3a]" : design.status === "SELECTED_FOR_PRODUCTION" ? "bg-cashmere-accent-dark" : "bg-[#4a5f7a]"
              }`}
            >
              {memberFavourite && <Sparkles size={11} strokeWidth={2} />}
              {badge}
            </span>
          )}
        </div>
        <div className="flex w-[72px] flex-col gap-2">
          <div className="relative h-[92px] overflow-hidden rounded-lg bg-cashmere-sidebar/60">
            {design.swatchImageUrl && <Image src={design.swatchImageUrl} alt="" fill className="object-cover" />}
          </div>
          <div className="relative h-[92px] overflow-hidden rounded-lg bg-cashmere-sidebar/60">
            {design.sketchImageUrl && <Image src={design.sketchImageUrl} alt="" fill className="object-cover" />}
          </div>
        </div>
      </div>

      <div>
        <p className="font-serif text-lg leading-snug text-cashmere-text">{design.title}</p>
        {design.description && <p className="mt-0.5 text-sm text-cashmere-text-muted">{design.description}</p>}
        {showDesigner && design.designerName && (
          <p className="mt-1 text-xs text-cashmere-text-muted">
            by{" "}
            {design.designerProfileId ? (
              <Link
                href={`/design-lab/designers/${design.designerProfileId}`}
                className="font-medium text-cashmere-accent-dark underline underline-offset-2"
              >
                {design.designerName}
              </Link>
            ) : (
              design.designerName
            )}
          </p>
        )}
      </div>

      {design.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {design.tags.map((t) => (
            <span key={t} className="rounded-full bg-cashmere-sidebar px-2 py-0.5 text-[10px] font-medium text-cashmere-text-muted">
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex flex-col gap-2 border-t border-cashmere-border pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onToggleFavorite}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
              design.isFavorited
                ? "border-cashmere-accent bg-cashmere-accent/10 text-cashmere-accent-dark"
                : "border-cashmere-border text-cashmere-text hover:border-cashmere-accent"
            }`}
          >
            <Heart size={14} strokeWidth={2} fill={design.isFavorited ? "currentColor" : "none"} />
            {design.isFavorited ? "Saved" : "Save"}
          </button>
          {design.canVote ? (
            <button
              type="button"
              disabled={busy}
              onClick={onToggleVote}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                design.isVoted
                  ? "border-cashmere-accent bg-cashmere-accent/10 text-cashmere-accent-dark"
                  : "border-cashmere-border text-cashmere-text hover:border-cashmere-accent"
              }`}
            >
              <BarChart3 size={14} strokeWidth={2} />
              {design.isVoted ? "Voted" : "Vote"}
            </button>
          ) : design.isVoted ? (
            // Voting closed after this member voted (client email
            // 2026-09-17) — the vote isn't erased, so keep showing it.
            <span className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-cashmere-accent bg-cashmere-accent/10 px-3 py-1.5 text-xs font-medium text-cashmere-accent-dark">
              <BarChart3 size={14} strokeWidth={2} />
              Voted
            </span>
          ) : (
            <span className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-dashed border-cashmere-border px-3 py-1.5 text-[11px] text-cashmere-text-muted">
              {design.status === "SELECTED_FOR_PRODUCTION" || design.status === "PAST_ROUND" ? "Voting closed" : "Founding Members vote"}
            </span>
          )}
        </div>
        {design.canGiveFeedback && (
          <button
            type="button"
            onClick={onFeedback}
            className="flex items-center justify-center gap-1.5 rounded-full bg-cashmere-accent-dark px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-cashmere-accent"
          >
            <MessageSquare size={14} strokeWidth={2} />
            Give feedback
            {design.myFeedback.length > 0 && <span className="text-white/75">· {design.myFeedback.length} sent</span>}
          </button>
        )}
      </div>
    </div>
  );
}
