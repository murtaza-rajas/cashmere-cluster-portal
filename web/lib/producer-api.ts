import { apiFetch } from "./api";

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
  status: "ACTIVE" | "SUSPENDED";
  createdAt: string;
}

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
