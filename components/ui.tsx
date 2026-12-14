"use client";
import Link from "next/link";
import { useState } from "react";
import { Star } from "lucide-react";
import { photoUrl, supabase } from "@/lib/supabase";
import { BADGES, message, place, showDate } from "@/lib/data";
import type { Course, Person } from "@/lib/types";

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function Avatar({ person, size = 40 }: { person: Person; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (person.avatar_path) return <img className="avatar" style={style} src={photoUrl(person.avatar_path)} alt="" />;
  const initials = person.display_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return <span className={`avatar ink${hash(person.id) % 4}`} style={style} aria-hidden>{initials}</span>;
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} className={n <= Math.round(value) ? "full" : ""} />)}
    </span>
  );
}

/** A simple drawn golf hole, unique to each course, used when a round has no photo. */
export function CourseArt({ id }: { id: string }) {
  const h = hash(id);
  const x = 250 + (h % 90), bend = 40 + ((h >> 4) % 150), pond = 60 + ((h >> 9) % 120), tone = h % 3;
  const [sky, far, near, fair] = [
    ["#cfe3ea", "#7fa58a", "#2f6b46", "#79b06a"],
    ["#f3d9b5", "#b49a63", "#4b6b3a", "#9db761"],
    ["#d5dcec", "#7d93a0", "#2b5d57", "#6fa77d"],
  ][tone];
  return (
    <svg className="art" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="400" height="200" fill={sky} />
      <circle cx={pond + 40} cy="45" r="18" fill="#fff" opacity=".75" />
      <path d={`M0 ${95 + (h % 20)} Q 90 ${50 + (h % 35)} 200 92 T 400 ${75 + (h % 25)} V200 H0Z`} fill={far} />
      <path d="M0 118 Q 130 88 260 108 T 400 102 V200 H0Z" fill={near} />
      <path d={`M${bend} 200 C ${bend + 20} 160 ${x - 110} 150 ${x - 32} 121 L ${x + 30} 121 C ${x - 20} 152 ${bend + 160} 160 ${bend + 130} 200Z`} fill={fair} />
      <ellipse cx={x} cy="120" rx="46" ry="9" fill="#a9d48c" />
      <ellipse cx={x + 62} cy="130" rx="20" ry="5" fill="#f0dfb0" />
      <path d={`M${x} 120 V64`} stroke="#fff" strokeWidth="2.5" />
      <path d={`M${x} 64 l26 9 l-26 9Z`} fill="#e04e2a" />
    </svg>
  );
}

export function Stamp({ course, date }: { course: Pick<Course, "id" | "name" | "city" | "state">; date: string }) {
  const h = hash(course.id);
  return (
    <div className={`stamp ink${h % 4} shape${(h >> 3) % 3}`} style={{ rotate: `${(h % 9) - 4}deg` }}>
      <small>{place(course)}</small>
      <strong>{course.name}</strong>
      <small>{showDate(date)}</small>
    </div>
  );
}

export function BadgeGrid({ earned }: { earned: string[] }) {
  return (
    <ul className="badges">
      {BADGES.map((b) => {
        const got = earned.includes(b.id);
        return (
          <li key={b.id} className={got ? "got" : ""}>
            <span className="medal" aria-hidden>{b.mark}</span>
            <strong>{b.name}</strong>
            <small>{got ? "Earned" : b.how}</small>
          </li>
        );
      })}
    </ul>
  );
}

export function FollowButton({ me, them, following, onChange }: { me: string; them: string; following: boolean; onChange: (now: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    setBusy(true);
    setError("");
    const t = supabase.from("follows");
    const { error } = following
      ? await t.delete().eq("follower_id", me).eq("following_id", them)
      : await t.insert({ following_id: them });
    setBusy(false);
    if (error) setError(message(error));
    else onChange(!following);
  }
  return (
    <span>
      <button className={`btn small ${following ? "quiet" : ""}`} disabled={busy} onClick={toggle}>{following ? "Following" : "Follow"}</button>
      <ErrorNote text={error} />
    </span>
  );
}

export function PersonRow({ person, note, children }: { person: Person; note?: string | null; children?: React.ReactNode }) {
  return (
    <div className="row">
      <Link href={`/golfer/${person.id}`} className="row-main">
        <Avatar person={person} />
        <span><strong>{person.display_name}</strong>{note && <small>{note}</small>}</span>
      </Link>
      {children}
    </div>
  );
}

export const ErrorNote = ({ text }: { text: string }) => (text ? <p className="error" role="alert">{text}</p> : null);
