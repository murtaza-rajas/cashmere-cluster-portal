"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { EmailCodeSignIn } from "@/components/email-code-sign-in";
import { DesignerProvider } from "@/contexts/designer-context";
import {
  fetchCurrentDesigner,
  requestDesignerCode,
  signOutDesigner,
  verifyDesignerCode,
  type Designer,
} from "@/lib/designer-api";

type Status =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "ready"; designer: Designer }
  | { state: "error"; message: string };

const NAV = [
  { href: "/designer", label: "My designs" },
  { href: "/designer/profile", label: "Profile" },
];

// DCC Designer Hub (Phase 1, 2026-11-30). Designers sign in with an emailed
// code; without a session the sign-in shows in place of the page.
export default function DesignerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [status, setStatus] = useState<Status>({ state: "loading" });

  const load = useCallback(() => {
    fetchCurrentDesigner()
      .then((designer) => setStatus(designer ? { state: "ready", designer } : { state: "signed-out" }))
      .catch((err: Error) => setStatus({ state: "error", message: err.message }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (status.state === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cashmere-bg">
        <p className="text-cashmere-text-muted">Loading the Designer Hub…</p>
      </div>
    );
  }

  if (status.state === "signed-out") {
    return (
      <EmailCodeSignIn
        title="DCC Designer Hub"
        subtitle="Digital Cashmere Cluster · designer sign-in"
        emailLabel="Email address"
        requestCode={requestDesignerCode}
        verifyCode={verifyDesignerCode}
        onSignedIn={load}
      />
    );
  }

  if (status.state === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cashmere-bg px-6">
        <p className="text-red-700">Could not load the Designer Hub ({status.message}).</p>
      </div>
    );
  }

  async function signOut() {
    await signOutDesigner().catch(() => undefined);
    setStatus({ state: "signed-out" });
  }

  return (
    <DesignerProvider designer={status.designer} onDesignerChange={(designer) => setStatus({ state: "ready", designer })}>
      <div className="flex min-h-screen flex-col bg-cashmere-bg">
        <header className="bg-cashmere-navy text-white">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
            <Link href="/designer" className="leading-tight">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
                Digital Cashmere Cluster
              </span>
              <span className="font-serif text-xl">Designer Hub</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              {NAV.map((item) => {
                const active = item.href === "/designer" ? pathname === "/designer" || pathname.startsWith("/designer/designs") : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-3 py-1.5 transition-colors ${active ? "bg-white/15 text-white" : "text-white/75 hover:text-white"}`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <button type="button" onClick={signOut} className="rounded-full px-3 py-1.5 text-white/75 hover:text-white">
                Sign out
              </button>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </DesignerProvider>
  );
}
