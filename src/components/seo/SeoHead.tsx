import { useEffect } from "react";

interface Props {
  title: string;
  description?: string;
  robots?: "index, follow" | "noindex, follow" | "noindex, nofollow";
  canonicalPath?: string;
}

const DEFAULT_ORIGIN = "https://vishyani.app";

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

/**
 * Updates document title, meta description, robots directives, canonical URL,
 * and Open Graph / Twitter metadata per route without extra runtime dependencies.
 */
export function SeoHead({
  title,
  description = "Vishyani is a multi-franchise, multi-cafe QR ordering SaaS platform with live kitchen operations, loyalty rewards, custom branding, and real-time analytics.",
  robots = "noindex, nofollow",
  canonicalPath,
}: Props) {
  useEffect(() => {
    document.title = title;
    upsertMeta("name", "description", description);
    upsertMeta("name", "robots", robots);
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);

    if (canonicalPath) {
      const origin =
        typeof window !== "undefined" && window.location.origin.startsWith("http")
          ? window.location.origin
          : DEFAULT_ORIGIN;
      const url = `${origin}${canonicalPath.startsWith("/") ? canonicalPath : `/${canonicalPath}`}`;
      upsertCanonical(url);
      upsertMeta("property", "og:url", url);
    }
  }, [title, description, robots, canonicalPath]);

  return null;
}
