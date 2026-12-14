"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LocateFixed, Star } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { message, nearbyCourses, place, recommendedCourses, type CoursePick, type Point } from "@/lib/data";
import type { Course } from "@/lib/types";
import { useSession } from "./Session";
import { CourseArt, ErrorNote } from "./ui";

function Tile({ course, note, rating }: { course: Course; note: string; rating?: number }) {
  return (
    <Link href={`/course/${course.id}`} className="tile">
      <CourseArt id={course.id} />
      <span>
        <strong>{course.name}</strong>
        <small>{place(course)}</small>
        <small className="why">{rating != null && <><Star size={13} className="full" /> {rating.toFixed(1)} · </>}{note}</small>
      </span>
    </Link>
  );
}

export function Discover() {
  const { user, profile } = useSession();
  const me = user!.id;
  const homeId = profile?.home_course_id;
  const [home, setHome] = useState<(Point & { name: string }) | null>(null);
  const [here, setHere] = useState<Point | null>(null);
  const [near, setNear] = useState<(Course & { miles: number })[] | null>(null);
  const [picks, setPicks] = useState<CoursePick[] | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!homeId) return setHome(null);
    supabase.from("courses").select("name, latitude, longitude").eq("id", homeId).maybeSingle().then(({ data }) => setHome(data));
  }, [homeId]);

  const at = here ?? home;
  useEffect(() => {
    let stale = false;
    recommendedCourses(me, at).then((p) => !stale && setPicks(p)).catch((e) => !stale && setError(message(e)));
    if (at) nearbyCourses(at).then((c) => !stale && setNear(c.slice(0, 10))).catch((e) => !stale && setError(message(e)));
    return () => { stale = true; };
  }, [me, at]);

  function locate() {
    if (!navigator.geolocation) return setError("This browser can’t share your location. Set a home course instead.");
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (p) => { setHere({ latitude: p.coords.latitude, longitude: p.coords.longitude }); setLocating(false); },
      () => { setError("Your location wasn’t available. Set a home course in your profile instead."); setLocating(false); },
      { timeout: 10000, maximumAge: 600000 },
    );
  }

  return (
    <>
      <ErrorNote text={error} />
      <section className="discover">
        <div className="title-line">
          <h2 className="section">Near you</h2>
          <button className="link locate" onClick={locate} disabled={locating}><LocateFixed size={16} /> {locating ? "Locating…" : "Use my location"}</button>
        </div>
        {at ? (
          <>
            <p className="muted small-text">{here ? "Within 40 miles of you" : `Within 40 miles of ${home!.name}`}</p>
            {near === null ? <p className="muted">Finding courses…</p> : near.length ? (
              <div className="tiles">{near.map((c) => <Tile key={c.id} course={c} note={`${c.miles < 1 ? "Less than 1" : Math.round(c.miles)} mi${c.par ? ` · Par ${c.par}` : ""}`} />)}</div>
            ) : <p className="muted">No courses found within 40 miles.</p>}
          </>
        ) : <p className="muted">Share your location or <Link href="/settings">set a home course</Link> to see what’s close.</p>}
      </section>
      {picks && picks.length > 0 && (
        <section className="discover">
          <h2 className="section">Recommended for you</h2>
          <div className="tiles">{picks.map((p) => <Tile key={p.course.id} course={p.course} note={p.reason} rating={p.average} />)}</div>
        </section>
      )}
    </>
  );
}
