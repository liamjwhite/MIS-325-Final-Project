"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/Session";
import { Discover } from "@/components/Discover";
import { LogCard } from "@/components/LogCard";
import { CourseArt, ErrorNote, FollowButton, PersonRow, Stamp } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { followingIds, LOG_SELECT, message } from "@/lib/data";
import type { Log, Profile } from "@/lib/types";

const PAGE = 10;

export default function Home() {
  const { user, loading } = useSession();
  if (loading) return null;
  return user ? <Feed me={user.id} /> : <Landing />;
}

function Landing() {
  return (
    <div className="landing">
      <div className="hero">
        <CourseArt id="linkslog" />
        <h1>Every course you play, stamped and saved.</h1>
      </div>
      <p className="lead">Log the round, not just the score. Keep a passport of your courses, see what friends think, and find out who wants to play the same places.</p>
      <div className="button-row">
        <Link href="/login?new=1" className="btn">Create account</Link>
        <Link href="/login" className="btn quiet">Sign in</Link>
      </div>
      <div className="stamps" aria-label="Example passport stamps">
        <Stamp course={{ id: "ex3", name: "Palouse Ridge", city: "Pullman", state: "WA" }} date="2026-09-12" />
        <Stamp course={{ id: "ex1", name: "Bandon Dunes", city: "Bandon", state: "OR" }} date="2026-07-03" />
        <Stamp course={{ id: "b", name: "Circling Raven", city: "Worley", state: "ID" }} date="2026-08-21" />
      </div>
    </div>
  );
}

function Feed({ me }: { me: string }) {
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const [people, setPeople] = useState<Profile[]>([]);
  const [error, setError] = useState("");

  const page = useCallback(async (who: string[], from: number) => {
    const { data, error } = await supabase.from("logs").select(LOG_SELECT).in("user_id", who)
      .order("created_at", { ascending: false }).order("id").range(from, from + PAGE);
    if (error) throw error;
    setMore(data.length > PAGE);
    return data.slice(0, PAGE) as unknown as Log[];
  }, []);

  const load = useCallback(async () => {
    try {
      const following = await followingIds(me);
      const who = [...following, me];
      setIds(who);
      setLogs(await page(who, 0));
      const { data } = await supabase.from("profiles").select("*").not("id", "in", `(${who.join()})`).order("created_at").limit(5);
      setPeople((data ?? []) as Profile[]);
    } catch (e) {
      setError(message(e));
    }
  }, [me, page]);
  useEffect(() => void load(), [load]);

  async function loadMore() {
    try {
      const next = await page(ids, logs!.length);
      setLogs([...logs!, ...next.filter((n) => !logs!.some((l) => l.id === n.id))]);
    } catch (e) {
      setError(message(e));
    }
  }

  const suggestions = people.length > 0 && (
    <section className="panel">
      <h2 className="section">Golfers to follow</h2>
      {people.map((p) => (
        <PersonRow key={p.id} person={p} note={p.bio}>
          <FollowButton me={me} them={p.id} following={false} onChange={load} />
        </PersonRow>
      ))}
    </section>
  );

  return (
    <>
      <h1>Feed</h1>
      <ErrorNote text={error} />
      {!logs && !error && <p className="muted">Loading rounds…</p>}
      {logs?.length === 0 && <p className="lead">Your feed is empty. Follow a few golfers below, or <Link href="/log">log your first course</Link>.</p>}
      {ids.length < 4 && suggestions}
      {logs && logs.length < 3 && <Discover />}
      {logs?.map((l) => <LogCard key={l.id} log={l} me={me} />)}
      {more && <button className="btn quiet wide" onClick={loadMore}>Show more rounds</button>}
      {ids.length >= 4 && suggestions}
    </>
  );
}
