"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Heart, MessageSquare, Plus, ThumbsUp } from "lucide-react";
import { useDesigner } from "@/contexts/designer-context";
import { fetchMyDesigns, type DesignerDesign } from "@/lib/designer-api";
import { DesignReviewBadge } from "@/components/design-review-badge";

// The designer's own designs, with their review status and — once published
// in the CLC Design Lab — Club members' votes and saves.
export default function MyDesignsPage() {
  const designer = useDesigner();
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; designs: DesignerDesign[] }
  >({ status: "loading" });

  useEffect(() => {
    fetchMyDesigns()
      .then((designs) => setState({ status: "loaded", designs }))
      .catch((err: Error) => setState({ status: "error", message: err.message }));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">Welcome, {designer.name}</h1>
          <p className="mt-1 max-w-2xl text-cashmere-text-muted">
            Add your designs, then submit them for review. Approved designs appear in the Cashmere Lovers&rsquo; Club
            Design Lab, where Founding Members vote and give feedback.
          </p>
        </div>
        <Link
          href="/designer/designs/new"
          className="flex items-center gap-2 rounded-full bg-cashmere-accent-dark px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cashmere-accent"
        >
          <Plus size={16} /> New design
        </Link>
      </div>

      {state.status === "loading" && <p className="text-cashmere-text-muted">Loading your designs…</p>}
      {state.status === "error" && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Could not load your designs ({state.message}).</p>
      )}
      {state.status === "loaded" && state.designs.length === 0 && (
        <div className="rounded-2xl border border-dashed border-cashmere-border bg-white px-6 py-14 text-center">
          <p className="font-serif text-xl text-cashmere-text">No designs yet</p>
          <p className="mt-1 text-sm text-cashmere-text-muted">Start with &ldquo;New design&rdquo;: a title, a few photos and a short description.</p>
        </div>
      )}
      {state.status === "loaded" && state.designs.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {state.designs.map((d) => (
            <li key={d.id}>
              <Link
                href={`/designer/designs/${d.id}`}
                className="flex h-full flex-col overflow-hidden rounded-2xl border border-cashmere-border bg-white transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-[4/3] w-full bg-cashmere-sidebar/70">
                  {d.heroImageUrl ? (
                    <Image src={d.heroImageUrl} alt="" fill className="object-cover" sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-cashmere-text-muted">No main image yet</div>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <DesignReviewBadge status={d.reviewStatus} />
                  <p className="font-serif text-lg leading-snug text-cashmere-text">{d.title}</p>
                  {d.reviewStatus === "CHANGES_REQUESTED" && d.reviewNote && (
                    <p className="line-clamp-2 text-sm text-red-800">{d.reviewNote}</p>
                  )}
                  {d.reviewStatus === "APPROVED" && (
                    <p className="mt-auto flex gap-4 text-sm text-cashmere-text-muted">
                      <span className="flex items-center gap-1.5">
                        <ThumbsUp size={14} /> {d.voteCount} {d.voteCount === 1 ? "vote" : "votes"}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Heart size={14} /> {d.favoriteCount} saved
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MessageSquare size={14} /> {d.feedbackCount}
                      </span>
                    </p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
