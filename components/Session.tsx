"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

type Ctx = { user: User | null; profile: Profile | null; loading: boolean; refresh: () => Promise<void> };
const SessionContext = createContext<Ctx>({ user: null, profile: null, loading: true, refresh: async () => {} });
export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const id = user?.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (!id) return setProfile(null);
    const { data } = await supabase
      .from("profiles")
      .select("*, home_course:courses!profiles_home_course_id_fkey(id, name)")
      .eq("id", id)
      .maybeSingle();
    setProfile(data as Profile | null);
  }, [id]);
  useEffect(() => void refresh(), [refresh]);

  return <SessionContext.Provider value={{ user, profile, loading, refresh }}>{children}</SessionContext.Provider>;
}
