export type Course = {
  id: string;
  name: string;
  city: string | null;
  state: string;
  latitude: number;
  longitude: number;
  par: number | null;
  type: string | null;
};
export type Person = { id: string; display_name: string; avatar_path: string | null };
export type Profile = Person & {
  bio: string | null;
  handicap: number | null;
  home_course_id: string | null;
  home_course?: { id: string; name: string } | null;
};
export type Log = {
  id: string;
  user_id: string;
  course_id: string;
  played_on: string;
  rating: number;
  caption: string | null;
  tags: string[];
  score: number | null;
  photo_path: string | null;
  created_at: string;
  course: Course;
  author: Person;
  likes: { user_id: string }[];
  comments: { count: number }[];
};
export type Comment = { id: string; body: string; user_id: string; created_at: string; author: Person };
export type Stats = { course_id: string; avg_rating: number; log_count: number };
export type Invite = {
  id: string;
  from_user: string;
  to_user: string;
  play_on: string | null;
  message: string | null;
  status: "pending" | "accepted" | "declined";
  course: { id: string; name: string };
  sender: Person;
  recipient: Person;
};
