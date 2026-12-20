import { MetadataRoute } from "next";
import { APP_URL } from "./layout";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [
    {
      url: APP_URL,
    },
  ];
}
