"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Factory, Lightbulb, Archive, Sparkles } from "lucide-react";
import { RequireAccess } from "@/components/require-access";
import { DesignerProfileCard } from "@/components/designer-profile-card";
import { DesignCard, useDesignActions } from "@/components/design-card";
import { DesignFeedbackDialog } from "@/components/design-feedback-dialog";
import { fetchDesignerProfile, type MemberDesign, type MemberDesignerProfile } from "@/lib/api";

// The designer's journey: where each of their designs is right now.
const STAGES: { status: MemberDesign["status"]; label: string; text: string; icon: typeof Lightbulb }[] = [
  { status: "CURRENT", label: "In the Design Lab", text: "New concepts members can save and give feedback on", icon: Lightbulb },
  { status: "SELECTED_FOR_DEVELOPMENT", label: "Selected for Development", text: "Chosen for development and sampling", icon: Sparkles },
  { status: "SELECTED_FOR_PRODUCTION", label: "Coming to Production", text: "Being made in carefully planned quantities", icon: Factory },
  { status: "PAST_ROUND", label: "Past rounds", text: "Earlier concepts", icon: Archive },
];

// A designer's public profile in the Founders' Design Lab. Shows only the
// version DCC Admin approved (the API never sends the private profile) and
// the designer's designs, grouped by where they are in the journey.
export default function DesignerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "missing" }
    | { status: "error"; message: string }
    | { status: "loaded"; data: MemberDesignerProfile }
  >({ status: "loading" });

  const load = useCallback(() => {
    fetchDesignerProfile(id)
      .then((data) => setState(data ? { status: "loaded", data } : { status: "missing" }))
      .catch((err: Error) => setState({ status: "error", message: err.message }));
  }, [id]);
  const actions = useDesignActions(load);

  useEffect(load, [load]);

  const displayName =
    state.status === "loaded" ? state.data.profile.studioName || state.data.profile.name : "";

  return (
    <RequireAccess area="designLab">
      <div className="flex w-full flex-col gap-8">
        <Link href="/design-lab" className="flex w-fit items-center gap-1.5 text-sm text-cashmere-accent-dark hover:underline">
          <ArrowLeft size={14} /> Founders&apos; Design Lab
        </Link>

        {state.status === "loading" && <p className="text-cashmere-text-muted">Loading…</p>}
        {state.status === "error" && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Could not load this designer ({state.message}).</p>
        )}
        {state.status === "missing" && (
          <div className="rounded-2xl border border-cashmere-border bg-white px-6 py-12 text-center">
            <p className="font-medium text-cashmere-text">This designer profile isn&apos;t available.</p>
            <p className="mt-1 text-sm text-cashmere-text-muted">It may not be published yet.</p>
          </div>
        )}

        {state.status === "loaded" && (
          <>
            <section className="rounded-2xl border border-cashmere-border bg-white p-6 sm:p-8">
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-cashmere-accent-dark">Designer</p>
              <DesignerProfileCard profile={state.data.profile} />
            </section>

            <section id="journey" className="scroll-mt-24 flex flex-col gap-6">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h2 className="font-serif text-2xl tracking-tight text-cashmere-text">{displayName}&apos;s journey</h2>
                <p className="text-sm text-cashmere-text-muted">Follow the designs from concept to collection.</p>
              </div>

              <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {STAGES.map(({ status, label, text, icon: Icon }) => {
                  const count = state.data.designs.filter((d) => d.status === status).length;
                  return (
                    <li
                      key={status}
                      className={`flex flex-col gap-1 rounded-2xl border p-4 ${
                        count > 0 ? "border-cashmere-accent/50 bg-white" : "border-cashmere-border bg-white/60"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-cashmere-accent-dark">
                        <Icon size={18} strokeWidth={1.5} />
                        <span className="font-serif text-2xl tabular-nums text-cashmere-text">{count}</span>
                      </span>
                      <p className="text-sm font-medium text-cashmere-text">{label}</p>
                      <p className="text-xs text-cashmere-text-muted">{text}</p>
                    </li>
                  );
                })}
              </ol>

              {state.data.designs.length === 0 && (
                <p className="rounded-2xl border border-cashmere-border bg-white px-6 py-10 text-center text-sm text-cashmere-text-muted">
                  No designs in the Design Lab yet. Check back soon.
                </p>
              )}

              {STAGES.map(({ status, label }) => {
                const designs = state.data.designs.filter((d) => d.status === status);
                if (designs.length === 0) return null;
                return (
                  <div key={status} className="flex flex-col gap-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-cashmere-text-muted">{label}</h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {designs.map((design) => (
                        <DesignCard
                          key={design.id}
                          design={design}
                          busy={actions.busyId === design.id}
                          showDesigner={false}
                          onToggleFavorite={() => actions.toggleFavorite(design)}
                          onToggleVote={() => actions.toggleVote(design)}
                          onFeedback={() => actions.setFeedbackFor(design)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}
      </div>
      {actions.feedbackFor && (
        <DesignFeedbackDialog design={actions.feedbackFor} onClose={() => actions.setFeedbackFor(null)} onChanged={load} />
      )}
    </RequireAccess>
  );
}
