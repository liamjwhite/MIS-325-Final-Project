"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CourseSearch } from "@/components/CourseSearch";
import { useSession } from "@/components/Session";
import { Avatar, ErrorNote } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { deletePhoto, message, uploadPhoto } from "@/lib/data";
import type { Profile } from "@/lib/types";

export default function Page() {
  const { profile } = useSession();
  return <Suspense>{profile ? <Settings key={profile.id} profile={profile} /> : <p className="muted">Loading profile…</p>}</Suspense>;
}

function Settings({ profile }: { profile: Profile }) {
  const { refresh } = useSession();
  const router = useRouter();
  const welcome = useSearchParams().has("welcome");
  const [home, setHome] = useState(profile.home_course ?? null);
  const [picking, setPicking] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const handicap = String(form.get("handicap"));
    setBusy(true);
    setError("");
    try {
      const avatar_path = file ? await uploadPhoto(file, profile.id, 400) : profile.avatar_path;
      const { error } = await supabase.from("profiles").update({
        display_name: String(form.get("name")).trim(),
        bio: String(form.get("bio")).trim() || null,
        handicap: handicap ? Number(handicap) : null,
        home_course_id: home?.id ?? null,
        avatar_path,
      }).eq("id", profile.id);
      if (error) throw error;
      if (file) await deletePhoto(profile.avatar_path);
      await refresh();
      router.push("/passport");
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{welcome ? "Set up your profile" : "Edit profile"}</h1>
      <form className="form" onSubmit={save} hidden={picking}>
        <label className="avatar-pick"><Avatar person={profile} size={72} /><span>{file ? file.name : "Choose a profile photo"}</span><input className="sr" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        <label>Display name<input name="name" required maxLength={40} pattern=".*\S.*" defaultValue={profile.display_name} /></label>
        <label>Bio<textarea name="bio" rows={2} maxLength={160} defaultValue={profile.bio ?? ""} /></label>
        <div className="row picked"><span><small>Home course</small><strong>{home?.name ?? "Not set"}</strong></span><span className="button-row">{home && <button type="button" className="link" onClick={() => setHome(null)}>Remove</button>}<button type="button" className="btn small quiet" onClick={() => setPicking(true)}>{home ? "Change" : "Choose"}</button></span></div>
        <label>Handicap <small>Optional</small><input name="handicap" type="number" step="0.1" min={-10} max={54} defaultValue={profile.handicap ?? ""} /></label>
        <ErrorNote text={error} />
        <button className="btn wide" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
      </form>
      {picking && <><button className="link" onClick={() => setPicking(false)}>Back to profile</button><CourseSearch onPick={(c) => { setHome(c); setPicking(false); }} /></>}
    </>
  );
}
