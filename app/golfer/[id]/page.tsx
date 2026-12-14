"use client";
import { useParams } from "next/navigation";
import { Passport } from "@/components/Passport";

export default function Golfer() {
  const { id } = useParams<{ id: string }>();
  return <Passport key={id} id={id} />;
}
