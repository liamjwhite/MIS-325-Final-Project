import { createClient } from "@supabase/supabase-js";

// The publishable key is meant to be visible in the browser; row level security protects the data.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ttdwllgutnguuvmmufat.supabase.co";
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_NfVaFOZLSU5GIyXbeU8IVQ_D6u206D9";

export const supabase = createClient(url, key);

export const photoUrl = (path: string) => supabase.storage.from("photos").getPublicUrl(path).data.publicUrl;
