import { apiFetch } from "./api";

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
  status: "APPLIED" | "ACTIVE" | "SUSPENDED";
  createdAt: string;
}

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
}

export interface DesignerDesignInput {
  title: string;
  description?: string;
  tags?: string[];
}

export type DesignerProfileInput = Partial<
  Pick<Designer, "name" | "studioName" | "bio" | "country" | "website" | "instagram">
>;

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

export const fetchMyDesigns = () => send<DesignerDesign[]>("/designer-portal/designs", "GET");
export const createMyDesign = (input: DesignerDesignInput) =>
  send<DesignerDesign>("/designer-portal/designs", "POST", input);
export const updateMyDesign = (id: string, input: DesignerDesignInput) =>
  send<DesignerDesign>(`/designer-portal/designs/${id}`, "PATCH", input);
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
