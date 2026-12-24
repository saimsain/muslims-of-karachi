import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: "*", disallow: ["/api/", "/my-mosque", "/moderate", "/invite/", "/reset/", "/forgot"] }, sitemap: `${SITE_URL}/sitemap.xml` }; }
