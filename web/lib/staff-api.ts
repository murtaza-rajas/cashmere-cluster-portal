import { apiFetch } from "./api";
import type { Member, MemberOrder, CollectionItem, WishlistItem } from "./api";
import type { ProducerStatus } from "./producer-api";
import type { DesignerStatus, DesignerProfileStatus, PublicProfile } from "./designer-api";

// Separate from lib/api.ts's member-facing types/fetchers on purpose — staff
// auth is a completely separate session (clc_staff_session cookie, different
// JWT secret, see api/src/staff/strategies/staff-jwt.strategy.ts), never to be
// confused with a member session.

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  // Staff directory only: last Admin sign-in (null = never).
  lastSignInAt?: string | null;
  roles: string[];
}

export interface RoleOption {
  id: string;
  name: string;
  description: string | null;
}

// The shape GET /members actually selects (members.service.ts's findAllForStaff)
// — a subset of the full Member fields, not the complete row the detail view
// below gets, so this is its own type rather than reusing `Member` as-is.
export interface MemberSummary {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  membershipTier: Member["membershipTier"];
  membershipStatus: Member["membershipStatus"];
  region: Member["region"];
  language: Member["language"];
  isFoundingMember: boolean;
  // Set only by the Mailchimp sync: true = subscribed, false = unsubscribed
  // since, null = never seen in the newsletter audience.
  newsletterSubscribed: boolean | null;
  // Demo/preview account (excluded from dashboard and report counts).
  isDemo: boolean;
  createdAt: string;
}

export interface MemberDetail {
  member: Member;
  orders: MemberOrder[];
  collection: CollectionItem[];
  wishlist: WishlistItem[];
  // Design Lab feedback the member wrote (part of their data for access requests).
  designFeedback?: {
    id: string;
    body: string;
    hiddenAt: string | null;
    createdAt: string;
    design: { id: string; title: string };
  }[];
}

// Full staff-facing shape of a Benefit row — includes tiers/active/sortOrder,
// which the member-facing Benefit type (lib/api.ts) deliberately omits since
// members only ever see the filtered, already-scoped result.
export type RegionValue = "INTERNATIONAL" | "MONGOLIA";

export interface StaffBenefit {
  id: string;
  type: "BENEFIT" | "OFFER";
  tiers: ("FOUNDING" | "ANNUAL" | "SIX_MONTH" | "MONGOLIA" | "NEWSLETTER")[];
  // Which regions see this row — added 2026-09-11 alongside Mongolia's
  // "Current Offers" reuse: tier alone can't tell a Mongolia Newsletter
  // member apart from an international one (both carry tier NEWSLETTER).
  regions: RegionValue[];
  icon: string | null;
  title: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
  createdAt: string;
}

export type SiteImageSlot = "DASHBOARD_HERO" | "CARE_REPAIR_HERO" | "SIDEBAR_HELP" | "DESIGN_LAB_HERO";
export type MembershipTierValue = "FOUNDING" | "ANNUAL" | "SIX_MONTH" | "MONGOLIA" | "NEWSLETTER";

export interface StaffSiteImage {
  id: string;
  slot: SiteImageSlot;
  tier: MembershipTierValue;
  url: string;
  uploadedAt: string;
}

export interface StaffDataSubjectRequest {
  id: string;
  type: "ACCESS" | "EXPORT" | "DELETION";
  status: "PENDING" | "COMPLETED";
  requestedAt: string;
  completedAt: string | null;
  member: { id: string; email: string; firstName: string | null; lastName: string | null };
}

export interface AuditLogEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  targetMemberId: string | null;
  reason: string | null;
  metadata: unknown;
  createdAt: string;
  actorStaffUser: { id: string; name: string; email: string } | null;
  targetMember: { id: string; email: string; firstName: string | null; lastName: string | null } | null;
}

export interface AuditLogPage {
  items: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditLogFilters {
  action?: string;
  targetType?: string;
  actorStaffUserId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export async function fetchAuditLog(filters: AuditLogFilters = {}): Promise<AuditLogPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const query = params.toString() ? `?${params.toString()}` : "";
  const res = await apiFetch(`/audit-log${query}`);
  if (!res.ok) throw new Error(`Unexpected response fetching audit log: ${res.status}`);
  return res.json();
}

export async function fetchAuditLogActions(): Promise<string[]> {
  const res = await apiFetch("/audit-log/actions");
  if (!res.ok) throw new Error(`Unexpected response fetching audit log actions: ${res.status}`);
  return res.json();
}

export async function fetchCurrentStaff(): Promise<StaffUser | null> {
  const res = await apiFetch("/staff/me");
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Unexpected response checking staff session: ${res.status}`);
  return res.json();
}

// /staff-directory, not /staff — the bare /staff path collides with the
// frontend's own /staff page in production (same-origin rewrite proxy,
// Next.js resolves its own non-dynamic page before the backend rewrite ever
// applies), so GET /staff returned the page's HTML, not JSON. See
// staff-directory.controller.ts's comment for the full story.
export async function fetchStaffDirectory(): Promise<StaffUser[]> {
  const res = await apiFetch("/staff-directory");
  if (!res.ok) throw new Error(`Unexpected response fetching staff directory: ${res.status}`);
  return res.json();
}

export async function createStaffUser(params: { email: string; name: string }): Promise<StaffUser> {
  const res = await apiFetch("/staff-directory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating staff user: ${res.status}`);
  }
  return res.json();
}

export async function fetchRoles(): Promise<RoleOption[]> {
  const res = await apiFetch("/staff/roles");
  if (!res.ok) throw new Error(`Unexpected response fetching roles: ${res.status}`);
  return res.json();
}

export async function grantRole(staffUserId: string, roleName: string): Promise<void> {
  const res = await apiFetch(`/staff/${staffUserId}/roles`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roleName }),
  });
  if (!res.ok) throw new Error(`Unexpected response granting role: ${res.status}`);
}

export async function revokeRole(staffUserId: string, roleName: string): Promise<void> {
  const res = await apiFetch(`/staff/${staffUserId}/roles/${encodeURIComponent(roleName)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response revoking role: ${res.status}`);
  }
}

export async function fetchMembers(search?: string): Promise<MemberSummary[]> {
  const query = search ? `?search=${encodeURIComponent(search)}` : "";
  const res = await apiFetch(`/members${query}`);
  if (!res.ok) throw new Error(`Unexpected response fetching members: ${res.status}`);
  return res.json();
}

export interface GrantMembershipInput {
  email: string;
  firstName?: string;
  lastName?: string;
  tier: "SIX_MONTH" | "ANNUAL" | "FOUNDING" | "MONGOLIA";
  months: number;
}

// Club Manager adds a member by hand (pilot customers) or changes an existing
// member's level. Creates the Shopify customer too when the email is new.
export async function grantMembership(
  input: GrantMembershipInput,
): Promise<{ member: Member; created: boolean }> {
  const res = await apiFetch("/members", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = Array.isArray(body?.message) ? body.message.join("; ") : body?.message;
    throw new Error(message ?? `Unexpected response adding member: ${res.status}`);
  }
  return res.json();
}

export async function fetchMemberDetail(id: string): Promise<MemberDetail> {
  const res = await apiFetch(`/members/${id}`);
  if (res.status === 404) throw new Error("Member not found");
  if (!res.ok) throw new Error(`Unexpected response fetching member detail: ${res.status}`);
  return res.json();
}

export async function fetchBenefitCatalog(type?: "BENEFIT" | "OFFER"): Promise<StaffBenefit[]> {
  const query = type ? `?type=${type}` : "";
  const res = await apiFetch(`/benefit-catalog${query}`);
  if (!res.ok) throw new Error(`Unexpected response fetching benefit catalog: ${res.status}`);
  return res.json();
}

export interface BenefitInput {
  type: "BENEFIT" | "OFFER";
  tiers: ("FOUNDING" | "ANNUAL" | "SIX_MONTH" | "MONGOLIA" | "NEWSLETTER")[];
  // Omitted means "both regions" server-side — see schema.prisma's comment
  // on Benefit.regions.
  regions?: RegionValue[];
  icon?: string;
  title: string;
  description?: string;
  sortOrder?: number;
  active?: boolean;
}

export async function createBenefit(dto: BenefitInput): Promise<StaffBenefit> {
  const res = await apiFetch("/benefit-catalog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating benefit: ${res.status}`);
  }
  return res.json();
}

export async function updateBenefit(id: string, dto: Partial<BenefitInput>): Promise<StaffBenefit> {
  const res = await apiFetch(`/benefit-catalog/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating benefit: ${res.status}`);
  }
  return res.json();
}

export async function deleteBenefit(id: string): Promise<void> {
  const res = await apiFetch(`/benefit-catalog/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting benefit: ${res.status}`);
}

export async function fetchSiteImages(): Promise<StaffSiteImage[]> {
  const res = await apiFetch("/site-image-catalog");
  if (!res.ok) throw new Error(`Unexpected response fetching site images: ${res.status}`);
  return res.json();
}

export async function uploadSiteImage(
  slot: SiteImageSlot,
  tier: MembershipTierValue,
  file: File,
): Promise<StaffSiteImage> {
  const formData = new FormData();
  formData.append("file", file);
  // No Content-Type header here — the browser sets the correct multipart
  // boundary itself when the body is a FormData; setting it manually breaks that.
  const res = await apiFetch(`/site-image-catalog/${slot}/${tier}`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response uploading image: ${res.status}`);
  }
  return res.json();
}

export async function deleteSiteImage(slot: SiteImageSlot, tier: MembershipTierValue): Promise<void> {
  const res = await apiFetch(`/site-image-catalog/${slot}/${tier}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing image: ${res.status}`);
}

export interface StaffEvent {
  id: string;
  title: string;
  description: string | null;
  locationType: "IN_PERSON" | "ONLINE";
  location: string | null;
  startsAt: string | null;
  registrationUrl: string | null;
  imageUrl: string | null;
  tiers: MembershipTierValue[];
  // Same reasoning as StaffBenefit.regions.
  regions: RegionValue[];
  active: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface EventInput {
  title: string;
  description?: string;
  locationType: "IN_PERSON" | "ONLINE";
  location?: string;
  startsAt?: string;
  registrationUrl?: string;
  tiers: MembershipTierValue[];
  // Omitted means "both regions" server-side.
  regions?: RegionValue[];
  sortOrder?: number;
  active?: boolean;
}

export async function fetchEventCatalog(): Promise<StaffEvent[]> {
  const res = await apiFetch("/event-catalog");
  if (!res.ok) throw new Error(`Unexpected response fetching events: ${res.status}`);
  return res.json();
}

export async function createEvent(dto: EventInput): Promise<StaffEvent> {
  const res = await apiFetch("/event-catalog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating event: ${res.status}`);
  }
  return res.json();
}

export async function updateEvent(id: string, dto: Partial<EventInput>): Promise<StaffEvent> {
  const res = await apiFetch(`/event-catalog/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating event: ${res.status}`);
  }
  return res.json();
}

export async function deleteEvent(id: string): Promise<void> {
  const res = await apiFetch(`/event-catalog/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting event: ${res.status}`);
}

export async function uploadEventImage(id: string, file: File): Promise<StaffEvent> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(`/event-catalog/${id}/image`, { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response uploading event image: ${res.status}`);
  }
  return res.json();
}

export async function deleteEventImage(id: string): Promise<void> {
  const res = await apiFetch(`/event-catalog/${id}/image`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing event image: ${res.status}`);
}

// Exclusive Collections: re-scoped 2026-10-07 from "sync real Shopify data"
// (blocked on Storefront API credentials since 2026-09-05) to staff-
// authored collection pitches with a real photo, same shape as Events —
// international-only, no `regions` field (unlike StaffEvent/StaffBenefit).
// "CLC Update" homepage banner (staff CRUD at /homepage-update-catalog).
export interface StaffHomepageUpdate {
  id: string;
  label: string;
  title: string;
  summary: string;
  displayDate: string | null;
  imageUrl: string | null;
  storyId: string | null;
  story: { id: string; title: string } | null;
  tiers: MembershipTierValue[];
  active: boolean;
  createdAt: string;
}

export interface HomepageUpdateInput {
  label?: string;
  title: string;
  summary: string;
  displayDate?: string | null;
  storyId?: string | null;
  tiers: MembershipTierValue[];
  active?: boolean;
}

async function homepageUpdateRequest<T>(path: string, init: RequestInit, what: string): Promise<T> {
  const res = await apiFetch(`/homepage-update-catalog${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response ${what}: ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetchHomepageUpdateCatalog = () =>
  homepageUpdateRequest<StaffHomepageUpdate[]>("", {}, "fetching CLC updates");

export const createHomepageUpdate = (dto: HomepageUpdateInput) =>
  homepageUpdateRequest<StaffHomepageUpdate>(
    "",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dto) },
    "creating CLC update",
  );

export const updateHomepageUpdate = (id: string, dto: Partial<HomepageUpdateInput>) =>
  homepageUpdateRequest<StaffHomepageUpdate>(
    `/${id}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dto) },
    "updating CLC update",
  );

export const deleteHomepageUpdate = (id: string) =>
  homepageUpdateRequest<void>(`/${id}`, { method: "DELETE" }, "deleting CLC update");

export function uploadHomepageUpdateImage(id: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return homepageUpdateRequest<StaffHomepageUpdate>(`/${id}/image`, { method: "POST", body: formData }, "uploading CLC update image");
}

export interface StaffExclusiveCollection {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  tiers: MembershipTierValue[];
  active: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface ExclusiveCollectionInput {
  title: string;
  description?: string;
  tiers: MembershipTierValue[];
  sortOrder?: number;
  active?: boolean;
}

export async function fetchExclusiveCollectionCatalog(): Promise<StaffExclusiveCollection[]> {
  const res = await apiFetch("/exclusive-collection-catalog");
  if (!res.ok) throw new Error(`Unexpected response fetching exclusive collections: ${res.status}`);
  return res.json();
}

export async function createExclusiveCollection(dto: ExclusiveCollectionInput): Promise<StaffExclusiveCollection> {
  const res = await apiFetch("/exclusive-collection-catalog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating exclusive collection: ${res.status}`);
  }
  return res.json();
}

export async function updateExclusiveCollection(
  id: string,
  dto: Partial<ExclusiveCollectionInput>,
): Promise<StaffExclusiveCollection> {
  const res = await apiFetch(`/exclusive-collection-catalog/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating exclusive collection: ${res.status}`);
  }
  return res.json();
}

export async function deleteExclusiveCollection(id: string): Promise<void> {
  const res = await apiFetch(`/exclusive-collection-catalog/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting exclusive collection: ${res.status}`);
}

export async function uploadExclusiveCollectionImage(id: string, file: File): Promise<StaffExclusiveCollection> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(`/exclusive-collection-catalog/${id}/image`, { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response uploading exclusive collection image: ${res.status}`);
  }
  return res.json();
}

export async function deleteExclusiveCollectionImage(id: string): Promise<void> {
  const res = await apiFetch(`/exclusive-collection-catalog/${id}/image`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing exclusive collection image: ${res.status}`);
}

export type CareGuideTopic = "WASHING" | "STORAGE" | "PILLING" | "REPAIRS" | "LONGEVITY";

export interface StaffCareGuide {
  id: string;
  topic: CareGuideTopic;
  body: string | null;
  updatedAt: string;
}

export async function fetchCareGuideCatalog(): Promise<StaffCareGuide[]> {
  const res = await apiFetch("/care-guide-catalog");
  if (!res.ok) throw new Error(`Unexpected response fetching care guides: ${res.status}`);
  return res.json();
}

export async function updateCareGuide(topic: CareGuideTopic, body: string): Promise<StaffCareGuide> {
  const res = await apiFetch(`/care-guide-catalog/${topic}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new Error(errBody?.message ?? `Unexpected response updating care guide: ${res.status}`);
  }
  return res.json();
}

export interface MemberTotals {
  byStatus: Record<string, number>;
  total: number;
}

export interface TierBreakdown {
  byTier: Record<string, number>;
  foundingMemberCount: number;
}

export interface NewMembersBucket {
  periodStart: string;
  count: number;
}

export interface OrderTotalsRow {
  currency: string;
  totalAmount: string;
  orderCount: number;
}

export async function fetchMemberTotals(): Promise<MemberTotals> {
  const res = await apiFetch("/reports/members/totals");
  if (!res.ok) throw new Error(`Unexpected response fetching member totals: ${res.status}`);
  return res.json();
}

export async function fetchTierBreakdown(): Promise<TierBreakdown> {
  const res = await apiFetch("/reports/members/tiers");
  if (!res.ok) throw new Error(`Unexpected response fetching tier breakdown: ${res.status}`);
  return res.json();
}

export async function fetchNewMembersByPeriod(
  period: "week" | "month",
  periods: number,
): Promise<NewMembersBucket[]> {
  const res = await apiFetch(`/reports/members/new?period=${period}&periods=${periods}`);
  if (!res.ok) throw new Error(`Unexpected response fetching new-members report: ${res.status}`);
  return res.json();
}

export async function fetchOrderTotals(): Promise<OrderTotalsRow[]> {
  const res = await apiFetch("/reports/orders");
  if (!res.ok) throw new Error(`Unexpected response fetching order totals: ${res.status}`);
  return res.json();
}

export async function fetchPendingDataRequests(): Promise<StaffDataSubjectRequest[]> {
  const res = await apiFetch("/data-subject-requests/pending");
  if (!res.ok) throw new Error(`Unexpected response fetching pending requests: ${res.status}`);
  return res.json();
}

export async function completeDataRequest(id: string, reason?: string): Promise<StaffDataSubjectRequest> {
  const res = await apiFetch(`/data-subject-requests/${id}/complete`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(reason ? { reason } : {}),
  });
  if (!res.ok) throw new Error(`Unexpected response completing request: ${res.status}`);
  return res.json();
}

export interface IntegrationsStatus {
  shopify: {
    oauthConfigured: boolean;
    webhookSecretConfigured: boolean;
    shopDomain: string | null;
    webhookEndpoints: string[];
    lastOrderWebhookAt: string | null;
    lastGdprWebhookAt: string | null;
  };
  database: { healthy: boolean };
  // apiKeyConfigured/audienceIdConfigured added 2026-10-08 alongside the
  // real Mailchimp-sync feature — presence only, never the values.
  mailchimp: { built: boolean; apiKeyConfigured?: boolean; audienceIdConfigured?: boolean };
  cms: { built: boolean };
}

export async function fetchIntegrationsStatus(): Promise<IntegrationsStatus> {
  const res = await apiFetch("/integrations/status");
  if (!res.ok) throw new Error(`Unexpected response fetching integrations status: ${res.status}`);
  return res.json();
}

export interface MailchimpSyncResult {
  totalSubscribers: number;
  shopifyCustomersCreated: number;
  membersCreated: number;
  membersMarkedSubscribed: number;
  membersMarkedUnsubscribed: number;
  failed: { email: string; reason: string }[];
}

export type MailchimpSyncStatus =
  | { state: "idle" }
  | { state: "running"; startedAt: string }
  | { state: "finished"; startedAt: string; finishedAt: string; result: MailchimpSyncResult }
  | { state: "failed"; startedAt: string; finishedAt: string; error: string };

async function mailchimpSyncRequest(method: "GET" | "POST"): Promise<MailchimpSyncStatus> {
  const res = await apiFetch("/integrations/mailchimp-sync", { method });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response from Mailchimp sync: ${res.status}`);
  }
  return res.json();
}

// Starts the sync in the background (it can take minutes); poll
// fetchMailchimpSyncStatus for progress and the result.
export function startMailchimpSync(): Promise<MailchimpSyncStatus> {
  return mailchimpSyncRequest("POST");
}

export function fetchMailchimpSyncStatus(): Promise<MailchimpSyncStatus> {
  return mailchimpSyncRequest("GET");
}

export interface DashboardStatEntry {
  count: number;
  deltaPercent: number | null;
}
export interface DashboardStats {
  total: DashboardStatEntry;
  byTier: Record<string, DashboardStatEntry>;
}
export interface DashboardGrowthPoint {
  periodStart: string;
  total: number;
  byTier: Record<string, number>;
}
export interface DashboardRecentMember {
  id: string;
  name: string;
  tier: string;
  region: string;
  status: string;
  joinedAt: string;
}
export interface DashboardActivityItem {
  type: "member_joined" | "order_received";
  message: string;
  timestamp: string;
}
export interface DashboardPendingTasks {
  gdprRequestsPending: number;
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const res = await apiFetch("/staff-dashboard/stats");
  if (!res.ok) throw new Error(`Unexpected response fetching dashboard stats: ${res.status}`);
  return res.json();
}

export async function fetchDashboardGrowth(months: number): Promise<DashboardGrowthPoint[]> {
  const res = await apiFetch(`/staff-dashboard/growth?months=${months}`);
  if (!res.ok) throw new Error(`Unexpected response fetching dashboard growth: ${res.status}`);
  return res.json();
}

export async function fetchDashboardRecentMembers(limit = 5): Promise<DashboardRecentMember[]> {
  const res = await apiFetch(`/staff-dashboard/recent-members?limit=${limit}`);
  if (!res.ok) throw new Error(`Unexpected response fetching recent members: ${res.status}`);
  return res.json();
}

export async function fetchDashboardRecentActivity(limit = 5): Promise<DashboardActivityItem[]> {
  const res = await apiFetch(`/staff-dashboard/recent-activity?limit=${limit}`);
  if (!res.ok) throw new Error(`Unexpected response fetching recent activity: ${res.status}`);
  return res.json();
}

export async function fetchDashboardPendingTasks(): Promise<DashboardPendingTasks> {
  const res = await apiFetch("/staff-dashboard/pending-tasks");
  if (!res.ok) throw new Error(`Unexpected response fetching pending tasks: ${res.status}`);
  return res.json();
}

export type DesignStatus = "CURRENT" | "SELECTED_FOR_DEVELOPMENT" | "SELECTED_FOR_PRODUCTION" | "PAST_ROUND";
export type DesignImageSlot = "hero" | "swatch" | "sketch";

export interface StaffDesign {
  id: string;
  title: string;
  description: string | null;
  round: string | null;
  status: DesignStatus;
  tags: string[];
  designerName: string | null;
  heroImageUrl: string | null;
  swatchImageUrl: string | null;
  sketchImageUrl: string | null;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  // Designer Hub designs (null designer = made by staff).
  designer: { id: string; name: string; studioName: string | null } | null;
  reviewStatus: "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED";
  reviewNote: string | null;
  submittedAt: string | null;
  _count: { feedback: number };
}

// Founding Members' written feedback — Admin sees who wrote it; the
// designer never does.
export interface StaffDesignFeedback {
  id: string;
  body: string;
  hiddenAt: string | null;
  createdAt: string;
  member: { id: string; firstName: string | null; lastName: string | null; email: string };
}

export async function fetchDesignFeedback(designId: string): Promise<StaffDesignFeedback[]> {
  const res = await apiFetch(`/design-catalog/${designId}/feedback`);
  if (!res.ok) throw new Error(`Unexpected response fetching feedback: ${res.status}`);
  return res.json();
}

export async function setDesignFeedbackHidden(id: string, hidden: boolean): Promise<void> {
  const res = await apiFetch(`/design-catalog/feedback/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hidden }),
  });
  if (!res.ok) throw new Error(`Unexpected response updating feedback: ${res.status}`);
}

export async function deleteDesignFeedback(id: string): Promise<void> {
  const res = await apiFetch(`/design-catalog/feedback/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting feedback: ${res.status}`);
}

export interface DesignInput {
  title: string;
  description?: string;
  round?: string;
  status?: DesignStatus;
  tags?: string[];
  designerName?: string;
  sortOrder?: number;
  active?: boolean;
}

export async function fetchDesignCatalog(): Promise<StaffDesign[]> {
  const res = await apiFetch("/design-catalog");
  if (!res.ok) throw new Error(`Unexpected response fetching designs: ${res.status}`);
  return res.json();
}

export async function createDesign(dto: DesignInput): Promise<StaffDesign> {
  const res = await apiFetch("/design-catalog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating design: ${res.status}`);
  }
  return res.json();
}

export async function updateDesign(id: string, dto: Partial<DesignInput>): Promise<StaffDesign> {
  const res = await apiFetch(`/design-catalog/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating design: ${res.status}`);
  }
  return res.json();
}

export async function deleteDesign(id: string): Promise<void> {
  const res = await apiFetch(`/design-catalog/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting design: ${res.status}`);
}

export async function uploadDesignImage(id: string, slot: DesignImageSlot, file: File): Promise<StaffDesign> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(`/design-catalog/${id}/image/${slot}`, { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response uploading design image: ${res.status}`);
  }
  return res.json();
}

export async function deleteDesignImage(id: string, slot: DesignImageSlot): Promise<void> {
  const res = await apiFetch(`/design-catalog/${id}/image/${slot}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing design image: ${res.status}`);
}

// Approve a designer's submitted design (publishes it to the Design Lab) or
// send it back with a note.
export async function reviewDesign(
  id: string,
  decision: "APPROVE" | "REQUEST_CHANGES",
  note?: string,
): Promise<StaffDesign> {
  const res = await apiFetch(`/design-catalog/${id}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision, note }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response reviewing design: ${res.status}`);
  }
  return res.json();
}

// DCC Designer Hub designers (Admin → Designers).
export interface StaffDesigner {
  id: string;
  email: string;
  name: string;
  studioName: string | null;
  country: string | null;
  website: string | null;
  instagram: string | null;
  designFocus: string | null;
  bio: string | null;
  status: DesignerStatus;
  createdAt: string;
  lastSignInAt: string | null;
  designCount: number;
  submittedCount: number;
  publishedCount: number;
  // Public profile: pendingProfile waits for approval, publicProfile is live.
  profileReviewStatus: DesignerProfileStatus;
  profileReviewNote: string | null;
  pendingProfile: PublicProfile | null;
  profileSubmittedAt: string | null;
  publicProfile: PublicProfile | null;
  publicProfileApprovedAt: string | null;
}

async function designerRequest<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await apiFetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new Error(message ?? `Unexpected response from the server: ${res.status}`);
  }
  return res.json();
}

export const fetchDesigners = () => designerRequest<StaffDesigner[]>("/designer-catalog", "GET");
export const inviteDesigner = (input: { email: string; name: string; studioName?: string }) =>
  designerRequest<StaffDesigner>("/designer-catalog", "POST", input);
export const reviewDesignerProfile = (id: string, decision: "APPROVE" | "REQUEST_CHANGES", note?: string) =>
  designerRequest<StaffDesigner>(`/designer-catalog/${id}/profile-review`, "POST", { decision, note });
export const updateDesigner = (id: string, input: { status?: StaffDesigner["status"]; name?: string; studioName?: string }) =>
  designerRequest<StaffDesigner>(`/designer-catalog/${id}`, "PATCH", input);

// DCC Producer Portal producers (Admin → Factories).
export interface StaffProducer {
  id: string;
  email: string;
  companyName: string;
  contactName: string | null;
  country: string | null;
  city: string | null;
  website: string | null;
  about: string | null;
  products: string | null;
  materials: string | null;
  minimumOrder: string | null;
  leadTime: string | null;
  monthlyCapacity: string | null;
  certifications: string | null;
  status: ProducerStatus;
  createdAt: string;
  lastSignInAt: string | null;
}

export const fetchProducers = () => designerRequest<StaffProducer[]>("/producer-catalog", "GET");
export const inviteProducer = (input: { email: string; companyName: string; contactName?: string; country?: string }) =>
  designerRequest<StaffProducer>("/producer-catalog", "POST", input);
export const updateProducer = (id: string, input: { status: StaffProducer["status"] }) =>
  designerRequest<StaffProducer>(`/producer-catalog/${id}`, "PATCH", input);

export interface StaffMongoliaStory {
  id: string;
  title: string;
  excerpt: string | null;
  body: string | null;
  category: string | null;
  heroImageUrl: string | null;
  foundingOnly: boolean;
  active: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface MongoliaStoryInput {
  title: string;
  excerpt?: string;
  body?: string;
  category?: string;
  foundingOnly?: boolean;
  sortOrder?: number;
  active?: boolean;
}

export async function fetchMongoliaStoryCatalog(): Promise<StaffMongoliaStory[]> {
  const res = await apiFetch("/mongolia-catalog/stories");
  if (!res.ok) throw new Error(`Unexpected response fetching Mongolia stories: ${res.status}`);
  return res.json();
}

export async function createMongoliaStory(dto: MongoliaStoryInput): Promise<StaffMongoliaStory> {
  const res = await apiFetch("/mongolia-catalog/stories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating Mongolia story: ${res.status}`);
  }
  return res.json();
}

export async function updateMongoliaStory(id: string, dto: Partial<MongoliaStoryInput>): Promise<StaffMongoliaStory> {
  const res = await apiFetch(`/mongolia-catalog/stories/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating Mongolia story: ${res.status}`);
  }
  return res.json();
}

export async function deleteMongoliaStory(id: string): Promise<void> {
  const res = await apiFetch(`/mongolia-catalog/stories/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting Mongolia story: ${res.status}`);
}

export async function uploadMongoliaStoryImage(id: string, file: File): Promise<StaffMongoliaStory> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(`/mongolia-catalog/stories/${id}/image`, { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response uploading Mongolia story image: ${res.status}`);
  }
  return res.json();
}

export async function deleteMongoliaStoryImage(id: string): Promise<void> {
  const res = await apiFetch(`/mongolia-catalog/stories/${id}/image`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing Mongolia story image: ${res.status}`);
}

export interface StaffMongoliaProducer {
  id: string;
  name: string;
  craft: string | null;
  location: string | null;
  story: string | null;
  heroImageUrl: string | null;
  foundingOnly: boolean;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  voteCount: number;
}

export interface MongoliaProducerInput {
  name: string;
  craft?: string;
  location?: string;
  story?: string;
  foundingOnly?: boolean;
  sortOrder?: number;
  active?: boolean;
}

export async function fetchMongoliaProducerCatalog(): Promise<StaffMongoliaProducer[]> {
  const res = await apiFetch("/mongolia-catalog/producers");
  if (!res.ok) throw new Error(`Unexpected response fetching Mongolia producers: ${res.status}`);
  return res.json();
}

export async function createMongoliaProducer(dto: MongoliaProducerInput): Promise<StaffMongoliaProducer> {
  const res = await apiFetch("/mongolia-catalog/producers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating Mongolia producer: ${res.status}`);
  }
  return res.json();
}

export async function updateMongoliaProducer(id: string, dto: Partial<MongoliaProducerInput>): Promise<StaffMongoliaProducer> {
  const res = await apiFetch(`/mongolia-catalog/producers/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating Mongolia producer: ${res.status}`);
  }
  return res.json();
}

export async function deleteMongoliaProducer(id: string): Promise<void> {
  const res = await apiFetch(`/mongolia-catalog/producers/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting Mongolia producer: ${res.status}`);
}

export async function uploadMongoliaProducerImage(id: string, file: File): Promise<StaffMongoliaProducer> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(`/mongolia-catalog/producers/${id}/image`, { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response uploading Mongolia producer image: ${res.status}`);
  }
  return res.json();
}

export async function deleteMongoliaProducerImage(id: string): Promise<void> {
  const res = await apiFetch(`/mongolia-catalog/producers/${id}/image`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing Mongolia producer image: ${res.status}`);
}

// Photo Archive moderation — no create/upload here, photos are only ever
// member-submitted (see lib/api.ts's submitMongoliaPhoto).
export interface StaffMongoliaPhoto {
  id: string;
  imageUrl: string;
  caption: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  foundingOnly: boolean;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  submittedBy: { firstName: string | null; lastName: string | null; email: string };
}

export interface ReviewMongoliaPhotoInput {
  status: "APPROVED" | "REJECTED";
  foundingOnly?: boolean;
  reviewNote?: string;
}

export async function fetchMongoliaPhotoCatalog(): Promise<StaffMongoliaPhoto[]> {
  const res = await apiFetch("/mongolia-catalog/photos");
  if (!res.ok) throw new Error(`Unexpected response fetching photos: ${res.status}`);
  return res.json();
}

export async function reviewMongoliaPhoto(id: string, dto: ReviewMongoliaPhotoInput): Promise<StaffMongoliaPhoto> {
  const res = await apiFetch(`/mongolia-catalog/photos/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response reviewing photo: ${res.status}`);
  }
  return res.json();
}

export async function deleteMongoliaPhoto(id: string): Promise<void> {
  const res = await apiFetch(`/mongolia-catalog/photos/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting photo: ${res.status}`);
}

// Shopify & Orders admin view (Milestone 5) — Commerce Manager, matching
// its own seeded description ("Shopify and commercial content: products,
// collections, discounts, order view"). Read-only — real order data comes
// from the order-sync webhooks, never written back here.
export interface StaffOrderLineItem {
  productId: string | null;
  title: string;
  variantTitle: string | null;
  quantity: number;
  price: string;
}

export interface StaffOrder {
  id: string;
  orderNumber: string;
  totalAmount: string;
  currency: string;
  status: string;
  orderDate: string;
  lineItems: StaffOrderLineItem[] | null;
  member: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string;
    membershipTier: MembershipTierValue;
    region: RegionValue;
    isFoundingMember: boolean;
  };
}

export async function fetchOrderCatalog(search?: string): Promise<StaffOrder[]> {
  const query = search ? `?search=${encodeURIComponent(search)}` : "";
  const res = await apiFetch(`/order-catalog${query}`);
  if (!res.ok) throw new Error(`Unexpected response fetching orders: ${res.status}`);
  return res.json();
}

// Stories & Knowledge categories (2026-09-25) — a real, growable list, not
// a fixed set: Super Administrator can add to it, every other role only
// selects from what's already here (enforced server-side).
export interface StoryCategory {
  id: string;
  name: string;
}

export async function fetchStoryCategories(): Promise<StoryCategory[]> {
  const res = await apiFetch("/story-categories");
  if (!res.ok) throw new Error(`Unexpected response fetching story categories: ${res.status}`);
  return res.json();
}

export async function createStoryCategory(name: string): Promise<StoryCategory> {
  const res = await apiFetch("/story-categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating story category: ${res.status}`);
  }
  return res.json();
}

// The flexible article structure (2026-09-25 rebuild) — every story is an
// ordered list of typed sections instead of one fixed body/quote shape.
// Which fields are meaningful depends on `type`: TEXT uses `text`, IMAGE
// uses `imageUrl`, IMAGE_GALLERY uses `galleryImageUrls`, QUOTE uses
// `quoteText`/`quoteAttribution`.
export type StorySectionType = "TEXT" | "IMAGE" | "IMAGE_GALLERY" | "QUOTE";

export interface StorySection {
  id?: string;
  order: number;
  type: StorySectionType;
  text?: string | null;
  imageUrl?: string | null;
  galleryImageUrls?: string[];
  quoteText?: string | null;
  quoteAttribution?: string | null;
}

export type StoryStatusValue = "DRAFT" | "PUBLISHED";

export interface StaffStory {
  id: string;
  title: string;
  heroImageUrl: string | null;
  category: StoryCategory;
  designerName: string | null;
  tiers: MembershipTierValue[];
  status: StoryStatusValue;
  featured: boolean;
  sortOrder: number;
  createdAt: string;
  sections: StorySection[];
}

export interface StoryInput {
  title: string;
  categoryId: string;
  designerName?: string;
  tiers: MembershipTierValue[];
  status?: StoryStatusValue;
  featured?: boolean;
  sortOrder?: number;
  sections: StorySection[];
}

export async function fetchStoryCatalog(): Promise<StaffStory[]> {
  const res = await apiFetch("/story-catalog");
  if (!res.ok) throw new Error(`Unexpected response fetching stories: ${res.status}`);
  return res.json();
}

export async function createStory(dto: StoryInput): Promise<StaffStory> {
  const res = await apiFetch("/story-catalog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating story: ${res.status}`);
  }
  return res.json();
}

export async function updateStory(id: string, dto: Partial<StoryInput>): Promise<StaffStory> {
  const res = await apiFetch(`/story-catalog/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating story: ${res.status}`);
  }
  return res.json();
}

export async function deleteStory(id: string): Promise<void> {
  const res = await apiFetch(`/story-catalog/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting story: ${res.status}`);
}

export async function uploadStoryImage(id: string, file: File): Promise<StaffStory> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(`/story-catalog/${id}/image`, { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response uploading story image: ${res.status}`);
  }
  return res.json();
}

export async function deleteStoryImage(id: string): Promise<void> {
  const res = await apiFetch(`/story-catalog/${id}/image`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response removing story image: ${res.status}`);
}

// Generic section-image upload — returns just a URL, not tied to a story or
// section id (sections don't have a stable id until the story itself is
// saved). Reused for both IMAGE and IMAGE_GALLERY sections.
export async function uploadStorySectionImage(file: File): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch("/story-catalog/section-image", { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response uploading section image: ${res.status}`);
  }
  return res.json();
}

// One fixed row per tier — staff can only update the existing 4 (see
// schema.prisma's comment on MembershipLevel). No "access" field: which
// areas each tier can reach stays fixed, code-defined logic (web/lib/access.ts),
// not admin-editable — see the staff page for the read-only summary shown
// alongside these editable fields.
export interface StaffMembershipLevel {
  id: string;
  tier: MembershipTierValue;
  displayName: string;
  priceEur: string | null;
  priceUsd: string | null;
  periodLabel: string | null;
  benefits: string | null;
  updatedAt: string;
}

export interface MembershipLevelInput {
  displayName?: string;
  priceEur?: number;
  priceUsd?: number;
  periodLabel?: string;
  benefits?: string;
}

export async function fetchMembershipLevelCatalog(): Promise<StaffMembershipLevel[]> {
  const res = await apiFetch("/membership-level-catalog");
  if (!res.ok) throw new Error(`Unexpected response fetching membership levels: ${res.status}`);
  return res.json();
}

export async function updateMembershipLevel(
  tier: MembershipTierValue,
  dto: MembershipLevelInput,
): Promise<StaffMembershipLevel> {
  const res = await apiFetch(`/membership-level-catalog/${tier}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating membership level: ${res.status}`);
  }
  return res.json();
}

// Communication / newsletter campaigns — real drafting/audience-targeting
// only, no send here: a "Ready to send" campaign can be created as a draft in
// Mailchimp (2026-10-24), and sending happens in Mailchimp.
export type NewsletterCampaignStatusValue = "DRAFT" | "READY_TO_SEND";

export interface StaffNewsletterCampaign {
  id: string;
  subject: string;
  body: string | null;
  audienceTiers: MembershipTierValue[];
  audienceRegions: RegionValue[];
  scheduledFor: string | null;
  status: NewsletterCampaignStatusValue;
  // Set once the campaign has been created as a draft in Mailchimp.
  mailchimpCampaignId: string | null;
  mailchimpSyncedAt: string | null;
  mailchimpEditUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NewsletterCampaignInput {
  subject: string;
  body?: string;
  audienceTiers: MembershipTierValue[];
  audienceRegions?: RegionValue[];
  scheduledFor?: string;
  status?: NewsletterCampaignStatusValue;
}

export async function fetchNewsletterCampaigns(): Promise<StaffNewsletterCampaign[]> {
  const res = await apiFetch("/newsletter-campaigns");
  if (!res.ok) throw new Error(`Unexpected response fetching newsletter campaigns: ${res.status}`);
  return res.json();
}

export async function createNewsletterCampaign(dto: NewsletterCampaignInput): Promise<StaffNewsletterCampaign> {
  const res = await apiFetch("/newsletter-campaigns", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating newsletter campaign: ${res.status}`);
  }
  return res.json();
}

export async function updateNewsletterCampaign(
  id: string,
  dto: Partial<NewsletterCampaignInput>,
): Promise<StaffNewsletterCampaign> {
  const res = await apiFetch(`/newsletter-campaigns/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response updating newsletter campaign: ${res.status}`);
  }
  return res.json();
}

// Creates the campaign as a draft in Mailchimp, or updates the draft made earlier.
export async function saveNewsletterCampaignToMailchimp(id: string): Promise<StaffNewsletterCampaign> {
  const res = await apiFetch(`/newsletter-campaigns/${id}/mailchimp`, { method: "POST" });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `Unexpected response creating the Mailchimp draft: ${res.status}`);
  }
  return res.json();
}

export async function deleteNewsletterCampaign(id: string): Promise<void> {
  const res = await apiFetch(`/newsletter-campaigns/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Unexpected response deleting newsletter campaign: ${res.status}`);
}
