import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ResetForm } from "../auth-forms";

export const metadata: Metadata = { title: "New password" };
export default async function ResetPage() {
  if (!(await getUser())) redirect("/forgot-password");
  return <ResetForm />;
}
