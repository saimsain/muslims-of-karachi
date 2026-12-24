import type { Metadata } from "next";
import { Narrow } from "@/components/narrow";
import { AddForm, AuthForm } from "@/components/small-forms";
import { getT } from "@/i18n/server";
import { getUser } from "@/server/session";
export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("add.title") }; }
export default async function Add() {
  const [{ t }, user] = await Promise.all([getT(), getUser()]);
  return <Narrow title={t("add.title")} intro={t(user ? "add.intro" : "add.signIn")}>{user ? <AddForm /> : <AuthForm next="/add" startWith="register" />}</Narrow>;
}
