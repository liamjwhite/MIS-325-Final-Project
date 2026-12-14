"use client";
import { useRouter } from "next/navigation";
import { CourseSearch } from "@/components/CourseSearch";
import { Discover } from "@/components/Discover";

export default function Courses() {
  const router = useRouter();
  return <><h1>Find a course</h1><CourseSearch onPick={(c) => router.push(`/course/${c.id}`)} idleContent={<Discover />} /></>;
}
