import { Footer } from "./footer";
export function Narrow({ title, intro, children }: { title?: React.ReactNode; intro?: React.ReactNode; children: React.ReactNode }) {
  return <><div className="page max-w-2xl pt-8">{title && <h1 className="text-3xl">{title}</h1>}{intro && <p className="mt-2 text-lg text-soft [html:lang(ur)_&]:leading-loose">{intro}</p>}<div className="mt-6">{children}</div></div><Footer /></>;
}
