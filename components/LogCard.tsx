"use client";
import Link from "next/link";
import { useState } from "react";
import { Heart, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { photoUrl, supabase } from "@/lib/supabase";
import { message, place, showDate } from "@/lib/data";
import type { Comment, Log } from "@/lib/types";
import { Avatar, CourseArt, ErrorNote, Stars } from "./ui";

export function LogCard({ log, me }: { log: Log; me: string }) {
  const [liked, setLiked] = useState(log.likes.some((l) => l.user_id === me));
  const [likes, setLikes] = useState(log.likes.length);
  const [count, setCount] = useState(log.comments[0]?.count ?? 0);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggleLike() {
    if (busy) return;
    const next = !liked;
    setBusy(true);
    setError("");
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    const { error } = next
      ? await supabase.from("likes").insert({ log_id: log.id })
      : await supabase.from("likes").delete().eq("log_id", log.id).eq("user_id", me);
    if (error) {
      setLiked(!next);
      setLikes((n) => n + (next ? -1 : 1));
      setError(message(error));
    }
    setBusy(false);
  }

  async function loadComments() {
    const { data, error } = await supabase
      .from("comments")
      .select("*, author:profiles!comments_user_id_fkey(id, display_name, avatar_path)")
      .eq("log_id", log.id)
      .order("created_at");
    if (error) return setError(message(error));
    setComments(data as Comment[]);
    setCount(data.length);
  }

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    setError("");
    const { error } = await supabase.from("comments").insert({ log_id: log.id, body: body.trim() });
    if (error) setError(message(error));
    else {
      setBody("");
      await loadComments();
    }
    setBusy(false);
  }

  async function removeComment(id: string) {
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) setError(message(error));
    else await loadComments();
  }

  return (
    <article className="card">
      <header className="row">
        <Link href={`/golfer/${log.author.id}`} className="row-main">
          <Avatar person={log.author} />
          <span><strong>{log.author.display_name}</strong><small>Played {showDate(log.played_on)}</small></span>
        </Link>
        {log.user_id === me && <Link href={`/log?edit=${log.id}`} className="icon-btn" aria-label={`Edit your round at ${log.course.name}`}><Pencil size={18} /></Link>}
      </header>
      <Link href={`/course/${log.course.id}`} className="cover">
        {log.photo_path ? <img src={photoUrl(log.photo_path)} alt={`${log.author.display_name}’s photo of ${log.course.name}`} loading="lazy" /> : <CourseArt id={log.course.id} />}
      </Link>
      <div className="card-body">
        <div className="title-line">
          <Link href={`/course/${log.course.id}`}><h3>{log.course.name}</h3></Link>
          <Stars value={log.rating} />
        </div>
        <p className="muted">{place(log.course)}{log.score != null && ` · Shot ${log.score}`}</p>
        {log.caption && <p className="caption">{log.caption}</p>}
        {log.tags.length > 0 && <div className="tags">{log.tags.map((t) => <span key={t}>{t}</span>)}</div>}
        <div className="actions">
          <button onClick={toggleLike} aria-pressed={liked} aria-label={`Like, ${likes} likes`} className={liked ? "liked" : ""}><Heart size={20} /> {likes}</button>
          <button onClick={() => { setOpen(!open); if (!comments) loadComments(); }} aria-expanded={open} aria-label={`Comments, ${count}`}><MessageCircle size={20} /> {count}</button>
        </div>
        <ErrorNote text={error} />
        {open && (
          <div className="comments">
            {comments?.map((c) => (
              <div key={c.id}>
                <p><Link href={`/golfer/${c.author.id}`}><strong>{c.author.display_name}</strong></Link> {c.body}</p>
                {c.user_id === me && <button className="icon-btn" onClick={() => removeComment(c.id)} aria-label="Delete your comment"><Trash2 size={16} /></button>}
              </div>
            ))}
            <form onSubmit={addComment}>
              <input aria-label="Add a comment" placeholder="Add a comment" maxLength={280} value={body} onChange={(e) => setBody(e.target.value)} />
              <button className="btn small" disabled={busy || !body.trim()}>Post</button>
            </form>
          </div>
        )}
      </div>
    </article>
  );
}
