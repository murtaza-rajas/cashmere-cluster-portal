"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Clock,
  Factory,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  ShieldCheck,
  ShoppingCart,
  Scissors,
  Settings,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useProducer } from "@/contexts/producer-context";
import { isApprovedProducer } from "@/lib/producer-api";

interface NavItem {
  label: string;
  icon: LucideIcon;
  // Only items with a page have an href; the rest are planned features.
  href?: string;
}

// Level 1 – Application & Approval: open to every signed-in applicant.
const LEVEL_1: NavItem[] = [
  { href: "/producer", label: "Application status", icon: ClipboardCheck },
  { href: "/producer/profile", label: "Company profile", icon: Building2 },
];

// Level 2 – Producer Workspace, from the client's own Producer Portal mockup
// (mockups/2.2-4 Producer portal.png). The menu is permanent across the DCC
// platform (client, 2026-12-01): every item shows from the start, locked at
// Level 1, and "Coming soon" at Level 2 until it's built.
const LEVEL_2: NavItem[] = [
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

const itemClass = "flex items-center gap-3 rounded-lg px-3 py-2 text-sm";

export default function ProducerSidebar({
  open,
  onClose,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
}) {
  const pathname = usePathname();
  const { producer } = useProducer();
  const approved = isApprovedProducer(producer);

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 shrink-0 flex-col bg-cashmere-navy text-white transition-transform duration-200 ease-in-out md:static md:z-auto md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="flex items-start justify-between px-2 pb-6">
            <Link href="/producer" onClick={onClose} className="leading-tight">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
                Digital Cashmere Cluster
              </span>
              <span className="font-serif text-xl">Producer Portal</span>
            </Link>
            <button onClick={onClose} className="text-white/70 md:hidden" aria-label="Close menu">
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>

          <p className="mb-4 ml-2 w-fit rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide">
            {approved ? "Level 2 · Workspace" : "Level 1 · Application"}
          </p>

          <nav className="flex flex-col gap-1">
            {LEVEL_1.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={label}
                  href={href!}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                  className={`${itemClass} transition-colors ${active ? "bg-white/15 font-medium" : "text-white/80 hover:bg-white/10"}`}
                >
                  <Icon size={18} strokeWidth={1.75} />
                  {label}
                </Link>
              );
            })}

            <div className="mt-3 border-t border-white/15 pt-3">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">Producer Workspace</p>
              {LEVEL_2.map(({ label, icon: Icon }) => (
                <div
                  key={label}
                  aria-disabled="true"
                  title={approved ? "Coming soon" : "Opens when your application is approved"}
                  className={`${itemClass} cursor-default text-white/50`}
                >
                  <Icon size={18} strokeWidth={1.75} />
                  <span className="flex-1">{label}</span>
                  {approved ? (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/70">Coming soon</span>
                  ) : (
                    <Lock size={13} strokeWidth={2} aria-label="Locked until approved" />
                  )}
                </div>
              ))}
            </div>

            <div className="mt-3 border-t border-white/15 pt-3">
              <button type="button" onClick={onSignOut} className={`${itemClass} w-full text-white/70 hover:text-white`}>
                <LogOut size={18} strokeWidth={1.75} />
                Sign out
              </button>
            </div>
          </nav>
        </div>
        {!approved && (
          <div className="shrink-0 px-4 pb-6">
            <div className="flex gap-2 rounded-lg bg-white/10 p-3 text-xs text-white/80">
              <Clock size={14} className="mt-0.5 shrink-0" />
              The Producer Workspace opens when DCC Admin has approved your application.
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
