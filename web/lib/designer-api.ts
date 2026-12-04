import { apiFetch } from "./api";
import type { ApplicationStep } from "@/components/application-steps";

// DCC Designer Hub (2026-11-30): the signed-in designer's own account and
// designs. Separate session from members and staff.

export type DesignReviewStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED";
export type DesignerImageSlot = "hero" | "swatch" | "sketch";

export interface Designer {
  id: string;
  email: string;
  name: string;
  studioName: string | null;
  bio: string | null;
  country: string | null;
  website: string | null;
  instagram: string | null;
  designFocus: string | null;
  status: DesignerStatus;
  createdAt: string;
  // Public profile (approved by DCC Admin before it's shown).
  photoUrl: string | null;
  publicFields: PublicProfileField[];
  profileReviewStatus: DesignerProfileStatus;
  profileReviewNote: string | null;
  pendingProfile: PublicProfile | null;
  profileSubmittedAt: string | null;
  publicProfile: PublicProfile | null;
  publicProfileApprovedAt: string | null;
  hasUnsubmittedChanges: boolean;
}

export type DesignerProfileStatus = "NOT_SUBMITTED" | "SUBMITTED" | "APPROVED" | "CHANGES_REQUESTED";

export const PUBLIC_PROFILE_FIELDS = [
  "photo",
  "studioName",
  "bio",
  "country",
  "website",
  "instagram",
  "designFocus",
] as const;
export type PublicProfileField = (typeof PUBLIC_PROFILE_FIELDS)[number];

// What a public profile shows: the name always, plus only the chosen details.
export interface PublicProfile {
  name: string;
  photoUrl?: string;
  studioName?: string;
  bio?: string;
  country?: string;
  website?: string;
  instagram?: string;
  designFocus?: string;
}

export type DesignerStatus =
  | "APPLIED"
  | "IN_REVIEW"
  | "MEETING"
  | "ASSESSMENT"
  | "AGREEMENT"
  | "ACTIVE"
  | "DECLINED"
  | "SUSPENDED";

// Level 1 steps in order. ACTIVE (approved) is the last one and opens Level 2.
export const DESIGNER_STEPS: ApplicationStep<DesignerStatus>[] = [
  { status: "APPLIED", label: "Submitted", description: "We have received your application." },
  { status: "IN_REVIEW", label: "Initial review", description: "The DCC team is reviewing your application and portfolio." },
  { status: "MEETING", label: "Meeting", description: "We'll meet to get to know you and your work." },
  { status: "ASSESSMENT", label: "Assessment", description: "We assess your portfolio, design style and fit with DCC." },
  { status: "AGREEMENT", label: "Agreement", description: "We agree the terms of the partnership." },
  { status: "ACTIVE", label: "Approved", description: "You are a DCC designer and have access to the Designer Workspace." },
];

export const DESIGNER_STATUS_LABEL: Record<DesignerStatus, string> = {
  ...(Object.fromEntries(DESIGNER_STEPS.map((s) => [s.status, s.label])) as Record<DesignerStatus, string>),
  DECLINED: "Declined",
  SUSPENDED: "Suspended",
};

/** Level 2 (the workspace) opens only once DCC Admin has approved the designer. */
export const isApprovedDesigner = (d: Pick<Designer, "status">) => d.status === "ACTIVE";

export interface DesignerDesign {
  id: string;
  title: string;
  description: string | null;
  tags: string[];
  heroImageUrl: string | null;
  swatchImageUrl: string | null;
  sketchImageUrl: string | null;
  reviewStatus: DesignReviewStatus;
  reviewNote: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  // Club members' feedback once published in the Design Lab.
  voteCount: number;
  favoriteCount: number;
  feedbackCount: number;
}

// Founding Members' written feedback. Anonymous by design (GDPR): the API
// returns only the text and date, never who wrote it.
export interface DesignerFeedback {
  id: string;
  body: string;
  createdAt: string;
}

export interface DesignerDesignInput {
  title: string;
  description?: string;
  tags?: string[];
}

export type DesignerProfileInput = Partial<
  Pick<Designer, "name" | "studioName" | "bio" | "country" | "website" | "instagram" | "designFocus" | "publicFields">
>;

export type DesignerApplicationInput = DesignerProfileInput & {
  email: string;
  name: string;
  acceptPrivacy: boolean;
};

async function errorFrom(res: Response, fallback: string): Promise<Error> {
  const body = await res.json().catch(() => null);
  const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
  return new Error(message ?? fallback);
}

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await apiFetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw await errorFrom(res, "Something went wrong. Please try again.");
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** The signed-in designer, or null when signed out. */
export async function fetchCurrentDesigner(): Promise<Designer | null> {
  const res = await apiFetch("/designer-portal/me");
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Unexpected response checking the Designer Hub session: ${res.status}`);
  return res.json();
}

export const requestDesignerCode = (email: string) => send<void>("/auth/designer-email/request", "POST", { email });
export const verifyDesignerCode = (email: string, code: string) =>
  send<void>("/auth/designer-email/verify", "POST", { email, code });
export const signOutDesigner = () => send<void>("/auth/designer-email/logout", "POST");

export const updateDesignerProfile = (input: DesignerProfileInput) =>
  send<Designer>("/designer-portal/me", "PATCH", input);

export async function uploadDesignerPhoto(file: File): Promise<Designer> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch("/designer-portal/me/photo", { method: "POST", body: formData });
  if (!res.ok) throw await errorFrom(res, "The photo couldn't be uploaded. Please try again.");
  return res.json();
}
export const removeDesignerPhoto = () => send<Designer>("/designer-portal/me/photo", "DELETE");
export const submitPublicProfile = () => send<Designer>("/designer-portal/me/public-profile/submit", "POST");
export const withdrawPublicProfile = () => send<Designer>("/designer-portal/me/public-profile", "DELETE");

export const applyAsDesigner = (input: DesignerApplicationInput) =>
  send<{ email: string; status: DesignerStatus }>("/designer-application", "POST", input);

export const fetchMyDesigns = () => send<DesignerDesign[]>("/designer-portal/designs", "GET");
export const createMyDesign = (input: DesignerDesignInput) =>
  send<DesignerDesign>("/designer-portal/designs", "POST", input);
export const updateMyDesign = (id: string, input: DesignerDesignInput) =>
  send<DesignerDesign>(`/designer-portal/designs/${id}`, "PATCH", input);
export const fetchMyDesignFeedback = (id: string) =>
  send<DesignerFeedback[]>(`/designer-portal/designs/${id}/feedback`, "GET");
export const deleteMyDesign = (id: string) => send<void>(`/designer-portal/designs/${id}`, "DELETE");
export const submitMyDesign = (id: string) => send<DesignerDesign>(`/designer-portal/designs/${id}/submit`, "POST");
export const removeMyDesignImage = (id: string, slot: DesignerImageSlot) =>
  send<DesignerDesign>(`/designer-portal/designs/${id}/image/${slot}`, "DELETE");

export async function uploadMyDesignImage(id: string, slot: DesignerImageSlot, file: File): Promise<DesignerDesign> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(`/designer-portal/designs/${id}/image/${slot}`, { method: "POST", body: formData });
  if (!res.ok) throw await errorFrom(res, "The image couldn't be uploaded. Please try again.");
  return res.json();
}
