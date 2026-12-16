import type { Metadata } from "next";
import { LoginForm } from "../auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const notice = sp.error === "link" ? undefined : sp.password === "updated" ? "Password updated." : undefined;
  return (
    <>
      {sp.error === "link" && <p className="mb-4 rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">That link is invalid or has expired. Please try again.</p>}
      <LoginForm next={next} notice={notice} />
    </>
  );
}
