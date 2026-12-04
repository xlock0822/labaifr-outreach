"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { findLeads } from "@/jobs/findLeads";
import { sendEmails } from "@/jobs/sendEmails";
import { checkReplies } from "@/jobs/checkReplies";

const STATUSES = ["new","skipped","queued","emailed","replied","interested","meeting_booked","proposal_sent","won","lost","do_not_contact","bounced"];

export async function updateLead(formData: FormData) {
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  const dealRaw = String(formData.get("deal_value") ?? "").replace(/[$,]/g, "");
  if (!STATUSES.includes(status)) throw new Error("Bad status");
  await db().from("leads").update({
    status,
    deal_value: dealRaw ? Number(dealRaw) : null,
    ...(["queued","emailed"].includes(status) ? {} : { next_send_at: null }),
  }).eq("id", id);
  revalidatePath("/");
}

export async function runJob(formData: FormData) {
  const job = String(formData.get("job"));
  if (job === "find-leads") await findLeads();
  else if (job === "send-emails") await sendEmails();
  else if (job === "check-replies") await checkReplies();
  revalidatePath("/");
}
