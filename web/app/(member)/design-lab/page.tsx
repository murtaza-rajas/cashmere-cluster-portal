"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowDown,
  Factory,
  Gift,
  Lightbulb,
  MessageSquareHeart,
  Palette,
  PencilRuler,
  Scissors,
  SearchCheck,
  ShoppingBag,
  Sparkles,
  Users,
} from "lucide-react";
import { RequireAccess } from "@/components/require-access";
import { DesignFeedbackDialog } from "@/components/design-feedback-dialog";
import { DesignCard, useDesignActions } from "@/components/design-card";
import { useMember } from "@/contexts/member-context";
import { fetchMyDesigns, fetchMySiteImages, MemberDesign } from "@/lib/api";

type Tab = "CURRENT" | "SELECTED_FOR_DEVELOPMENT" | "SELECTED_FOR_PRODUCTION" | "PAST_ROUND" | "FAVOURITES";

// "Coming to Production" — client's own wording (2026-09-15), used here
// instead of "Selected for Production" even though the underlying
// DesignStatus enum value is unchanged (SELECTED_FOR_PRODUCTION). Staff's
// own admin dropdown still shows the technical status name; this is purely
// the member-facing label. SELECTED_FOR_DEVELOPMENT added 2026-09-17, per
// the client's own flow: "Member Favourite -> Selected for Development ->
// Coming to Production."
const TAB_LABELS: Record<Tab, string> = {
  CURRENT: "Current Designs",
  SELECTED_FOR_DEVELOPMENT: "Selected for Development",
  SELECTED_FOR_PRODUCTION: "Coming to Production",
  FAVOURITES: "Your Favourites",
  PAST_ROUND: "Past Rounds",
};

// Bundled default; staff can upload a per-tier photo (Admin → Site Images).
const DEFAULT_HERO = "/images/design-lab-hero.jpeg";

// "How it works" — the six steps from the client's Design Lab mockup.
const HOW_IT_WORKS = [
  { icon: PencilRuler, title: "Design & Create", text: "Our designers develop new concepts and explore new possibilities." },
  { icon: MessageSquareHeart, title: "Member Insights", text: "Explore new designs, save your favourites and share your feedback." },
  { icon: SearchCheck, title: "Review & Develop", text: "Member insights are shared with the designers and help decide which designs move forward." },
  { icon: Scissors, title: "Sample & Refine", text: "Selected designs are made into samples and refined with our production partners." },
  { icon: Factory, title: "Going into Production", text: "Final designs are made in carefully planned quantities." },
  { icon: Gift, title: "Early Access for You", text: "Founding Members get priority access to selected designs before the general launch." },
];

// "Follow the journey" — how a design moves from concept to collection.
const JOURNEY = [
  { icon: Lightbulb, title: "Design Concept", text: "Creative ideas and first sketches" },
  { icon: Users, title: "Member Insights", text: "Your favourites and feedback" },
  { icon: Sparkles, title: "Selected for Development", text: "Chosen for development and sampling" },
  { icon: Scissors, title: "Sample & Refine", text: "Prototypes are made and refined" },
  { icon: Factory, title: "Coming to Production", text: "Made in carefully planned quantities" },
  { icon: Gift, title: "Early Access", text: "For Founding Members" },
  { icon: ShoppingBag, title: "Available", text: "For all members" },
];

// Founders' Design Lab — international-only, tier-gated to Founding (view +
// save + vote + feedback) and Annual (view + save — see access.ts). Newsletter
// and Mongolia never reach this page at all (RequireAccess redirects them
// away). What each card offers is decided by the API per design (canVote,
// canGiveFeedback), so there's one source of truth for the tier rules.
export default function DesignLabPage() {
  const member = useMember();
  const isFounding = member.membershipTier === "FOUNDING";
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; designs: MemberDesign[] }
  >({ status: "loading" });
  const [tab, setTab] = useState<Tab>("CURRENT");
  const [heroSrc, setHeroSrc] = useState(DEFAULT_HERO);

  function load() {
    fetchMyDesigns()
      .then((designs) => setState({ status: "loaded", designs }))
      .catch((err: Error) => setState({ status: "error", message: err.message }));
  }
  const actions = useDesignActions(load);

  useEffect(() => {
    load();
    fetchMySiteImages()
      .then((images) => {
        if (images.DESIGN_LAB_HERO) setHeroSrc(images.DESIGN_LAB_HERO);
      })
      .catch(() => undefined);
  }, []);

  const designs = state.status === "loaded" ? state.designs : [];
  const counts: Record<Tab, number> = {
    CURRENT: designs.filter((d) => d.status === "CURRENT").length,
    SELECTED_FOR_DEVELOPMENT: designs.filter((d) => d.status === "SELECTED_FOR_DEVELOPMENT").length,
    SELECTED_FOR_PRODUCTION: designs.filter((d) => d.status === "SELECTED_FOR_PRODUCTION").length,
    PAST_ROUND: designs.filter((d) => d.status === "PAST_ROUND").length,
    FAVOURITES: designs.filter((d) => d.isFavorited).length,
  };
  const visible =
    tab === "FAVOURITES" ? designs.filter((d) => d.isFavorited) : designs.filter((d) => d.status === tab);

  // "Member Favourite" — client instruction (2026-09-15): "we should not
  // display public vote counts, rankings or other competitive metrics.
  // Instead, we should use positive development indicators such as...
  // 'Member Favourite'." Converts the real favoriteCount data into a single
  // qualitative badge instead of a number: the one CURRENT design with the
  // most saves (ties broken by list order), only once at least one member
  // has actually favorited something — never awarded to an all-zero round.
  const memberFavouriteId = designs
    .filter((d) => d.status === "CURRENT" && d.favoriteCount > 0)
    .reduce<MemberDesign | null>(
      (best, d) => (!best || d.favoriteCount > best.favoriteCount ? d : best),
      null,
    )?.id;

  return (
    <RequireAccess area="designLab">
      <div className="flex w-full flex-col gap-10">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-2xl bg-cashmere-navy">
          <Image src={heroSrc} alt="" fill priority className="object-cover object-[70%_center]" sizes="(min-width: 1024px) 1100px, 100vw" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#f7f3ee] via-[#f7f3ee]/90 to-transparent sm:via-[#f7f3ee]/80" />
          <div className="relative flex max-w-xl flex-col gap-3 px-6 py-10 sm:px-10 sm:py-14">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cashmere-accent-dark">Founders&apos; Design Lab</p>
            <h1 className="font-serif text-4xl leading-[1.05] tracking-tight text-cashmere-text sm:text-5xl">
              Help shape what we make next.
            </h1>
            <p className="text-cashmere-text">
              {isFounding
                ? "As a Founding Member, you get an exclusive look at designs currently in development. Save your favourites, vote and share your feedback. Your insights help our designers understand what members would love to see developed further."
                : "Get an exclusive look at designs currently in development and save your favourites. Founding Members also vote and share feedback with the designers."}
            </p>
            <a
              href="#how-it-works"
              className="mt-2 flex w-fit items-center gap-2 rounded-full bg-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent"
            >
              See how it works <ArrowDown size={15} />
            </a>
          </div>
        </section>

        {/* Designs */}
        <section className="flex flex-col gap-5">
          {state.status === "loading" && <p className="text-cashmere-text-muted">Loading designs…</p>}
          {state.status === "error" && (
            <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Could not load designs ({state.message}).</p>
          )}

          {state.status === "loaded" && (
            <>
              <div className="flex flex-wrap gap-2 border-b border-cashmere-border pb-3">
                {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                      tab === t
                        ? "bg-cashmere-navy text-white"
                        : "border border-cashmere-border text-cashmere-text hover:border-cashmere-accent"
                    }`}
                  >
                    {TAB_LABELS[t]} ({counts[t]})
                  </button>
                ))}
              </div>

              {visible.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-cashmere-border bg-white px-6 py-16 text-center">
                  <Palette size={28} strokeWidth={1.5} className="text-cashmere-text-muted" />
                  <p className="font-medium text-cashmere-text">
                    {tab === "FAVOURITES" ? "No favourites saved yet" : "Nothing here yet"}
                  </p>
                  <p className="max-w-sm text-sm text-cashmere-text-muted">
                    {tab === "FAVOURITES"
                      ? "Save a design you love and it'll show up here."
                      : "Check back soon for new designs."}
                  </p>
                </div>
              )}

              {visible.length > 0 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {visible.map((design) => (
                    <DesignCard
                      key={design.id}
                      design={design}
                      busy={actions.busyId === design.id}
                      memberFavourite={design.id === memberFavouriteId}
                      onToggleFavorite={() => actions.toggleFavorite(design)}
                      onToggleVote={() => actions.toggleVote(design)}
                      onFeedback={() => actions.setFeedbackFor(design)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-24 flex flex-col gap-5">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="font-serif text-2xl tracking-tight text-cashmere-text">How it works</h2>
            <p className="text-sm text-cashmere-text-muted">From idea to your wardrobe – together.</p>
          </div>
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {HOW_IT_WORKS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-4 rounded-2xl border border-cashmere-border bg-white p-5">
                <div className="flex flex-col items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cashmere-accent-dark text-xs font-semibold text-white">
                    {i + 1}
                  </span>
                  <Icon size={22} strokeWidth={1.5} className="text-cashmere-accent-dark" />
                </div>
                <div>
                  <p className="font-medium text-cashmere-text">{title}</p>
                  <p className="mt-1 text-sm text-cashmere-text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Follow the journey */}
        <section className="flex flex-col gap-5 rounded-2xl border border-cashmere-border bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="font-serif text-2xl tracking-tight text-cashmere-text">Follow the journey</h2>
            <p className="text-sm text-cashmere-text-muted">See how member insights move from concept to collection.</p>
          </div>
          <ol className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-7">
            {JOURNEY.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative flex flex-col items-center gap-2 text-center">
                {i < JOURNEY.length - 1 && (
                  <span aria-hidden className="absolute left-[calc(50%+30px)] top-7 hidden h-px w-[calc(100%-60px)] bg-cashmere-accent/40 lg:block" />
                )}
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-full border ${
                    title === "Member Insights"
                      ? "border-cashmere-accent-dark bg-cashmere-accent-dark text-white"
                      : "border-cashmere-accent/50 bg-white text-cashmere-accent-dark"
                  }`}
                >
                  <Icon size={22} strokeWidth={1.5} />
                </span>
                <p className="text-sm font-medium text-cashmere-text">{title}</p>
                <p className="text-xs text-cashmere-text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
      {actions.feedbackFor && (
        <DesignFeedbackDialog design={actions.feedbackFor} onClose={() => actions.setFeedbackFor(null)} onChanged={load} />
      )}
    </RequireAccess>
  );
}
