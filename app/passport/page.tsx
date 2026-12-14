"use client";
import { Passport } from "@/components/Passport";
import { useSession } from "@/components/Session";

export default function MyPassport() {
  return <Passport id={useSession().user!.id} />;
}
