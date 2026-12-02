import { apiFetch } from "./api";
import type { ApplicationStep } from "@/components/application-steps";

// DCC Producer Portal (2026-11-30): the signed-in producer's own account.
// Separate session from members, staff and designers.

export interface Producer {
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
}

export type ProducerStatus =
  | "APPLIED"
  | "IN_REVIEW"
  | "MEETING"
  | "ASSESSMENT"
  | "AGREEMENT"
  | "ACTIVE"
  | "DECLINED"
  | "SUSPENDED";

// Level 1 steps in order. ACTIVE (approved) is the last one and opens Level 2.
export const PRODUCER_STEPS: ApplicationStep<ProducerStatus>[] = [
  { status: "APPLIED", label: "Submitted", description: "We have received your application." },
  { status: "IN_REVIEW", label: "Initial review", description: "The DCC team is reviewing your application and documents." },
  { status: "MEETING", label: "Meeting", description: "We'll meet to get to know your company." },
  { status: "ASSESSMENT", label: "Factory assessment", description: "We assess capacity, quality, production systems and sustainability." },
  { status: "AGREEMENT", label: "Agreement", description: "We agree the terms of the partnership." },
  { status: "ACTIVE", label: "Approved", description: "You are a DCC Approved Producer and have access to the Producer Workspace." },
];

export const PRODUCER_STATUS_LABEL: Record<ProducerStatus, string> = {
  ...(Object.fromEntries(PRODUCER_STEPS.map((s) => [s.status, s.label])) as Record<ProducerStatus, string>),
  DECLINED: "Declined",
  SUSPENDED: "Suspended",
};

/** Level 2 (the workspace) opens only once DCC Admin has approved the producer. */
export const isApprovedProducer = (p: Pick<Producer, "status">) => p.status === "ACTIVE";

export type ProducerProfileInput = Partial<Omit<Producer, "id" | "email" | "status" | "createdAt">>;

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await apiFetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new Error(message ?? "Something went wrong. Please try again.");
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** The signed-in producer, or null when signed out. */
export async function fetchCurrentProducer(): Promise<Producer | null> {
  const res = await apiFetch("/producer-portal/me");
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Unexpected response checking the Producer Portal session: ${res.status}`);
  return res.json();
}

export const requestProducerCode = (email: string) => send<void>("/auth/producer-email/request", "POST", { email });
export const verifyProducerCode = (email: string, code: string) =>
  send<void>("/auth/producer-email/verify", "POST", { email, code });
export const signOutProducer = () => send<void>("/auth/producer-email/logout", "POST");

export const updateProducerProfile = (input: ProducerProfileInput) =>
  send<Producer>("/producer-portal/me", "PATCH", input);

export type ProducerApplicationInput = ProducerProfileInput & {
  email: string;
  companyName: string;
  acceptPrivacy: boolean;
};

export const applyAsProducer = (input: ProducerApplicationInput) =>
  send<{ email: string; status: ProducerStatus }>("/producer-application", "POST", input);
