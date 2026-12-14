"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { useSession } from "@/components/Session";
import { Avatar, ErrorNote } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { followingIds, localDate, message, place, showDate } from "@/lib/data";
import type { Course, Invite, Person } from "@/lib/types";

type Saved = { user_id: string; course_id: string; course: Course; person: Person };
const PERSON = "(id, display_name, avatar_path)";

export default function BucketList() {
  const me = useSession().user!.id;
  const [mine, setMine] = useState<Saved[] | null>(null);
  const [theirs, setTheirs] = useState<Saved[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [inviting, setInviting] = useState<{ person: Person; course: Course } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const friends = await followingIds(me);
      const [b, i] = await Promise.all([
        supabase.from("bucket_list").select(`*, course:courses!bucket_list_course_id_fkey(*), person:profiles!bucket_list_user_id_fkey${PERSON}`).in("user_id", [me, ...friends]).order("created_at", { ascending: false }),
        supabase.from("invites").select(`*, course:courses!invites_course_id_fkey(id, name), sender:profiles!invites_from_user_fkey${PERSON}, recipient:profiles!invites_to_user_fkey${PERSON}`).order("created_at", { ascending: false }),
      ]);
      if (b.error || i.error) throw b.error || i.error;
      const rows = b.data as unknown as Saved[];
      setTheirs(rows.filter((r) => r.user_id !== me));
      setInvites(i.data as unknown as Invite[]);
      setMine(rows.filter((r) => r.user_id === me));
    } catch (e) {
      setError(message(e));
    }
  }, [me]);
  useEffect(() => void load(), [load]);

  async function run(action: PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError("");
    const { error } = await action;
    if (error) setError(message(error));
    else {
      await load();
      window.dispatchEvent(new Event("invites-changed"));
    }
    setBusy(false);
    return !error;
  }

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const ok = await run(supabase.from("invites").insert({
      to_user: inviting!.person.id,
      course_id: inviting!.course.id,
      play_on: String(form.get("date")) || null,
      message: String(form.get("message")).trim() || null,
    }));
    if (ok) setInviting(null);
  }

  const received = invites.filter((i) => i.to_user === me);
  const sent = invites.filter((i) => i.from_user === me);
  const open = (courseId: string, personId: string) => sent.find((i) => i.course.id === courseId && i.to_user === personId && i.status !== "declined");

  return (
    <>
      <h1>Bucket List</h1>
      <ErrorNote text={error} />
      {received.length > 0 && <h2 className="section">Invites for you</h2>}
      {received.map((i) => (
        <div key={i.id} className="panel invite">
          <Avatar person={i.sender} />
          <div>
            <p><strong>{i.sender.display_name}</strong> wants to play <Link href={`/course/${i.course.id}`}>{i.course.name}</Link>{i.play_on && ` on ${showDate(i.play_on)}`}</p>
            {i.message && <p className="caption">{i.message}</p>}
            {i.status === "pending" ? (
              <div className="button-row">
                <button className="btn small" disabled={busy} onClick={() => run(supabase.from("invites").update({ status: "accepted" }).eq("id", i.id))}>Accept</button>
                <button className="btn small quiet" disabled={busy} onClick={() => run(supabase.from("invites").update({ status: "declined" }).eq("id", i.id))}>Decline</button>
              </div>
            ) : <span className={`status ${i.status}`}>{i.status}</span>}
          </div>
        </div>
      ))}

      {!mine && !error && <p className="muted">Loading your list…</p>}
      {mine?.length === 0 && <div className="panel center"><p>Save the courses you want to play. If a friend saves one too, you’ll see the match here.</p><Link href="/courses" className="btn">Find a course</Link></div>}
      {mine?.map(({ course }) => {
        const matches = theirs.filter((t) => t.course_id === course.id);
        return (
          <section key={course.id} className={`panel ${matches.length ? "matched" : ""}`}>
            <div className="row">
              <Link href={`/course/${course.id}`} className="row-main"><span><strong className="big">{course.name}</strong><small>{place(course)}</small></span></Link>
              <button className="icon-btn" disabled={busy} aria-label={`Remove ${course.name}`} onClick={() => run(supabase.from("bucket_list").delete().eq("user_id", me).eq("course_id", course.id))}><X size={20} /></button>
            </div>
            {matches.length > 0 && <p className="match-line">{matches.length} {matches.length === 1 ? "friend wants" : "friends want"} to play this course</p>}
            {matches.map(({ person }) => {
              const invited = open(course.id, person.id);
              const active = inviting?.person.id === person.id && inviting.course.id === course.id;
              return (
                <div key={person.id}>
                  <div className="row">
                    <Link href={`/golfer/${person.id}`} className="row-main"><Avatar person={person} size={32} /><span>{person.display_name}</span></Link>
                    {invited ? <span className={`status ${invited.status}`}>{invited.status === "pending" ? "Invited" : "Accepted"}</span>
                      : !active && <button className="btn small" onClick={() => setInviting({ person, course })}>Let’s Play</button>}
                  </div>
                  {active && (
                    <form className="form invite-form" onSubmit={send}>
                      <label>Day <small>Optional</small><input type="date" name="date" min={localDate()} /></label>
                      <label>Message <small>Optional</small><input name="message" maxLength={200} placeholder="Saturday morning?" /></label>
                      <div className="button-row"><button className="btn small" disabled={busy}>Send invite</button><button type="button" className="btn small quiet" onClick={() => setInviting(null)}>Cancel</button></div>
                    </form>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}

      {sent.length > 0 && <h2 className="section">Invites you sent</h2>}
      {sent.map((i) => (
        <div key={i.id} className="row line">
          <span><strong>{i.recipient.display_name}</strong><small>{i.course.name}{i.play_on && `, ${showDate(i.play_on)}`}</small></span>
          <span className={`status ${i.status}`}>{i.status}</span>
          {i.status === "pending" && <button className="link" disabled={busy} onClick={() => run(supabase.from("invites").delete().eq("id", i.id))}>Cancel</button>}
        </div>
      ))}
    </>
  );
}
