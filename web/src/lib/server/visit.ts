import "server-only";
import { createHmac } from "crypto";

/** Browser, OS and device class from the user agent (the full string is never stored). */
export function parseUA(ua: string): { browser: string; os: string; device: string } {
  const browser =
    /FBAN|FBAV|FB_IAB/.test(ua) ? "Facebook app" :
    /Instagram/.test(ua) ? "Instagram app" :
    /WhatsApp/i.test(ua) ? "WhatsApp" :
    /SamsungBrowser/.test(ua) ? "Samsung Internet" :
    /Edg\//.test(ua) ? "Edge" :
    /OPR\/|Opera/.test(ua) ? "Opera" :
    /Firefox|FxiOS/.test(ua) ? "Firefox" :
    /Chrome|CriOS/.test(ua) ? "Chrome" :
    /Safari/.test(ua) ? "Safari" : "Other";
  const os =
    /Android/.test(ua) ? "Android" :
    /iPhone|iPad|iPod/.test(ua) ? "iOS" :
    /Windows/.test(ua) ? "Windows" :
    /Mac OS X|Macintosh/.test(ua) ? "macOS" :
    /CrOS/.test(ua) ? "ChromeOS" :
    /Linux/.test(ua) ? "Linux" : "Other";
  const device = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? "tablet" : /Mobi|iPhone|Android/.test(ua) ? "mobile" : "desktop";
  return { browser, os, device };
}

/** A code for "the same visitor today": HMAC of IP + browser family with a secret and today's date (Sri Lanka time).
 *  It changes every day, cannot be turned back into an IP without the server secret, and the IP itself is not kept. */
export function visitorDay(ip: string, browser: string): string | null {
  const secret = process.env.SESSION_SECRET;
  if (!ip || !secret) return null;
  const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  return createHmac("sha256", secret).update(`visitor|${day}|${ip}|${browser}`).digest("hex").slice(0, 16);
}

const SEARCH = /(^|\.)(google|bing|yahoo|duckduckgo|yandex|baidu|ecosia|brave)\./;
const SOCIAL = /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com|instagram\.com|twitter\.com|t\.co|x\.com|linkedin\.com|lnkd\.in|reddit\.com|tiktok\.com|youtube\.com|youtu\.be|pinterest\.com|threads\.net)$/;
const MESSAGING = /(^|\.)(whatsapp\.com|wa\.me|telegram\.org|t\.me|viber\.com|signal\.org)$/;
const OWN = /(^|\.)(pathfinder-lk|lanka-bus-routes)[\w-]*\.vercel\.app$/;

/** Traffic source from the referrer host and campaign tags. */
export function classifySource(refHost: string | null, utmSource: string | null, ownHost: string): string {
  if (utmSource) return "campaign";
  if (!refHost) return "direct";
  if (refHost === ownHost || OWN.test(refHost)) return "internal";
  if (SEARCH.test(refHost)) return "search";
  if (MESSAGING.test(refHost)) return "messaging";
  if (SOCIAL.test(refHost)) return "social";
  return "other site";
}
