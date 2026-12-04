import type { WebsiteStatus } from "./db";

const SOCIAL_HOSTS = ["facebook.com", "instagram.com", "yelp.com", "linktr.ee", "tiktok.com", "nextdoor.com", "business.site", "x.com", "twitter.com"];
const JUNK_EMAIL = /(example\.(com|org)|sentry|wixpress|godaddy|squarespace|domain\.com|yourdomain|email\.com|\.(png|jpe?g|gif|svg|webp)$)/i;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export interface Enrichment {
  websiteStatus: WebsiteStatus;
  email: string | null;
  signals: string[];
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

async function fetchText(url: string, timeoutMs = 8000): Promise<{ html: string; finalUrl: string } | null> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LeadCheck/1.0)" },
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("text/html")) return null;
    return { html: (await res.text()).slice(0, 400_000), finalUrl: res.url };
  } catch {
    return null;
  }
}

function extractEmails(html: string, siteHost: string | null): string[] {
  const decoded = html.replace(/&#64;|\[at\]|\(at\)/gi, "@");
  const found = new Set<string>();
  for (const m of decoded.matchAll(/mailto:([^"'?>\s]+)/gi)) found.add(decodeURIComponent(m[1]).toLowerCase());
  for (const m of decoded.matchAll(EMAIL_RE)) found.add(m[0].toLowerCase());
  const emails = [...found].filter((e) => !JUNK_EMAIL.test(e) && e.length < 80);
  // Prefer an address on the business's own domain, then info@/contact@ style addresses.
  return emails.sort((a, b) => score(b, siteHost) - score(a, siteHost));
}

function score(email: string, siteHost: string | null): number {
  let s = 0;
  const domain = email.split("@")[1];
  if (siteHost && domain === siteHost) s += 10;
  if (/^(info|contact|hello|office|admin|sales|book|appointments)@/.test(email)) s += 3;
  if (/^(noreply|no-reply|donotreply)@/.test(email)) s -= 20;
  return s;
}

function outdatedSignals(html: string, finalUrl: string): string[] {
  const signals: string[] = [];
  const thisYear = new Date().getFullYear();
  if (finalUrl.startsWith("http://")) signals.push("no HTTPS");
  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) signals.push("not mobile-friendly");
  const years = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi)].map((m) => Number(m[1]));
  if (years.length && Math.max(...years) <= thisYear - 4) signals.push(`copyright ${Math.max(...years)}`);
  if (/\.swf\b|<frameset|<marquee/i.test(html)) signals.push("very old tech");
  if (html.length < 1500) signals.push("almost empty page");
  return signals;
}

export async function enrich(website: string | null): Promise<Enrichment> {
  if (!website) return { websiteStatus: "none", email: null, signals: ["no website"] };
  const host = hostOf(website);
  if (host && SOCIAL_HOSTS.some((h) => host === h || host.endsWith("." + h))) {
    return { websiteStatus: "social_only", email: null, signals: [`only ${host}`] };
  }

  const home = await fetchText(website);
  if (!home) return { websiteStatus: "outdated", email: null, signals: ["site down or unreachable"] };

  const siteHost = hostOf(home.finalUrl);
  let emails = extractEmails(home.html, siteHost);
  if (!emails.length) {
    for (const path of ["/contact", "/contact-us", "/about"]) {
      const page = await fetchText(new URL(path, home.finalUrl).toString(), 6000);
      if (page) emails = extractEmails(page.html, siteHost);
      if (emails.length) break;
    }
  }

  const signals = outdatedSignals(home.html, home.finalUrl);
  // Two or more warning signs, or no HTTPS/mobile support, counts as outdated.
  const outdated = signals.length >= 2 || signals.includes("not mobile-friendly") || signals.includes("almost empty page");
  return { websiteStatus: outdated ? "outdated" : "good", email: emails[0] ?? null, signals };
}
