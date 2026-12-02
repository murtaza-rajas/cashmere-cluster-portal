"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, Lock, LogOut, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface PortalNavItem {
  label: string;
  icon: LucideIcon;
  // Items with an href have a page; the rest are planned features.
  href?: string;
  // Also active on these sub-paths (e.g. a design's own page).
  matchPrefix?: string;
}

// The permanent left-hand menu shared by the DCC portals (Producer Portal,
// Designer Hub), so the menu is the same across the platform (client,
// 2026-12-01). Every item shows from the start: Level 1 items are always
// open; Level 2 items are locked until DCC Admin approves the account, and
// once approved, items without a page yet show "Coming soon".
export default function DccPortalSidebar({
  portalName,
  homeHref,
  workspaceLabel,
  level1,
  level2,
  approved,
  open,
  onClose,
  onSignOut,
}: {
  portalName: string;
  homeHref: string;
  workspaceLabel: string;
  level1: PortalNavItem[];
  level2: PortalNavItem[];
  approved: boolean;
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
}) {
  const pathname = usePathname();
  const itemClass = "flex items-center gap-3 rounded-lg px-3 py-2 text-sm";
  const isActive = (item: PortalNavItem) =>
    pathname === item.href || (item.matchPrefix !== undefined && pathname.startsWith(item.matchPrefix));

  const link = (item: PortalNavItem) => {
    const Icon = item.icon;
    const active = isActive(item);
    return (
      <Link
        key={item.label}
        href={item.href!}
        onClick={onClose}
        aria-current={active ? "page" : undefined}
        className={`${itemClass} transition-colors ${active ? "bg-white/15 font-medium" : "text-white/80 hover:bg-white/10"}`}
      >
        <Icon size={18} strokeWidth={1.75} />
        {item.label}
      </Link>
    );
  };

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
            <Link href={homeHref} onClick={onClose} className="leading-tight">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
                Digital Cashmere Cluster
              </span>
              <span className="font-serif text-xl">{portalName}</span>
            </Link>
            <button onClick={onClose} className="text-white/70 md:hidden" aria-label="Close menu">
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>

          <p className="mb-4 ml-2 w-fit rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide">
            {approved ? "Level 2 · Workspace" : "Level 1 · Application"}
          </p>

          <nav className="flex flex-col gap-1">
            {level1.map(link)}

            <div className="mt-3 flex flex-col gap-1 border-t border-white/15 pt-3">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">{workspaceLabel}</p>
              {level2.map((item) => {
                if (approved && item.href) return link(item);
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    aria-disabled="true"
                    title={approved ? "Coming soon" : "Opens when your application is approved"}
                    className={`${itemClass} cursor-default text-white/50`}
                  >
                    <Icon size={18} strokeWidth={1.75} />
                    <span className="flex-1">{item.label}</span>
                    {approved ? (
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/70">
                        Coming soon
                      </span>
                    ) : (
                      <Lock size={13} strokeWidth={2} aria-label="Locked until approved" />
                    )}
                  </div>
                );
              })}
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
              The {workspaceLabel} opens when DCC Admin has approved your application.
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
