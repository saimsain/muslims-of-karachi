import type { Metadata } from "next";
import { Narrow } from "@/components/narrow";
import { ForgotForm } from "@/components/small-forms";
import { getT } from "@/i18n/server";
export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("auth.forgotTitle"), robots: { index: false } }; }
export default function Forgot() {
  return <Narrow><div className="mx-auto max-w-md"><ForgotForm /></div></Narrow>;
}
