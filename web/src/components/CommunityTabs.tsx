"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Flag, Route as RouteIcon, Users } from "@/components/icons";

const TABS = [
  { href: "/community", label: "Overview", Icon: Users },
  { href: "/community/missions", label: "Missions", Icon: Flag },
  { href: "/community/releases", label: "Release credits", Icon: RouteIcon },
  { href: "/community/announcements", label: "Announcements", Icon: Bell },
];

export default function CommunityTabs() {
  const path = usePathname();
  return (
    <nav className="flex gap-6 overflow-x-auto border-b border-line">
      {TABS.map(({ href, label, Icon }) => {
        const on = href === "/community" ? path === href : path.startsWith(href);
        return <Link key={href} href={href} className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 text-[0.9375rem] font-semibold transition ${on ? "border-blue text-blue" : "border-transparent text-muted hover:text-ink"}`}><Icon size={16} />{label}</Link>;
      })}
    </nav>
  );
}
