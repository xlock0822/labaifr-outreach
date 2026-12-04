import { config } from "./config";
import type { Lead } from "./db";

// Follow-up timing in days after the previous email. Step 1 = first email.
export const FOLLOW_UP_DAYS: Record<number, number> = { 1: 3, 2: 4 };
export const MAX_STEPS = 3;

function details(lead: Lead): string {
  return [
    `Business: ${lead.name}`,
    `City: ${lead.city ?? "Phoenix area"}`,
    `Type of business: ${lead.category ?? "local business"}`,
    lead.rating ? `Google rating: ${lead.rating} from ${lead.review_count ?? 0} reviews` : null,
    `Website situation: ${websiteLine(lead)}`,
  ].filter(Boolean).join("\n");
}

function websiteLine(lead: Lead): string {
  switch (lead.website_status) {
    case "none": return "no website found";
    case "social_only": return "only a social media page, no real website";
    case "outdated": return `has a website that looks outdated (${lead.notes ?? "old design"})`;
    default: return "has a website";
  }
}

export function stepBrief(lead: Lead, step: number): string {
  const portfolio = config.portfolioUrl();
  const base = details(lead);
  if (lead.lead_type === "app") {
    if (step === 1) return `${base}\n\nWrite the FIRST email. Offer a custom mobile app under their own brand in the App Store and Google Play, where clients can book, manage memberships or packages, and get reminders. Subscriptions run through the app stores. Mention past client apps at ${portfolio}. Ask for a 15-minute call.`;
    if (step === 2) return `${base}\n\nWrite a SHORT follow-up (under 60 words) to an email sent a few days ago with no reply. Add one new idea: push notifications that bring clients back without paying for ads. Ask if they'd like a quick sketch of what their app could include.`;
    return `${base}\n\nWrite a very short final follow-up (under 45 words). Say you'll leave it here, and they can reply any time if an app comes up in their plans.`;
  }
  if (step === 1) return `${base}\n\nWrite the FIRST email. Offer to build a simple, modern website so customers can find them on Google and call or request a quote from their phone. Mention a few examples at ${portfolio}. Sites typically run a few hundred to about a thousand dollars, but only mention price if it fits naturally. Ask for a 15-minute call.`;
  if (step === 2) return `${base}\n\nWrite a SHORT follow-up (under 60 words) to an email sent a few days ago with no reply. Offer a free mockup of their homepage with no commitment.`;
  return `${base}\n\nWrite a very short final follow-up (under 45 words). Say you'll assume now isn't the right time, and they can reply any time if a website moves up the list.`;
}

export function footer(lead: Lead): string {
  const lines = [
    "",
    `${config.senderName()}`,
    `${config.businessName()}${config.phone() ? " · " + config.phone() : ""}`,
    config.mailingAddress(),
    "",
    `Not interested? Unsubscribe here: ${config.appUrl()}/u/${lead.unsubscribe_token}`,
  ];
  return lines.join("\n");
}

export function interestedReply(name: string): string {
  return [
    `Thanks for getting back to me${name ? ", " + name : ""}!`,
    "",
    `You can grab any time that works for you here: ${config.bookingUrl()}`,
    "",
    "Looking forward to it.",
  ].join("\n");
}
