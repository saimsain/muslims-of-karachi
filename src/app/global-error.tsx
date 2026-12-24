"use client";
import "./globals.css";
/** Shown when the frame of the site itself fails, so it cannot rely on the chosen language. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en"><body><main className="page max-w-2xl py-16">
      <h1 className="text-2xl">Something went wrong on our side. Please try again.</h1>
      <p lang="ur" dir="rtl" className="mt-3 text-xl">ہماری طرف سے کوئی خرابی ہوئی۔ دوبارہ کوشش کریں۔</p>
      <button type="button" className="btn btn-main mt-5" onClick={() => retry()}>Try again</button>
    </main></body></html>
  );
}
