"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { EmailCodeSignIn } from "@/components/email-code-sign-in";
import {
  fetchCurrentProducer,
  requestProducerCode,
  signOutProducer,
  verifyProducerCode,
  type Producer,
} from "@/lib/producer-api";
import { ProducerProvider } from "@/contexts/producer-context";

type Status =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "ready"; producer: Producer }
  | { state: "error"; message: string };

// DCC Producer Portal (Phase 1, first step 2026-11-30). Producers sign in
// with an emailed code; without a session the sign-in shows in place of the
// page. For now the portal is the factory profile (page.tsx).
export default function ProducerLayout({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>({ state: "loading" });

  const load = useCallback(() => {
    fetchCurrentProducer()
      .then((producer) => setStatus(producer ? { state: "ready", producer } : { state: "signed-out" }))
      .catch((err: Error) => setStatus({ state: "error", message: err.message }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (status.state === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cashmere-bg">
        <p className="text-cashmere-text-muted">Loading the Producer Portal…</p>
      </div>
    );
  }

  if (status.state === "signed-out") {
    return (
      <EmailCodeSignIn
        title="DCC Producer Portal"
        subtitle="Digital Cashmere Cluster · producer sign-in"
        emailLabel="Email address"
        requestCode={requestProducerCode}
        verifyCode={verifyProducerCode}
        onSignedIn={load}
      />
    );
  }

  if (status.state === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cashmere-bg px-6">
        <p className="text-red-700">Could not load the Producer Portal ({status.message}).</p>
      </div>
    );
  }

  async function signOut() {
    await signOutProducer().catch(() => undefined);
    setStatus({ state: "signed-out" });
  }

  return (
    <ProducerProvider producer={status.producer} onProducerChange={(producer) => setStatus({ state: "ready", producer })}>
    <div className="flex min-h-screen flex-col bg-cashmere-bg">
      <header className="bg-cashmere-navy text-white">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Link href="/producer" className="leading-tight">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">Digital Cashmere Cluster</span>
            <span className="font-serif text-xl">Producer Portal</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <span className="hidden px-3 py-1.5 text-white/75 sm:inline">{status.producer.companyName}</span>
            <button type="button" onClick={signOut} className="rounded-full px-3 py-1.5 text-white/75 hover:text-white">
              Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
    </ProducerProvider>
  );
}
