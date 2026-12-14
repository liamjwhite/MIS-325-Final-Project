"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ErrorNote } from "@/components/ui";
import { supabase } from "@/lib/supabase";

export default function Page() {
  return <Suspense><Login /></Suspense>;
}

function Login() {
  const router = useRouter();
  const [creating, setCreating] = useState(useSearchParams().has("new"));
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    setBusy(true);
    setError("");
    const { data, error } = creating
      ? await supabase.auth.signUp({ email, password, options: { data: { display_name: String(form.get("name")).trim() } } })
      : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError(error.message);
    if (!data.session) return setSent(true);
    router.push(creating ? "/settings?welcome=1" : "/");
  }

  if (sent) return <div className="empty"><h1>Check your email</h1><p>Open the link we sent to confirm your account, then sign in.</p><button className="btn" onClick={() => { setSent(false); setCreating(false); }}>Back to sign in</button></div>;

  return (
    <>
      <h1>{creating ? "Create your account" : "Welcome back"}</h1>
      <form className="form" onSubmit={submit}>
        {creating && <label>Display name<input name="name" required maxLength={40} pattern=".*\S.*" autoComplete="name" /></label>}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength={creating ? 6 : undefined} autoComplete={creating ? "new-password" : "current-password"} />{creating && <small>At least 6 characters</small>}</label>
        <ErrorNote text={error} />
        <button className="btn wide" disabled={busy}>{busy ? "One moment…" : creating ? "Create account" : "Sign in"}</button>
      </form>
      <p className="center">{creating ? "Already have an account?" : "New to LinksLog?"} <button className="link" onClick={() => { setCreating(!creating); setError(""); }}>{creating ? "Sign in" : "Create an account"}</button></p>
    </>
  );
}
