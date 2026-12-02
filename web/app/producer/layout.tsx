"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Factory,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  Package,
  Scissors,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Wallet,
} from "lucide-react";
import { EmailCodeSignIn } from "@/components/email-code-sign-in";
import {
  fetchCurrentProducer,
  requestProducerCode,
  signOutProducer,
  verifyProducerCode,
  type Producer,
} from "@/lib/producer-api";
import { ProducerProvider } from "@/contexts/producer-context";
import DccPortalSidebar, { type PortalNavItem } from "@/components/dcc-portal-sidebar";
import { isApprovedProducer } from "@/lib/producer-api";

type Status =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "ready"; producer: Producer }
  | { state: "error"; message: string };

// Level 1 – Application & Approval: open to every signed-in applicant.
const LEVEL_1: PortalNavItem[] = [
  { href: "/producer", label: "Application status", icon: ClipboardCheck },
  { href: "/producer/profile", label: "Company profile", icon: Building2 },
];

// Level 2 – Producer Workspace, from the client's own Producer Portal mockup
// (mockups/2.2-4 Producer portal.png). None of these are built yet.
const LEVEL_2: PortalNavItem[] = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Orders", icon: ShoppingCart },
  { label: "Production", icon: Factory },
  { label: "Logistics & Deliveries", icon: Truck },
  { label: "Online Inventory", icon: Package },
  { label: "Quality & Certification", icon: ShieldCheck },
  { label: "Payments & Support", icon: Wallet },
  { label: "Media & Content", icon: ImageIcon },
  { label: "Samples", icon: Scissors },
  { label: "Documents", icon: FileText },
  { label: "Meetings", icon: CalendarDays },
  { label: "Reports & Analytics", icon: BarChart3 },
  { label: "Settings", icon: Settings },
];

// DCC Producer Portal. Producers and applicants sign in with an emailed
// code; without a session the sign-in shows in place of the page. The
// application form (/producer/apply) is public and skips all of this.
export default function ProducerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/producer/apply") return <>{children}</>;
  return <SignedInPortal>{children}</SignedInPortal>;
}

function SignedInPortal({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>({ state: "loading" });
  const [menuOpen, setMenuOpen] = useState(false);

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
        footer={
          <p className="text-center text-sm text-cashmere-text-muted">
            Not a DCC producer yet?{" "}
            <Link href="/producer/apply" className="text-cashmere-accent-dark underline underline-offset-2">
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
      <div className="flex min-h-screen bg-cashmere-bg md:h-screen">
        <DccPortalSidebar
          portalName="Producer Portal"
          homeHref="/producer"
          workspaceLabel="Producer Workspace"
          level1={LEVEL_1}
          level2={LEVEL_2}
          approved={isApprovedProducer(status.producer)}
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
              <span className="font-medium text-cashmere-text">{status.producer.companyName}</span> · {status.producer.email}
            </p>
          </header>
          <main className="w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
        </div>
      </div>
    </ProducerProvider>
  );
}
