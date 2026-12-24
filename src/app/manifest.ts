import type { MetadataRoute } from "next";
import { en } from "@/i18n/en";
export default function manifest(): MetadataRoute.Manifest {
  return { id: "/", name: en["site.name"], short_name: "Karachi Mosques", description: en["site.description"], start_url: "/", scope: "/", display: "standalone", background_color: "#f3f7f9", theme_color: "#1c3f94",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] };
}
