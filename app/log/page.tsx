"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Camera, Star, X } from "lucide-react";
import { CourseSearch } from "@/components/CourseSearch";
import { useSession } from "@/components/Session";
import { ErrorNote, Stamp } from "@/components/ui";
import { photoUrl, supabase } from "@/lib/supabase";
import { BADGES, deleteLog, deletePhoto, localDate, LOG_SELECT, MAX_TAGS, message, place, TAGS, uploadPhoto } from "@/lib/data";
import type { Course, Log } from "@/lib/types";

export default function Page() {
  return <Suspense><LogForm /></Suspense>;
}

function LogForm() {
  const me = useSession().user!.id;
  const router = useRouter();
  const params = useSearchParams();
  const editId = params.get("edit");
  const courseId = params.get("course");

  const [existing, setExisting] = useState<Log | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [ready, setReady] = useState(!editId && !courseId);
  const [date, setDate] = useState(localDate());
  const [rating, setRating] = useState(0);
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [score, setScore] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [keepPhoto, setKeepPhoto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<{ badges: string[] } | null>(null);

  useEffect(() => {
    (async () => {
      if (editId) {
        const { data } = await supabase.from("logs").select(LOG_SELECT).eq("id", editId).eq("user_id", me).maybeSingle();
        const log = data as unknown as Log | null;
        if (log) {
          setExisting(log);
          setCourse(log.course);
          setDate(log.played_on);
          setRating(log.rating);
          setCaption(log.caption ?? "");
          setTags(log.tags);
          setScore(log.score?.toString() ?? "");
        } else setError("That round couldn’t be found.");
      } else if (courseId) {
        const { data } = await supabase.from("courses").select("*").eq("id", courseId).maybeSingle();
        setCourse(data as Course | null);
      }
      setReady(true);
    })();
  }, [editId, courseId, me]);

  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const badgeIds = async () => ((await supabase.from("user_badges").select("badge_id").eq("user_id", me)).data ?? []).map((b) => b.badge_id as string);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!course) return;
    if (!rating) return setError("Choose a star rating first.");
    setBusy(true);
    setError("");
    let uploaded: string | null = null;
    try {
      const before = await badgeIds();
      if (file) uploaded = await uploadPhoto(file, me);
      const old = existing?.photo_path ?? null;
      const photo_path = uploaded ?? (keepPhoto ? old : null);
      const row = { course_id: course.id, played_on: date, rating, caption: caption.trim() || null, tags, score: score ? Number(score) : null, photo_path };
      const { error } = existing ? await supabase.from("logs").update(row).eq("id", existing.id) : await supabase.from("logs").insert(row);
      if (error) throw error;
      uploaded = null;
      if (old && old !== photo_path) await deletePhoto(old);
      if (existing) return router.push("/passport");
      const after = await badgeIds();
      setDone({ badges: after.filter((b) => !before.includes(b)) });
      window.scrollTo(0, 0);
    } catch (err) {
      if (uploaded) await deletePhoto(uploaded);
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await deleteLog(existing!);
      router.push("/passport");
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  if (!ready) return <p className="muted">Loading…</p>;
  if (editId && !existing) return <div className="empty"><h1>Round not found</h1><p>{error}</p><Link href="/passport" className="btn">Go to your passport</Link></div>;

  if (done && course)
    return (
      <div className="empty stamped">
        <h1>Stamped!</h1>
        <Stamp course={course} date={date} />
        {done.badges.map((id) => {
          const b = BADGES.find((x) => x.id === id);
          return b && <p key={id} className="new-badge"><span className="medal" aria-hidden>{b.mark}</span><span><strong>New badge: {b.name}</strong><br />{b.how}</span></p>;
        })}
        <div className="button-row"><Link href="/passport" className="btn">View your passport</Link><Link href="/" className="btn quiet">Go to feed</Link></div>
      </div>
    );

  if (!course) return <><h1>Which course did you play?</h1><CourseSearch onPick={setCourse} /></>;

  const shownPhoto = preview || (keepPhoto && existing?.photo_path ? photoUrl(existing.photo_path) : "");
  return (
    <>
      <h1>{existing ? "Edit round" : "Log a round"}</h1>
      <div className="row picked">
        <span><strong>{course.name}</strong><small>{place(course)}</small></span>
        <button className="btn small quiet" onClick={() => setCourse(null)}>Change</button>
      </div>
      <form className="form" onSubmit={save}>
        <fieldset>
          <legend>Your rating</legend>
          <div className="star-input">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n}>
                <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
                <Star size={36} className={n <= rating ? "full" : ""} aria-hidden /><span className="sr">{n} {n === 1 ? "star" : "stars"}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label>Date played<input type="date" required max={localDate()} min="1950-01-01" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        {shownPhoto ? (
          <div className="photo-preview">
            <img src={shownPhoto} alt="Your photo of the course" />
            <button type="button" className="icon-btn" aria-label="Remove photo" onClick={() => { setFile(null); setKeepPhoto(false); }}><X size={20} /></button>
          </div>
        ) : (
          <label className="photo-pick"><Camera size={24} /> Add a photo
            <input className="sr" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        )}
        <label>Caption<textarea rows={3} maxLength={280} placeholder="What will you remember about it?" value={caption} onChange={(e) => setCaption(e.target.value)} /></label>
        <fieldset>
          <legend>How was it playing? <small>Choose up to {MAX_TAGS}</small></legend>
          <div className="tags pick">
            {TAGS.map((t) => {
              const on = tags.includes(t);
              return <button type="button" key={t} aria-pressed={on} disabled={!on && tags.length >= MAX_TAGS} onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}>{t}</button>;
            })}
          </div>
        </fieldset>
        <label>Score <small>Optional, and no one’s judging</small><input type="number" inputMode="numeric" min={18} max={250} value={score} onChange={(e) => setScore(e.target.value)} /></label>
        <ErrorNote text={error} />
        <button className="btn wide" disabled={busy}>{busy ? "Saving…" : existing ? "Save changes" : "Stamp my passport"}</button>
      </form>
      {existing && (confirming ? (
        <div className="confirm"><p>Delete this round? Its photo, likes, and comments go too.</p><div className="button-row"><button className="btn danger" disabled={busy} onClick={remove}>Delete round</button><button className="btn quiet" onClick={() => setConfirming(false)}>Keep it</button></div></div>
      ) : <button className="link danger-text center-block" onClick={() => setConfirming(true)}>Delete this round</button>)}
    </>
  );
}
