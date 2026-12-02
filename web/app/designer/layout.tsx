"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  ClipboardCheck,
  Factory,
  Layers,
  LayoutDashboard,
  Lock,
  Menu,
  MessageSquare,
  Palette,
  PenTool,
  Scissors,
  Store,
  SwatchBook,
  TrendingUp,
  User,
  Wallet,
} from "lucide-react";
import { EmailCodeSignIn } from "@/components/email-code-sign-in";
import DccPortalSidebar, { type PortalNavItem } from "@/components/dcc-portal-sidebar";
import { DesignerProvider } from "@/contexts/designer-context";
import {
  fetchCurrentDesigner,
  isApprovedDesigner,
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

// Level 1 – Application & Approval: open to every signed-in applicant.
const LEVEL_1: PortalNavItem[] = [
  { href: "/designer/application", label: "Application status", icon: ClipboardCheck },
  { href: "/designer/profile", label: "My profile", icon: User },
];

// Level 2 – Designer Workspace, from the client's own Designer Hub mockup
// (mockups/3.2-1 Designer HUB.png, translated). Only My designs is built.
const LEVEL_2: PortalNavItem[] = [
  { label: "Overview", icon: LayoutDashboard },
  { href: "/designer/designs", matchPrefix: "/designer/designs", label: "My designs", icon: PenTool },
  { label: "My collections", icon: Layers },
  { label: "Samples & Production", icon: Scissors },
  { label: "Material library", icon: SwatchBook },
  { label: "Colour library", icon: Palette },
  { label: "Producer match", icon: Factory },
  { label: "Sales channels", icon: Store },
  { label: "Messages", icon: MessageSquare },
  { label: "Payments & Royalty", icon: Wallet },
  { label: "Learning centre", icon: BookOpen },
  { label: "Market insights", icon: TrendingUp },
];

// DCC Designer Hub. Designers and applicants sign in with an emailed code;
// without a session the sign-in shows in place of the page. The application
// form (/designer/apply) is public and skips all of this.
export default function DesignerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/designer/apply") return <>{children}</>;
  return <SignedInHub>{children}</SignedInHub>;
}

function SignedInHub({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [status, setStatus] = useState<Status>({ state: "loading" });
  const [menuOpen, setMenuOpen] = useState(false);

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
        footer={
          <p className="text-center text-sm text-cashmere-text-muted">
            Not a DCC designer yet?{" "}
            <Link href="/designer/apply" className="text-cashmere-accent-dark underline underline-offset-2">
              Apply to join DCC
            </Link>
          </p>
        }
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

  const approved = isApprovedDesigner(status.designer);
  // Level 2 pages: the API refuses them too until approval; this just shows
  // a clear message instead of an error.
  const lockedPage = !approved && pathname.startsWith("/designer/designs");

  return (
    <DesignerProvider designer={status.designer} onDesignerChange={(designer) => setStatus({ state: "ready", designer })}>
      <div className="flex min-h-screen bg-cashmere-bg md:h-screen">
        <DccPortalSidebar
          portalName="Designer Hub"
          homeHref="/designer"
          workspaceLabel="Designer Workspace"
          level1={LEVEL_1}
          level2={LEVEL_2}
          approved={approved}
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          onSignOut={signOut}
        />
        <div className="flex min-w-0 flex-1 flex-col md:overflow-y-auto">
          <header className="flex items-center justify-between gap-3 border-b border-cashmere-border bg-white px-4 py-3 sm:px-8">
            <button type="button" onClick={() => setMenuOpen(true)} className="text-cashmere-text md:hidden" aria-label="Open menu">
              <Menu size={22} strokeWidth={1.75} />
            </button>
            <p className="ml-auto truncate text-sm text-cashmere-text-muted">
              <span className="font-medium text-cashmere-text">{status.designer.studioName ?? status.designer.name}</span> ·{" "}
              {status.designer.email}
            </p>
          </header>
          <main className="w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
            {lockedPage ? (
              <div className="flex max-w-xl gap-3 rounded-2xl border border-cashmere-border bg-white p-6">
                <Lock size={20} className="mt-0.5 shrink-0 text-cashmere-accent-dark" />
                <div>
                  <p className="font-medium text-cashmere-text">This opens when your application is approved</p>
                  <p className="mt-1 text-sm text-cashmere-text-muted">
                    The Designer Workspace becomes available once DCC Admin has approved your application.{" "}
                    <Link href="/designer/application" className="text-cashmere-accent-dark underline underline-offset-2">
                      See your application status
                    </Link>
                    .
                  </p>
                </div>
              </div>
            ) : (
              children
            )}
          </main>
        </div>
      </div>
    </DesignerProvider>
  );
}
