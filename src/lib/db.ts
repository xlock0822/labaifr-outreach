import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "./config";

let client: SupabaseClient | null = null;

// Server-only client using the secret key. Never import this from client components.
export function db(): SupabaseClient {
  if (!client) {
    client = createClient(config.supabaseUrl(), config.supabaseSecretKey(), {
      auth: { persistSession: false },
    });
  }
  return client;
}

export type LeadStatus =
  | "new" | "skipped" | "queued" | "emailed" | "replied" | "interested"
  | "meeting_booked" | "proposal_sent" | "won" | "lost" | "do_not_contact" | "bounced";

export type WebsiteStatus = "unknown" | "none" | "outdated" | "social_only" | "good";

export interface Lead {
  id: string;
  place_id: string | null;
  name: string;
  city: string | null;
  category: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  website_status: WebsiteStatus;
  lead_type: "website" | "app" | null;
  rating: number | null;
  review_count: number | null;
  status: LeadStatus;
  step: number;
  next_send_at: string | null;
  last_contact_at: string | null;
  enriched_at: string | null;
  deal_value: number | null;
  notes: string | null;
  unsubscribe_token: string;
  created_at: string;
}
