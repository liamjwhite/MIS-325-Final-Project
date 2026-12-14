"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import CourseMap from "./CourseMap";
import { LogCard } from "./LogCard";
import { useSession } from "./Session";
import { Avatar, BadgeGrid, ErrorNote, FollowButton, Stamp } from "./ui";
import { supabase } from "@/lib/supabase";
import { LOG_SELECT, message } from "@/lib/data";
import type { Course, Log, Profile } from "@/lib/types";

export function Passport({ id }: { id: string }) {
  const me = useSession().user!.id;
  const mine = id === me;
  const [profile, setProfile] = useState<Profile | null | undefined>();
  const [logs, setLogs] = useState<Log[]>([]);
  const [badges, setBadges] = useState<string[]>([]);
  const [followers, setFollowers] = useState<string[]>([]);
  const [following, setFollowing] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const [p, l, b, fr, fg] = await Promise.all([
        supabase.from("profiles").select("*, home_course:courses!profiles_home_course_id_fkey(id, name)").eq("id", id).maybeSingle(),
        supabase.from("logs").select(LOG_SELECT).eq("user_id", id).order("played_on", { ascending: false }),
        supabase.from("user_badges").select("badge_id").eq("user_id", id),
        supabase.from("follows").select("follower_id").eq("following_id", id),
        supabase.from("follows").select("following_id").eq("follower_id", id),
      ]);
      const failed = p.error || l.error || b.error || fr.error || fg.error;
      if (failed) return setError(message(failed));
      setLogs(l.data as unknown as Log[]);
      setBadges(b.data!.map((x) => x.badge_id));
      setFollowers(fr.data!.map((x) => x.follower_id));
      setFollowing(fg.data!.length);
      setProfile(p.data as Profile | null);
    })();
  }, [id]);

  if (profile === null) return <div className="empty"><h1>Golfer not found</h1><Link href="/golfers" className="btn">Find golfers</Link></div>;
  if (!profile) return error ? <ErrorNote text={error} /> : <p className="muted">Loading passport…</p>;

  const plays = new Map<string, { course: Course; n: number; first: string }>();
  for (const l of logs) {
    const seen = plays.get(l.course_id);
    plays.set(l.course_id, { course: l.course, n: (seen?.n ?? 0) + 1, first: l.played_on }); // logs run newest to oldest
  }
  const courses = [...plays.values()];
  const states = new Set(courses.map((c) => c.course.state)).size;
  const average = logs.length ? (logs.reduce((s, l) => s + l.rating, 0) / logs.length).toFixed(1) : "–";
  const most = courses.reduce<(typeof courses)[number] | null>((a, b) => (!a || b.n > a.n ? b : a), null);

  return (
    <>
      <section className="passport-head">
        <Avatar person={profile} size={72} />
        <div>
          <h1>{profile.display_name}</h1>
          <p>{followers.length} {followers.length === 1 ? "follower" : "followers"} · {following} following</p>
        </div>
        {mine ? <Link href="/settings" className="btn small quiet">Edit profile</Link> : (
          <FollowButton me={me} them={id} following={followers.includes(me)} onChange={(now) => setFollowers(now ? [...followers, me] : followers.filter((f) => f !== me))} />
        )}
        {profile.bio && <p className="bio">{profile.bio}</p>}
        {(profile.home_course || profile.handicap != null) && (
          <p className="bio small-text">
            {profile.home_course && <>Home course: <Link href={`/course/${profile.home_course.id}`}>{profile.home_course.name}</Link></>}
            {profile.home_course && profile.handicap != null && " · "}
            {profile.handicap != null && `Handicap ${profile.handicap}`}
          </p>
        )}
      </section>
      <ErrorNote text={error} />
      <dl className="stats">
        <div><dd>{courses.length}</dd><dt>{courses.length === 1 ? "Course" : "Courses"}</dt></div>
        <div><dd>{states}</dd><dt>{states === 1 ? "State" : "States"}</dt></div>
        <div><dd>{logs.length}</dd><dt>{logs.length === 1 ? "Round" : "Rounds"}</dt></div>
        <div><dd>{average}</dd><dt>Avg rating</dt></div>
      </dl>
      {most && most.n > 1 && <p className="center">Most played: <Link href={`/course/${most.course.id}`}><strong>{most.course.name}</strong></Link>, {most.n} rounds</p>}
      <CourseMap courses={courses.map((c) => c.course)} />
      <h2 className="section">Stamps</h2>
      {courses.length ? (
        <div className="stamps">{courses.map((c) => <Link key={c.course.id} href={`/course/${c.course.id}`}><Stamp course={c.course} date={c.first} /></Link>)}</div>
      ) : (
        <div className="panel center"><p>{mine ? "Your passport is empty. Log a course to earn your first stamp." : "No stamps yet."}</p>{mine && <Link href="/log" className="btn">Log your first course</Link>}</div>
      )}
      <h2 className="section">Badges</h2>
      <BadgeGrid earned={badges} />
      {logs.length > 0 && <h2 className="section">Rounds</h2>}
      {logs.map((l) => <LogCard key={l.id} log={l} me={me} />)}
      {mine && <button className="link center-block" onClick={() => supabase.auth.signOut()}>Sign out</button>}
    </>
  );
}
