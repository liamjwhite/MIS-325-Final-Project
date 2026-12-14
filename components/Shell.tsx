"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BookMarked, Bookmark, House, Plus, Search, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useSession } from "./Session";
import { Avatar } from "./ui";

const TABS = [
  { href: "/", label: "Feed", icon: House },
  { href: "/courses", label: "Courses", icon: Search },
  { href: "/log", label: "Log", icon: Plus },
  { href: "/passport", label: "Passport", icon: BookMarked },
  { href: "/bucket", label: "Bucket List", icon: Bookmark },
];

export function Shell({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useSession();
  const path = usePathname();
  const [pending, setPending] = useState(0);
  const isPublic = path === "/" || path === "/login";

  useEffect(() => {
    if (!user) return setPending(0);
    const load = () =>
      supabase.from("invites").select("id", { count: "exact", head: true }).eq("to_user", user.id).eq("status", "pending")
        .then(({ count }) => setPending(count ?? 0));
    load();
    window.addEventListener("invites-changed", load);
    return () => window.removeEventListener("invites-changed", load);
  }, [user, path]);

  const active = (href: string) =>
    href === "/" ? path === "/" : href === "/passport" ? path === "/passport" || path === `/golfer/${user?.id}`
      : href === "/courses" ? path.startsWith("/course") : path.startsWith(href);

  return (
    <div className="app">
      <header className="top">
        <Link href="/" className="wordmark">Links<span>Log</span></Link>
        {user ? (
          <div className="top-links">
            <Link href="/golfers" className="icon-btn" aria-label="Find golfers"><Users size={22} /></Link>
            {profile && <Link href="/passport" className="me" aria-label="Your profile" title="Your profile"><Avatar person={profile} size={34} /></Link>}
          </div>
        ) : (
          !loading && path !== "/login" && <Link href="/login" className="btn small quiet">Sign in</Link>
        )}
      </header>
      <main>
        {loading ? <p className="muted center pad">Loading…</p> : user || isPublic ? children : (
          <div className="empty">
            <h1>Sign in to keep going</h1>
            <p>This page is for LinksLog members.</p>
            <Link href="/login" className="btn">Sign in</Link>
          </div>
        )}
      </main>
      <footer className="foot">
        <strong>Made for MIS325</strong>
        <span>
          Course data © <a href="https://opengolfapi.org/attribution" target="_blank" rel="noreferrer">OpenStreetMap contributors via OpenGolfAPI</a>
        </span>
      </footer>
      {user && (
        <nav className="tabs" aria-label="Main">
          {TABS.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`${href === "/log" ? "log" : ""} ${active(href) ? "on" : ""}`} aria-current={active(href) ? "page" : undefined}>
              <i><Icon size={22} />{href === "/bucket" && pending > 0 && <b aria-label={`${pending} pending invites`}>{pending}</b>}</i>
              {label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
