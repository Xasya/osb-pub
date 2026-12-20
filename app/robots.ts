import { MetadataRoute } from "next";
import { APP_URL } from "./layout";

export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
      },
    ],
    sitemap: new URL("/sitemap.xml", APP_URL).toString(),
  };
}
