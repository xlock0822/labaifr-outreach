import { db, type Lead } from "@/lib/db";
import { config } from "@/lib/config";
import { writeEmail } from "@/lib/ai";
import { sendMail } from "@/lib/mailer";
import { footer, FOLLOW_UP_DAYS, MAX_STEPS } from "@/lib/templates";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Sends first emails and due follow-ups, up to the daily limit.
export async function sendEmails() {
  const supabase = db();
  const summary = { sent: 0, failed: 0, skipped: "" as string, errors: [] as string[] };

  if (!config.sendingEnabled()) {
    summary.skipped = "SENDING_ENABLED is not true; nothing sent.";
    await supabase.from("job_runs").insert({ job: "send-emails", summary });
    return summary;
  }

  // Count what already went out today (Phoenix time, UTC-7 all year) so reruns never exceed the limit.
  const PHX_OFFSET = 7 * 3_600_000;
  const startOfDay = new Date(Math.floor((Date.now() - PHX_OFFSET) / 86_400_000) * 86_400_000 + PHX_OFFSET);
  const { count: sentToday } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("direction", "out")
    .gte("created_at", startOfDay.toISOString());
  // Cap each run at 12 so it finishes well inside the function time limit; two runs a day cover the daily limit.
  const budget = Math.min(12, Math.max(0, config.dailySendLimit() - (sentToday ?? 0)));
  if (!budget) {
    summary.skipped = "Daily limit already reached.";
    return summary;
  }

  const now = new Date().toISOString();
  // Follow-ups first (they're time-sensitive), then new leads.
  const { data: followUps } = await supabase
    .from("leads").select("*")
    .eq("status", "emailed").lte("next_send_at", now).lt("step", MAX_STEPS)
    .order("next_send_at").limit(budget);
  const remaining = budget - (followUps?.length ?? 0);
  const { data: fresh } = remaining > 0
    ? await supabase.from("leads").select("*").eq("status", "queued").not("email", "is", null)
        .order("review_count", { ascending: false, nullsFirst: false }).limit(remaining)
    : { data: [] };

  for (const lead of [...(followUps ?? []), ...(fresh ?? [])] as Lead[]) {
    // Never email the same address twice from different leads, and respect opt-outs.
    const { data: blocked } = await supabase
      .from("leads").select("id")
      .ilike("email", lead.email!)
      .in("status", ["do_not_contact", "bounced", "replied", "interested", "meeting_booked", "won", "lost"])
      .limit(1);
    if (blocked?.length) {
      await supabase.from("leads").update({ status: "skipped", notes: "Same email as another lead that already responded or opted out" }).eq("id", lead.id);
      continue;
    }

    const step = lead.step + 1;
    try {
      const email = await writeEmail(lead, step);
      const subject = step === 1 ? email.subject : `Re: ${(await firstSubject(lead.id)) ?? email.subject}`;
      const text = `${email.body.trim()}\n${footer(lead)}`;
      const unsubscribeUrl = `${config.appUrl()}/api/unsubscribe/${lead.unsubscribe_token}`;
      const messageId = await sendMail({ to: lead.email!, subject, text, unsubscribeUrl });

      await supabase.from("messages").insert({ lead_id: lead.id, direction: "out", step, subject, body: text, smtp_message_id: messageId });
      const nextDays = FOLLOW_UP_DAYS[step];
      await supabase.from("leads").update({
        status: "emailed",
        step,
        last_contact_at: new Date().toISOString(),
        next_send_at: nextDays ? new Date(Date.now() + nextDays * 86_400_000).toISOString() : null,
      }).eq("id", lead.id);
      summary.sent++;
      await sleep(2000 + Math.random() * 3000); // space sends out a little
    } catch (e) {
      summary.failed++;
      summary.errors.push(`${lead.name}: ${(e as Error).message}`);
    }
  }

  await supabase.from("job_runs").insert({ job: "send-emails", summary });
  return summary;
}

async function firstSubject(leadId: string): Promise<string | null> {
  const { data } = await db().from("messages").select("subject").eq("lead_id", leadId).eq("direction", "out").eq("step", 1).limit(1);
  return data?.[0]?.subject?.replace(/^Re:\s*/i, "") ?? null;
}
