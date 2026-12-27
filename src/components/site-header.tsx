"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [["/", "Today"], ["/map", "Map"], ["/reports", "Reports"], ["/alerts", "Alerts"], ["/first-aid", "First aid"]] as const;

export function SiteHeader() {
  const path = usePathname();
  return (
    <header className="wrap flex flex-wrap items-center gap-x-10 gap-y-2 py-6">
      <Link href="/" className="display text-[27px] font-semibold tracking-tight">Heatwave</Link>
      <nav aria-label="Main" className="flex flex-1 flex-wrap gap-x-7">
        {TABS.map(([href, label]) => (
          <Link key={href} href={href} className="tab" aria-current={path === href ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
      <Link href="/alerts" className="button button-line max-sm:hidden" style={{ minHeight: 46 }}>Get heat alerts</Link>
    </header>
  );
}
