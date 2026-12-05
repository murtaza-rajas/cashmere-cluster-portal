import type { PublicProfile } from "./designer-api";

export const API_URL = process.env.NEXT_PUBLIC_API_URL;

export type Gender = "FEMALE" | "MALE" | "OTHER" | "PREFER_NOT_TO_SAY";

export interface Member {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  membershipTier: "FOUNDING" | "ANNUAL" | "SIX_MONTH" | "MONGOLIA" | "NEWSLETTER";
  membershipStatus: "ACTIVE" | "EXPIRED" | "CANCELLED";
  region: "INTERNATIONAL" | "MONGOLIA";
  language: "ENGLISH" | "MONGOLIAN";
  isFoundingMember: boolean;
  newsletterSubscribed?: boolean | null;
  // Present on staff member-detail responses.
  shopifyCustomerId?: string;
  termLengthMonths: number | null;
  membershipStartDate: string | null;
  membershipEndDate: string | null;
  createdAt: string;
  // Self-service profile fields — never Shopify-synced, set directly in CLC
  // (client requirement, 2026-10-03). All optional/nullable.
  phoneNumber: string | null;
  countryOfResidence: string | null;
  gender: Gender | null;
}

export interface MemberOrder {
  id: string;
  shopifyOrderId: string;
  orderNumber: string;
  totalAmount: string;
  currency: string;
  status: string;
  orderDate: string;
}

export interface CollectionItem {
  productId: string | null;
  title: string;
  variantTitle: string | null;
  quantity: number;
  price: string;
  orderNumber: string;
  orderDate: string;
}

export interface WishlistItem {
  id: string;
  shopifyProductId: string;
  title: string;
  variantTitle: string | null;
  price: string | null;
  addedAt: string;
}

export interface DataSubjectRequest {
  id: string;
  type: "ACCESS" | "EXPORT" | "DELETION";
  status: "PENDING" | "COMPLETED";
  requestedAt: string;
  completedAt: string | null;
}

// A single row shown on My Benefits (type BENEFIT) or Member Offers (type
// OFFER) — see api/prisma/schema.prisma's Benefit model comment. The member-
// facing fetchers below already filter to the member's own tier and active
// rows only (server-side), so nothing here needs the `tiers`/`active` fields.
export interface Benefit {
  id: string;
  type: "BENEFIT" | "OFFER";
  icon: string | null;
  title: string;
  description: string | null;
  sortOrder: number;
}

export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not set");
  }
  return fetch(`${API_URL}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      // Harmless outside ngrok (real deployments ignore it): a free ngrok tunnel blocks
      // fetch/XHR requests with a browser-warning interstitial unless this is present —
      // only top-level page navigations get past it without the header.
      "ngrok-skip-browser-warning": "true",
      ...init?.headers,
    },
  });
}

export async function fetchCurrentMember(): Promise<Member | null> {
  const res = await apiFetch("/members/me");
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Unexpected response checking session: ${res.status}`);
  return res.json();
}

export async function fetchMemberOrders(): Promise<MemberOrder[]> {
  const res = await apiFetch("/members/me/orders");
  if (!res.ok) throw new Error(`Unexpected response fetching orders: ${res.status}`);
  return res.json();
}

export async function fetchMemberCollection(): Promise<CollectionItem[]> {
  const res = await apiFetch("/members/me/collection");
  if (!res.ok) throw new Error(`Unexpected response fetching collection: ${res.status}`);
  return res.json();
}

export async function fetchMyBenefits(): Promise<Benefit[]> {
  const res = await apiFetch("/members/me/benefits");
  if (!res.ok) throw new Error(`Unexpected response fetching benefits: ${res.status}`);
  return res.json();
}

export async function fetchMyOffers(): Promise<Benefit[]> {
  const res = await apiFetch("/members/me/offers");
  if (!res.ok) throw new Error(`Unexpected response fetching offers: ${res.status}`);
  return res.json();
}

// Slot name -> URL, only for slots staff have actually uploaded an image for
// this member's own tier. Callers should fall back to their bundled static
// default for any slot missing here — nothing breaks before staff upload
// anything, or for a slot nobody's gotten to yet.
export type SiteImages = Partial<Record<"DASHBOARD_HERO" | "CARE_REPAIR_HERO" | "SIDEBAR_HELP" | "DESIGN_LAB_HERO", string>>;

export async function fetchMySiteImages(): Promise<SiteImages> {
  const res = await apiFetch("/members/me/site-images");
  if (!res.ok) throw new Error(`Unexpected response fetching site images: ${res.status}`);
  return res.json();
}

// A single event as shown to a member — already filtered server-side to
// active rows visible to the member's own tier, soonest first.
export interface MemberEvent {
  id: string;
  title: string;
  description: string | null;
  locationType: "IN_PERSON" | "ONLINE";
  location: string | null;
  startsAt: string | null;
  registrationUrl: string | null;
  imageUrl: string | null;
}

export async function fetchMyEvents(): Promise<MemberEvent[]> {
  const res = await apiFetch("/members/me/events");
  if (!res.ok) throw new Error(`Unexpected response fetching events: ${res.status}`);
  return res.json();
}

// Exclusive Collections (re-scoped 2026-10-07 from "sync real Shopify data"
// to staff-authored collection pitches with a real photo) — already
// filtered server-side to active rows visible to the member's own tier.
export interface MemberExclusiveCollection {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
}

export async function fetchMyExclusiveCollections(): Promise<MemberExclusiveCollection[]> {
  const res = await apiFetch("/members/me/exclusive-collections");
  if (!res.ok) throw new Error(`Unexpected response fetching exclusive collections: ${res.status}`);
  return res.json();
}

// A single article section, in display order — see staff-api.ts's
// StorySection for the type-to-field mapping.
export type MemberStorySectionType = "TEXT" | "IMAGE" | "IMAGE_GALLERY" | "QUOTE";

export interface MemberStorySection {
  order: number;
  type: MemberStorySectionType;
  text: string | null;
  imageUrl: string | null;
  galleryImageUrls: string[];
  quoteText: string | null;
  quoteAttribution: string | null;
}

// A single story as shown to a member — already filtered server-side to
// PUBLISHED rows visible to the member's own tier (see web/lib/access.ts's
// storiesKnowledge comment: a story visible to all four tiers is the
// "public story" a preview-tier member sees; a Founding/Annual-only story
// is members-only content, invisible to a preview-tier member entirely).
// Rebuilt 2026-09-25 into the flexible section structure — no more fixed
// body/quote fields.
export interface MemberStory {
  id: string;
  title: string;
  heroImageUrl: string | null;
  category: { id: string; name: string };
  designerName: string | null;
  sections: MemberStorySection[];
}

export async function fetchMyStories(): Promise<MemberStory[]> {
  const res = await apiFetch("/members/me/stories");
  if (!res.ok) throw new Error(`Unexpected response fetching stories: ${res.status}`);
  return res.json();
}

// "CLC Update" banner for this member's homepage — null when none is active.
export interface MemberHomepageUpdate {
  id: string;
  label: string;
  title: string;
  summary: string;
  displayDate: string | null;
  imageUrl: string | null;
  storyId: string | null;
}

export async function fetchMyHomepageUpdate(): Promise<MemberHomepageUpdate | null> {
  const res = await apiFetch("/members/me/homepage-update");
  if (!res.ok) throw new Error(`Unexpected response fetching the CLC update: ${res.status}`);
  // The API returns an empty body (not JSON) when there's no active banner.
  const text = await res.text();
  return text ? (JSON.parse(text) as MemberHomepageUpdate) : null;
}

// Public homepage content shown behind the sign-in panel (no login needed).
export async function fetchShowcaseStories(): Promise<MemberStoryPreview[]> {
  const res = await apiFetch("/showcase/stories");
  if (!res.ok) throw new Error(`Unexpected response fetching stories: ${res.status}`);
  return res.json();
}

export async function fetchShowcaseHomepageUpdate(): Promise<MemberHomepageUpdate | null> {
  const res = await apiFetch("/showcase/homepage-update");
  if (!res.ok) throw new Error(`Unexpected response fetching the CLC update: ${res.status}`);
  const text = await res.text();
  return text ? (JSON.parse(text) as MemberHomepageUpdate) : null;
}

// Email sign-in: request a 6-digit code, then verify it (sets the session cookie).
async function emailSignIn(path: string, body: object): Promise<void> {
  const res = await apiFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new Error(message ?? "Something went wrong. Please try again.");
  }
}

export async function fetchEmailSignInAvailable(): Promise<boolean> {
  const res = await apiFetch("/auth/email/status");
  if (!res.ok) return false;
  return Boolean((await res.json()).available);
}

export const requestEmailCode = (email: string) => emailSignIn("/auth/email/request", { email });
export const verifyEmailCode = (email: string, code: string) => emailSignIn("/auth/email/verify", { email, code });
// "Join for free": become a Newsletter member and get a sign-in code.
export const joinClub = (email: string, firstName: string) =>
  emailSignIn("/auth/email/join", { email, firstName, newsletterConsent: true });

// Story cards including member-only stories this member can't open yet
// (locked: true — title, photo and teaser only; the body is never sent).
export interface MemberStoryPreview {
  id: string;
  title: string;
  heroImageUrl: string | null;
  category: { id: string; name: string };
  designerName: string | null;
  featured: boolean;
  createdAt: string;
  excerpt: string;
  locked: boolean;
  availableTo: Member["membershipTier"][];
}

export async function fetchMyStoryPreviews(): Promise<MemberStoryPreview[]> {
  const res = await apiFetch("/members/me/stories/previews");
  if (!res.ok) throw new Error(`Unexpected response fetching stories: ${res.status}`);
  return res.json();
}

export async function fetchMyFeaturedStories(): Promise<MemberStory[]> {
  const res = await apiFetch("/members/me/stories/featured");
  if (!res.ok) throw new Error(`Unexpected response fetching featured stories: ${res.status}`);
  return res.json();
}

export interface CareGuide {
  topic: "WASHING" | "STORAGE" | "PILLING" | "REPAIRS" | "LONGEVITY";
  // null when locked: members without access only get `preview`.
  body: string | null;
  preview: string | null;
  locked: boolean;
}

export async function fetchMyCareGuides(): Promise<CareGuide[]> {
  const res = await apiFetch("/members/me/care-guides");
  if (!res.ok) throw new Error(`Unexpected response fetching care guides: ${res.status}`);
  return res.json();
}

// Founders' Design Lab — real favorite/vote counts and this member's own
// favorited/voted state on each design. `canVote` is the server's own
// tier-gating decision (Founding only) — the frontend just reads it rather
// than re-deriving the rule, so there's one source of truth for who can vote.
export interface MemberDesign {
  id: string;
  title: string;
  description: string | null;
  round: string | null;
  status: "CURRENT" | "SELECTED_FOR_DEVELOPMENT" | "SELECTED_FOR_PRODUCTION" | "PAST_ROUND";
  tags: string[];
  designerName: string | null;
  heroImageUrl: string | null;
  swatchImageUrl: string | null;
  sketchImageUrl: string | null;
  favoriteCount: number;
  voteCount: number;
  isFavorited: boolean;
  isVoted: boolean;
  canVote: boolean;
  // Written feedback is Founding-only (server decides). myFeedback is only
  // this member's own — never anyone else's.
  canGiveFeedback: boolean;
  myFeedback: DesignFeedback[];
  // Set only when the designer has a DCC-approved public profile.
  designerProfileId: string | null;
}

// A designer's public profile in the Design Lab: only what DCC approved.
export interface MemberDesignerProfile {
  id: string;
  profile: PublicProfile;
  designs: MemberDesign[];
}

export async function fetchDesignerProfile(id: string): Promise<MemberDesignerProfile | null> {
  const res = await apiFetch(`/members/me/designers/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Unexpected response fetching designer: ${res.status}`);
  return res.json();
}

export interface DesignFeedback {
  id: string;
  body: string;
  createdAt: string;
}

export const MAX_FEEDBACK_LENGTH = 1000;

export async function fetchMyDesigns(): Promise<MemberDesign[]> {
  const res = await apiFetch("/members/me/designs");
  if (!res.ok) throw new Error(`Unexpected response fetching designs: ${res.status}`);
  return res.json();
}

export async function favoriteDesign(id: string): Promise<void> {
  const res = await apiFetch(`/members/me/designs/${id}/favorite`, { method: "POST" });
  if (!res.ok) throw new Error(`Unexpected response favoriting design: ${res.status}`);
}

export async function unfavoriteDesign(id: string): Promise<void> {
  const res = await apiFetch(`/members/me/designs/${id}/favorite`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response unfavoriting design: ${res.status}`);
}

export async function voteDesign(id: string): Promise<void> {
  const res = await apiFetch(`/members/me/designs/${id}/vote`, { method: "POST" });
  if (!res.ok) throw new Error(`Unexpected response voting for design: ${res.status}`);
}

export async function unvoteDesign(id: string): Promise<void> {
  const res = await apiFetch(`/members/me/designs/${id}/vote`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing vote: ${res.status}`);
}

export async function giveDesignFeedback(id: string, body: string): Promise<DesignFeedback> {
  const res = await apiFetch(`/members/me/designs/${id}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new Error(
      res.status === 400 ? "Please write between 2 and 1,000 characters." : message || `Could not send feedback (${res.status})`,
    );
  }
  return res.json();
}

export async function deleteDesignFeedback(designId: string, feedbackId: string): Promise<void> {
  const res = await apiFetch(`/members/me/designs/${designId}/feedback/${feedbackId}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Could not delete feedback (${res.status})`);
}

export async function fetchWishlist(): Promise<WishlistItem[]> {
  const res = await apiFetch("/members/me/wishlist");
  if (!res.ok) throw new Error(`Unexpected response fetching wishlist: ${res.status}`);
  return res.json();
}

export async function removeWishlistItem(id: string): Promise<void> {
  const res = await apiFetch(`/members/me/wishlist/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing wishlist item: ${res.status}`);
}

export async function fetchMemberDataRequests(): Promise<DataSubjectRequest[]> {
  const res = await apiFetch("/members/me/data-requests");
  if (!res.ok) throw new Error(`Unexpected response fetching data requests: ${res.status}`);
  return res.json();
}

export async function requestMemberData(type: "ACCESS" | "DELETION" = "ACCESS"): Promise<DataSubjectRequest> {
  const res = await apiFetch("/members/me/data-requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type }),
  });
  if (!res.ok) throw new Error(`Unexpected response creating data request: ${res.status}`);
  return res.json();
}

export interface UpdateProfileInput {
  phoneNumber?: string;
  countryOfResidence?: string;
  gender?: Gender;
}

export async function updateMemberProfile(input: UpdateProfileInput): Promise<Member> {
  const res = await apiFetch("/members/me/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`Unexpected response updating profile: ${res.status}`);
  return res.json();
}

/** e.g. "March 2026" — matches the "Member since" format in the client's mockup. */
export function formatMonthYear(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** e.g. "6 months" / "1 year" / "5 years" — termLengthMonths is stored in months
 * (not years) specifically so the 6-month tier fits without a second field. */
export function formatTermLength(months: number): string {
  if (months % 12 === 0) {
    const years = months / 12;
    return `${years} year${years > 1 ? "s" : ""}`;
  }
  return `${months} months`;
}

/**
 * Human-readable member ID (e.g. "CLUB-4F2A91") derived from the database UUID.
 * NOT the client's eventual sequential numbering scheme (e.g. "CLUB-00187" in the
 * mockup) — that needs a real counter, which doesn't exist yet. This is a stable,
 * good-enough placeholder so the UI isn't showing a raw UUID in the meantime.
 */
export function formatMemberId(id: string): string {
  return `CLUB-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

// Mongolia checked first, deliberately — client-confirmed 2026-09-07: Mongolia
// has its own two levels ("Mongolia Newsletter" / "Mongolia Founding Member"),
// entirely separate from the international Founding Member tier. `region`
// takes priority over `isFoundingMember` so a Mongolia member can never be
// mislabeled with the plain international "Founding Member" string, even if
// `isFoundingMember` is ever true for one (not expected today, but this
// function shouldn't depend on that never happening).
export function membershipTierLabel(
  tier: Member["membershipTier"],
  isFoundingMember: boolean,
  region: Member["region"],
): string {
  if (region === "MONGOLIA") {
    return tier === "MONGOLIA" ? "Mongolia Founding Member" : "Mongolia Newsletter";
  }
  if (isFoundingMember) return "Founding Member";
  if (tier === "ANNUAL") return "Annual Member";
  if (tier === "SIX_MONTH") return "6-Month Member";
  return "Newsletter Subscriber";
}

// Cashmere Lovers Club Mongolia — Stories. Server-side already restricts
// this to real Mongolia-region members (403 otherwise) and filters
// foundingOnly stories to Mongolia Founding Members only.
export interface MongoliaStory {
  id: string;
  title: string;
  excerpt: string | null;
  body: string | null;
  category: string | null;
  heroImageUrl: string | null;
  foundingOnly: boolean;
}

export async function fetchMyMongoliaStories(): Promise<MongoliaStory[]> {
  const res = await apiFetch("/members/me/mongolia/stories");
  if (!res.ok) throw new Error(`Unexpected response fetching Mongolia stories: ${res.status}`);
  return res.json();
}

// Second Mongolia content type, same server-side gating as MongoliaStory.
// voteCount/isVoted/canVote mirror MemberDesign's shape exactly — same
// "server decides who can vote, frontend just reads it" reasoning.
export interface MongoliaProducer {
  id: string;
  name: string;
  craft: string | null;
  location: string | null;
  story: string | null;
  heroImageUrl: string | null;
  foundingOnly: boolean;
  voteCount: number;
  isVoted: boolean;
  canVote: boolean;
}

export async function fetchMyMongoliaProducers(): Promise<MongoliaProducer[]> {
  const res = await apiFetch("/members/me/mongolia/producers");
  if (!res.ok) throw new Error(`Unexpected response fetching Mongolia producers: ${res.status}`);
  return res.json();
}

export async function voteMongoliaProducer(id: string): Promise<void> {
  const res = await apiFetch(`/members/me/mongolia/producers/${id}/vote`, { method: "POST" });
  if (!res.ok) throw new Error(`Unexpected response voting for producer: ${res.status}`);
}

export async function unvoteMongoliaProducer(id: string): Promise<void> {
  const res = await apiFetch(`/members/me/mongolia/producers/${id}/vote`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing vote: ${res.status}`);
}

// Photo Archive — the real, published archive (approved only). Submitting
// is Mongolia Founding-only, enforced server-side (see mongolia.service.ts).
export interface MongoliaPhoto {
  id: string;
  imageUrl: string;
  caption: string | null;
  foundingOnly: boolean;
}

export interface MyMongoliaPhotoSubmission extends MongoliaPhoto {
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote: string | null;
  createdAt: string;
}

export async function fetchMyMongoliaPhotos(): Promise<MongoliaPhoto[]> {
  const res = await apiFetch("/members/me/mongolia/photos");
  if (!res.ok) throw new Error(`Unexpected response fetching photos: ${res.status}`);
  return res.json();
}

export async function fetchMyMongoliaPhotoSubmissions(): Promise<MyMongoliaPhotoSubmission[]> {
  const res = await apiFetch("/members/me/mongolia/photos/mine");
  if (!res.ok) throw new Error(`Unexpected response fetching your submissions: ${res.status}`);
  return res.json();
}

export async function submitMongoliaPhoto(file: File, caption?: string): Promise<MyMongoliaPhotoSubmission> {
  const formData = new FormData();
  formData.append("file", file);
  if (caption) formData.append("caption", caption);
  const res = await apiFetch("/members/me/mongolia/photos", { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response submitting photo: ${res.status}`);
  }
  return res.json();
}

// Staff sign-in to the Admin, same code flow (sets the staff session cookie).
export const requestStaffEmailCode = (email: string) => emailSignIn("/auth/staff-email/request", { email });
export const verifyStaffEmailCode = (email: string, code: string) =>
  emailSignIn("/auth/staff-email/verify", { email, code });
