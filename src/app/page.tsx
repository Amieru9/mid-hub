import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

export const instant = false;

export default async function Home() {
  redirect((await getSessionUser()) ? "/dashboard" : "/login");
}