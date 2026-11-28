import type { DesignReviewStatus } from "@/lib/designer-api";

export const REVIEW_LABEL: Record<DesignReviewStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "In review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Published in the Design Lab",
};

const STYLE: Record<DesignReviewStatus, string> = {
  DRAFT: "bg-cashmere-sidebar text-cashmere-text-muted",
  SUBMITTED: "bg-amber-100 text-amber-900",
  CHANGES_REQUESTED: "bg-red-100 text-red-800",
  APPROVED: "bg-green-100 text-green-800",
};

export function DesignReviewBadge({ status }: { status: DesignReviewStatus }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${STYLE[status]}`}>
      {REVIEW_LABEL[status]}
    </span>
  );
}
