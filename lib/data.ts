import { supabase } from "./supabase";
import type { Course, Log } from "./types";

export const TAGS = [
  "Fast greens", "Slow greens", "Bumpy greens", "Great shape", "Firm fairways", "Soggy",
  "Windy", "Hilly", "Slow pace", "Quick pace", "Friendly staff", "Good value",
];
export const MAX_TAGS = 5;
export const TAG_DAYS = 14;

export const BADGES = [
  { id: "first_stamp", name: "First Stamp", how: "Log your first course", mark: "1" },
  { id: "five_courses", name: "High Five", how: "Play 5 different courses", mark: "5" },
  { id: "ten_courses", name: "Double Digits", how: "Play 10 different courses", mark: "10" },
  { id: "twenty_five_courses", name: "Well Traveled", how: "Play 25 different courses", mark: "25" },
  { id: "two_states", name: "State Line", how: "Play in 2 states", mark: "2 ST" },
  { id: "five_states", name: "Road Trip", how: "Play in 5 states", mark: "5 ST" },
  { id: "regular", name: "The Regular", how: "Play one course 3 times", mark: "×3" },
  { id: "shutterbug", name: "Shutterbug", how: "Add photos to 3 rounds", mark: "PIC" },
];

export const STATES =
  "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");

export const LOG_SELECT =
  "*, course:courses!logs_course_id_fkey(*), author:profiles!logs_user_id_fkey(id, display_name, avatar_path), likes(user_id), comments(count)";

// Dates are handled as plain local YYYY-MM-DD text so rounds never shift by a day.
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localDate(d);
};
export const showDate = (s: string) =>
  new Date(`${s.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const place = (c: { city: string | null; state: string }) => [c.city, c.state].filter(Boolean).join(", ");

// ---------- Courses: search our cached table first, then fall back to OpenGolfAPI ----------
const API = "https://api.opengolfapi.org/v1/courses";
const SEEDED = ["WA", "OR", "ID"];
const imported = new Set<string>(SEEDED);

type ApiCourse = {
  id: string; name: string; city: string | null; state: string | null;
  latitude: number | null; longitude: number | null; par: number | null; type: string | null;
};

async function cacheFromApi(path: string) {
  const res = await fetch(API + path, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error("The course directory is not responding.");
  const { courses = [] } = (await res.json()) as { courses?: ApiCourse[] };
  const rows = courses
    .filter((c) => c.id && c.name && c.latitude != null && c.longitude != null && /^[A-Z]{2}$/.test(c.state ?? ""))
    .map((c) => ({
      id: c.id,
      name: c.name.slice(0, 160),
      city: c.city?.slice(0, 80) || null,
      state: c.state,
      latitude: Number(c.latitude),
      longitude: Number(c.longitude),
      par: c.par && c.par >= 9 && c.par <= 200 ? c.par : null,
      type: c.type?.slice(0, 40) || null,
    }));
  if (rows.length) {
    const { error } = await supabase.from("courses").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw error;
  }
}

export async function searchCourses(text: string, state: string): Promise<{ courses: Course[]; notice?: string }> {
  const q = text.replace(/[,()%*"\\:]/g, " ").replace(/\s+/g, " ").trim();
  const query = async () => {
    let r = supabase.from("courses").select("*").order("name").limit(40);
    if (state) r = r.eq("state", state);
    if (q) r = r.or(`name.ilike.%${q}%,city.ilike.%${q}%`);
    const { data, error } = await r;
    if (error) throw error;
    return data as Course[];
  };

  let notice: string | undefined;
  try {
    if (state && !imported.has(state)) {
      await cacheFromApi(`/state/${state}?limit=2000`);
      imported.add(state);
    }
    let courses = await query();
    if (!state && q.length >= 3 && courses.length < 5) {
      await cacheFromApi(`/search?q=${encodeURIComponent(q)}`);
      courses = await query();
    }
    return { courses };
  } catch {
    notice = "Couldn’t reach the national course directory, so only saved courses are shown.";
  }
  return { courses: await query(), notice };
}

// ---------- Photos: shrink in the browser before upload (also strips location data) ----------
export async function uploadPhoto(file: File, userId: string, maxSide = 1400) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That file couldn’t be read as a photo. Try a JPG or PNG.");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let blob: Blob | null = null;
  for (const quality of [0.82, 0.6, 0.4]) {
    blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", quality));
    if (blob && blob.size < 2_000_000) break;
  }
  if (!blob || blob.size >= 2_000_000) throw new Error("That photo is too large. Try a smaller one.");
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("photos").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw new Error(`Photo upload failed: ${error.message}`);
  return path;
}

export async function deletePhoto(path: string | null | undefined) {
  if (path) await supabase.storage.from("photos").remove([path]);
}

export async function followingIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from("follows").select("following_id").eq("follower_id", userId);
  if (error) throw error;
  return data.map((f) => f.following_id);
}

export async function deleteLog(log: Pick<Log, "id" | "photo_path">) {
  const { error } = await supabase.from("logs").delete().eq("id", log.id);
  if (error) throw error;
  await deletePhoto(log.photo_path);
}

export const message = (e: unknown) =>
  e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Something went wrong.";

// ---------- Discovery: courses near a point, and picks based on what golfers rated highly ----------
export type Point = { latitude: number; longitude: number };

export function milesBetween(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
}

export async function nearbyCourses(at: Point, miles = 40): Promise<(Course & { miles: number })[]> {
  const query = async () => {
    const lat = miles / 69;
    const lng = lat / Math.max(0.2, Math.cos((at.latitude * Math.PI) / 180));
    const { data, error } = await supabase.from("courses").select("*")
      .gte("latitude", at.latitude - lat).lte("latitude", at.latitude + lat)
      .gte("longitude", at.longitude - lng).lte("longitude", at.longitude + lng).limit(500);
    if (error) throw error;
    return (data as Course[])
      .map((c) => ({ ...c, miles: milesBetween(at, c) }))
      .filter((c) => c.miles <= miles && !/putting course/i.test(c.name))
      .sort((a, b) => a.miles - b.miles);
  };
  const saved = await query();
  if (saved.length >= 5) return saved;
  try {
    // Two decimals is about half a mile: close enough to search without sharing an exact position.
    await cacheFromApi(`/search?lat=${at.latitude.toFixed(2)}&lng=${at.longitude.toFixed(2)}&radius=${miles}&limit=50`);
  } catch {
    return saved;
  }
  return query();
}

export type CoursePick = { course: Course; average: number; reason: string };

export async function recommendedCourses(me: string, near: Point | null): Promise<CoursePick[]> {
  const [friends, logs, bucket] = await Promise.all([
    followingIds(me),
    supabase.from("logs").select(LOG_SELECT).order("created_at", { ascending: false }).limit(500),
    supabase.from("bucket_list").select("course_id").eq("user_id", me),
  ]);
  if (logs.error || bucket.error) throw logs.error || bucket.error;
  const rows = logs.data as unknown as Log[];
  const skip = new Set([...rows.filter((l) => l.user_id === me).map((l) => l.course_id), ...bucket.data.map((b) => b.course_id)]);
  const groups = new Map<string, Log[]>();
  for (const l of rows) if (!skip.has(l.course_id)) groups.set(l.course_id, [...(groups.get(l.course_id) ?? []), l]);

  return [...groups.values()]
    .map((g) => {
      const course = g[0].course;
      const average = g.reduce((s, l) => s + l.rating, 0) / g.length;
      const fans = [...new Map(g.filter((l) => l.rating >= 4).map((l) => [l.user_id, l.author])).values()];
      const friendFans = fans.filter((f) => friends.includes(f.id));
      const close = near && milesBetween(near, course) < 120 ? 2 : 0;
      const first = friendFans[0]?.display_name.split(" ")[0];
      const others = friendFans.length - 1;
      const reason = first
        ? `${first}${others > 0 ? ` and ${others} other ${others === 1 ? "friend" : "friends"}` : ""} loved it`
        : `Rated highly by ${fans.length} ${fans.length === 1 ? "golfer" : "golfers"}`;
      return { course, average, reason, fans: fans.length, rank: friendFans.length * 2 + fans.length + average + close };
    })
    .filter((p) => p.average >= 4 && p.fans > 0)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 6);
}
