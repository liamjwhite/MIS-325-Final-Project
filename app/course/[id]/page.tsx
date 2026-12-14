"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import CourseMap from "@/components/CourseMap";
import { LogCard } from "@/components/LogCard";
import { useSession } from "@/components/Session";
import { Avatar, ErrorNote, Stars } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { daysAgo, followingIds, LOG_SELECT, message, place, TAG_DAYS } from "@/lib/data";
import type { Course, Log, Person } from "@/lib/types";

export default function CoursePage() {
  const { id } = useParams<{ id: string }>();
  const me = useSession().user!.id;
  const [course, setCourse] = useState<Course | null | undefined>();
  const [logs, setLogs] = useState<Log[]>([]);
  const [friends, setFriends] = useState<string[]>([]);
  const [wanting, setWanting] = useState<Person[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [c, l, b, f] = await Promise.all([
          supabase.from("courses").select("*").eq("id", id).maybeSingle(),
          supabase.from("logs").select(LOG_SELECT).eq("course_id", id).order("played_on", { ascending: false }),
          supabase.from("bucket_list").select("user_id, person:profiles!bucket_list_user_id_fkey(id, display_name, avatar_path)").eq("course_id", id),
          followingIds(me),
        ]);
        const failed = c.error || l.error || b.error;
        if (failed) throw failed;
        const rows = l.data as unknown as Log[];
        const savers = b.data as unknown as { user_id: string; person: Person }[];
        setFriends(f);
        // Friends' rounds come first; each group stays newest first.
        setLogs([...rows.filter((r) => f.includes(r.user_id)), ...rows.filter((r) => !f.includes(r.user_id))]);
        setSaved(savers.some((s) => s.user_id === me));
        setWanting(savers.filter((s) => f.includes(s.user_id)).map((s) => s.person));
        setCourse(c.data as Course | null);
      } catch (e) {
        setError(message(e));
      }
    })();
  }, [id, me]);

  async function toggleSave() {
    setBusy(true);
    setError("");
    const t = supabase.from("bucket_list");
    const { error } = saved ? await t.delete().eq("user_id", me).eq("course_id", id) : await t.insert({ course_id: id });
    if (error) setError(message(error));
    else setSaved(!saved);
    setBusy(false);
  }

  if (course === null) return <div className="empty"><h1>Course not found</h1><Link href="/courses" className="btn">Search courses</Link></div>;
  if (!course) return error ? <ErrorNote text={error} /> : <p className="muted">Loading course…</p>;

  const average = logs.length ? logs.reduce((s, l) => s + l.rating, 0) / logs.length : 0;
  const cutoff = daysAgo(TAG_DAYS);
  const tags: Record<string, number> = {};
  logs.filter((l) => l.played_on >= cutoff).forEach((l) => l.tags.forEach((t) => (tags[t] = (tags[t] ?? 0) + 1)));
  const played = [...new Map(logs.filter((l) => friends.includes(l.user_id)).map((l) => [l.user_id, l.author])).values()];

  return (
    <>
      <h1>{course.name}</h1>
      <p className="muted">{[place(course), course.par && `Par ${course.par}`, course.type].filter(Boolean).join(" · ")}</p>
      {logs.length > 0 ? (
        <p className="rating"><b>{average.toFixed(1)}</b><Stars value={average} size={20} /><span className="muted">{logs.length} {logs.length === 1 ? "round" : "rounds"} logged</span></p>
      ) : <p>No one has logged this course yet. You could be first.</p>}
      <div className="button-row">
        <Link href={`/log?course=${course.id}`} className="btn">Log a round</Link>
        <button className="btn quiet" onClick={toggleSave} disabled={busy} aria-pressed={saved}>
          {saved ? <><BookmarkCheck size={18} /> On your Bucket List</> : <><Bookmark size={18} /> Add to Bucket List</>}
        </button>
      </div>
      <ErrorNote text={error} />
      {wanting.length > 0 && (
        <Link href="/bucket" className="match">
          <span className="faces">{wanting.slice(0, 3).map((p) => <Avatar key={p.id} person={p} size={32} />)}</span>
          <span><strong>{wanting.length} {wanting.length === 1 ? "friend wants" : "friends want"} to play here</strong>{saved ? "Send a Let’s Play invite" : "Add it to your Bucket List to match up"}</span>
        </Link>
      )}
      <CourseMap courses={[course]} height={200} />
      <h2 className="section">Playing right now</h2>
      {Object.keys(tags).length ? (
        <div className="tags big">{Object.entries(tags).sort((a, b) => b[1] - a[1]).map(([t, n]) => <span key={t}>{t}{n > 1 && ` ×${n}`}</span>)}</div>
      ) : <p className="muted">No condition reports yet.</p>}
      <p className="muted small-text">From rounds played in the last {TAG_DAYS} days</p>
      {played.length > 0 && (
        <>
          <h2 className="section">Friends who played it</h2>
          <div className="faces spaced">{played.map((p) => <Link key={p.id} href={`/golfer/${p.id}`}><Avatar person={p} size={44} /><small>{p.display_name.split(" ")[0]}</small></Link>)}</div>
        </>
      )}
      {logs.length > 0 && <h2 className="section">Rounds{played.length > 0 && ", friends first"}</h2>}
      {logs.map((l) => <LogCard key={l.id} log={l} me={me} />)}
    </>
  );
}
