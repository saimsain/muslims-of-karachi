import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Narrow } from "@/components/narrow";
import { AuthForm } from "@/components/small-forms";
import { getT } from "@/i18n/server";
import { getUser, safeNext } from "@/server/session";
export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("auth.signIn"), robots: { index: false } }; }
export default async function SignIn({ searchParams }: PageProps<"/sign-in">) {
  const next = safeNext((await searchParams).next);
  if (await getUser()) redirect(next);
  return <Narrow><div className="mx-auto max-w-md"><AuthForm next={next} /></div></Narrow>;
}
