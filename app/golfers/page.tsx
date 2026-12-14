"use client";
import { useEffect, useState } from "react";
import { useSession } from "@/components/Session";
import { ErrorNote, FollowButton, PersonRow } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { followingIds, message } from "@/lib/data";
import type { Profile } from "@/lib/types";

export default function Golfers() {
  const me = useSession().user!.id;
  const [text, setText] = useState("");
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [following, setFollowing] = useState<string[]>([]);
  const [error, setError] = useState("");

  useEffect(() => void followingIds(me).then(setFollowing).catch((e) => setError(message(e))), [me]);
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.from("profiles").select("*").neq("id", me).ilike("display_name", `%${text.trim().replace(/[%_\\]/g, "")}%`).order("display_name").limit(40);
      if (stale) return;
      if (error) setError(message(error));
      else setPeople(data as Profile[]);
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [text, me]);

  return (
    <>
      <h1>Find golfers</h1>
      <input type="search" aria-label="Search by name" placeholder="Search by name" value={text} onChange={(e) => setText(e.target.value)} />
      <ErrorNote text={error} />
      {people?.length === 0 && <p className="muted">No golfers by that name.</p>}
      <div className="panel-list">
        {people?.map((p) => (
          <PersonRow key={p.id} person={p} note={p.bio}>
            <FollowButton me={me} them={p.id} following={following.includes(p.id)} onChange={(now) => setFollowing(now ? [...following, p.id] : following.filter((f) => f !== p.id))} />
          </PersonRow>
        ))}
      </div>
    </>
  );
}
