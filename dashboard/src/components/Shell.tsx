"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnalystPanel } from "@/components/AnalystPanel";

const NAV = [
  { href: "/", label: "Global Overview", hint: "Where everyone lives", icon: GlobeIcon },
  { href: "/countries", label: "Countries & Rankings", hint: "Heavyweights and leaders", icon: FlagIcon },
  { href: "/cities-languages", label: "Cities & Languages", hint: "Urban centres and coverage", icon: CityIcon },
  { href: "/continents", label: "Continent Reports", hint: "Rosters and key figures", icon: LayersIcon },
  { href: "/simulator", label: "Population Simulator", hint: "Live change log", icon: PulseIcon },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [analystOpen, setAnalystOpen] = useState(false);

  useEffect(() => setMobileOpen(false), [pathname]);

  const sidebar = (
    <SidebarContent
      pathname={pathname}
      onAnalyst={() => setAnalystOpen(true)}
    />
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[250px] flex-col bg-[#0F172A] text-slate-300 lg:flex">
        {sidebar}
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-[#0F172A] px-4 py-3 text-white lg:hidden">
        <button
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation"
          className="rounded-md p-2 text-slate-300 hover:bg-slate-800"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
          </svg>
        </button>
        <span className="font-semibold tracking-tight">WorldScope Analytics</span>
        <button
          onClick={() => setAnalystOpen(true)}
          className="ml-auto rounded-full bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white"
        >
          Ask Data Analyst
        </button>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 flex w-[250px] max-w-full flex-col bg-[#0F172A] text-slate-300 shadow-xl">
            {sidebar}
          </aside>
        </div>
      )}

      {/* Analytical canvas */}
      <div className="lg:pl-[250px]">
        <main className="mx-auto w-full min-w-0 max-w-full px-4 pb-24 pt-6 sm:px-6 lg:px-8">{children}</main>
        <footer className="border-t border-[#E2E8F0] px-6 py-5 text-center text-xs text-slate-500 lg:pl-[250px]">
          <div className="max-w-full">
            WorldScope Analytics — Global Demographic &amp; Urban Intelligence · Authored by Priyanshu Sawant
          </div>
        </footer>
      </div>

      <AnalystPanel open={analystOpen} onClose={() => setAnalystOpen(false)} />
    </div>
  );
}

function SidebarContent({
  pathname,
  onAnalyst,
}: {
  pathname: string;
  onAnalyst: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col overflow-y-auto">
      {/* Brand */}
      <div className="border-b border-slate-800 px-5 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E40AF]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
            </svg>
          </span>
          <div className="min-w-0">
            <div className="truncate font-semibold tracking-tight text-white">WorldScope Analytics</div>
            <div className="truncate text-[10px] uppercase tracking-wide text-slate-500">
              Global &amp; Urban Intelligence
            </div>
          </div>
        </div>
      </div>

      {/* Dataset health */}
      <div className="border-b border-slate-800 px-5 py-4 text-xs">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Dataset health
        </div>
        <ul className="grid gap-1.5 text-slate-400">
          <li className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 239 Countries
          </li>
          <li className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 4,079 Cities
          </li>
          <li className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 984 Languages
          </li>
        </ul>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Workspaces">
        {NAV.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-200 ${
                active
                  ? "bg-[#1E40AF] font-semibold text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon active={active} />
              <span className="min-w-0">
                <span className="block truncate">{item.label}</span>
                <span className={`block truncate text-[10px] ${active ? "text-blue-200" : "text-slate-500"}`}>
                  {item.hint}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      {/* AI analyst */}
      <div className="border-t border-slate-800 p-3">
        <button
          onClick={onAnalyst}
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg bg-[#1E40AF] px-3 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-[#1e3a8a]"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 3a5 5 0 0 1 5 5c0 2-1 3-1.6 3.8-.9 1.2-1.4 2-1.4 3.2a2 2 0 1 1-4 0c0-1.2-.5-2-1.4-3.2C8 11 7 10 7 8a5 5 0 0 1 5-5Z" />
            <path d="M10 19a2 2 0 0 0 4 0" strokeLinecap="round" />
          </svg>
          Ask Data Analyst
        </button>
      </div>
    </div>
  );
}

/* Inline 16px stroke icons (no emoji, no icon dependency) */
function GlobeIcon({ active }: { active?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
    </svg>
  );
}
function FlagIcon({ active }: { active?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
      <path d="M4 21V4M4 4h13l-2.5 4L17 12H4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function CityIcon({ active }: { active?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
      <path d="M3 21h18M5 21V8l5-3v16M14 21V11l5 2v8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function LayersIcon({ active }: { active?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
      <path d="m12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5" strokeLinejoin="round" />
    </svg>
  );
}
function PulseIcon({ active }: { active?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
      <path d="M3 12h4l2-7 4 14 2-7h6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
