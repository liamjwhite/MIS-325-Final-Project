"use client";
import { useEffect, useState } from "react";
import { MapPin, Star } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { message, place, searchCourses, STATES } from "@/lib/data";
import type { Course, Stats } from "@/lib/types";
import { ErrorNote } from "./ui";

export function CourseSearch({ onPick, idleContent }: { onPick: (c: Course) => void; idleContent?: React.ReactNode }) {
  const [text, setText] = useState("");
  const [state, setState] = useState("");
  const [results, setResults] = useState<Course[] | null>(null);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const idle = text.trim().length < 2 && !state;

  useEffect(() => {
    let stale = false;
    setError("");
    setNotice("");
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        if (idle) {
          // Nothing typed yet: show the courses golfers are logging most.
          const { data, error } = await supabase.from("course_stats").select("*").order("log_count", { ascending: false }).limit(8);
          if (error) throw error;
          const { data: rows, error: e2 } = await supabase.from("courses").select("*").in("id", data.map((s) => s.course_id));
          if (e2) throw e2;
          if (stale) return;
          setStats(Object.fromEntries(data.map((s) => [s.course_id, s])));
          setResults(data.flatMap((s) => rows.find((c) => c.id === s.course_id) ?? []) as Course[]);
        } else {
          const found = await searchCourses(text, state);
          const { data } = await supabase.from("course_stats").select("*").in("course_id", found.courses.map((c) => c.id));
          if (stale) return;
          setResults(found.courses);
          setNotice(found.notice ?? "");
          setStats(Object.fromEntries((data ?? []).map((s) => [s.course_id, s])));
        }
      } catch (e) {
        if (!stale) setError(message(e));
      } finally {
        if (!stale) setBusy(false);
      }
    }, idle ? 0 : 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text, state, idle]);

  return (
    <div className="course-search">
      <div className="search">
        <input type="search" aria-label="Course name or city" placeholder="Course name or city" value={text} onChange={(e) => setText(e.target.value)} />
        <select aria-label="State" value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">All states</option>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <ErrorNote text={error} />
      {notice && <p className="muted">{notice}</p>}
      {idle && idleContent}
      <h2 className="section" aria-live="polite">{busy ? "Searching…" : idle ? "Most logged on LinksLog" : `${results?.length === 40 ? "First 40" : results?.length ?? 0} courses found`}</h2>
      {!busy && !idle && results?.length === 0 && (
        <p className="muted">No match. {state ? "Try a shorter name." : "To search by city outside WA, OR, and ID, choose the state too."}</p>
      )}
      <ul className="list">
        {results?.map((c) => (
          <li key={c.id}>
            <button className="row-main course-row" onClick={() => onPick(c)}>
              <MapPin size={20} />
              <span><strong>{c.name}</strong><small>{[place(c), c.par && `Par ${c.par}`, c.type && c.type[0].toUpperCase() + c.type.slice(1)].filter(Boolean).join(" · ")}</small></span>
              {stats[c.id] && <span className="score"><Star size={14} className="full" />{stats[c.id].avg_rating}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
