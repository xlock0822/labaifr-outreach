import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { db, type Lead } from "@/lib/db";
import { config } from "@/lib/config";
import { classifyReply } from "@/lib/ai";
import { sendMail } from "@/lib/mailer";
import { interestedReply } from "@/lib/templates";

// Reads new inbox mail, matches it to leads, classifies it, and acts on it.
export async function checkReplies() {
  const supabase = db();
  const summary = { checked: 0, matched: 0, interested: 0, unsubscribed: 0, bounced: 0, errors: [] as string[] };
  const imap = config.imap();
  const client = new ImapFlow({ host: imap.host, port: imap.port, secure: true, auth: { user: imap.user, pass: imap.pass }, logger: false });

  await client.connect();
  const lock = await client.getMailboxLock("INBOX");
  try {
    const since = new Date(Date.now() - 3 * 86_400_000);
    const uids = (await client.search({ since }, { uid: true })) || [];
    for await (const msg of client.fetch(uids, { source: true, envelope: true }, { uid: true })) {
      summary.checked++;
      if (!msg.source) continue;
      const parsed = await simpleParser(msg.source);
      const messageId = parsed.messageId ?? `uid-${msg.uid}`;

      // Skip anything already processed.
      const { data: seen } = await supabase.from("messages").select("id").eq("smtp_message_id", messageId).limit(1);
      if (seen?.length) continue;

      const from = parsed.from?.value?.[0]?.address?.toLowerCase() ?? "";
      const text = (parsed.text ?? "").split(/\n>|\nOn .+wrote:/)[0].trim();

      // Bounces: find the failed recipient in the bounce body.
      if (/mailer-daemon|postmaster/i.test(from)) {
        const failed = (parsed.text ?? "").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.toLowerCase();
        if (failed) {
          const { data: hit } = await supabase.from("leads").select("id").ilike("email", failed).limit(1);
          if (hit?.length) {
            await supabase.from("leads").update({ status: "bounced", next_send_at: null }).eq("id", hit[0].id);
            await supabase.from("messages").insert({ lead_id: hit[0].id, direction: "in", subject: parsed.subject, body: "Bounce", smtp_message_id: messageId, classification: "bounce" });
            summary.bounced++;
          }
        }
        continue;
      }

      const { data: leads } = await supabase.from("leads").select("*").ilike("email", from).limit(1);
      const lead = (leads as Lead[] | null)?.[0];
      if (!lead) continue;
      summary.matched++;

      const { kind, summary: gist } = await classifyReply(`Subject: ${parsed.subject ?? ""}\n\n${text}`);
      await supabase.from("messages").insert({ lead_id: lead.id, direction: "in", subject: parsed.subject, body: text.slice(0, 10000), smtp_message_id: messageId, classification: kind });

      if (kind === "auto_reply") continue;

      const updates: Partial<Lead> = { next_send_at: null, last_contact_at: new Date().toISOString() };
      if (kind === "unsubscribe") {
        updates.status = "do_not_contact";
        summary.unsubscribed++;
      } else if (kind === "not_now") {
        updates.status = "lost";
      } else if (kind === "interested") {
        updates.status = "interested";
        summary.interested++;
        try {
          const firstName = parsed.from?.value?.[0]?.name?.split(" ")[0] ?? "";
          const subject = parsed.subject?.startsWith("Re:") ? parsed.subject : `Re: ${parsed.subject ?? ""}`;
          const body = interestedReply(firstName);
          const sentId = await sendMail({ to: from, subject, text: body, inReplyTo: parsed.messageId });
          await supabase.from("messages").insert({ lead_id: lead.id, direction: "out", subject, body, smtp_message_id: sentId, classification: "booking_link" });
        } catch (e) {
          summary.errors.push(`booking reply to ${lead.name}: ${(e as Error).message}`);
        }
      } else {
        updates.status = "replied";
      }
      await supabase.from("leads").update(updates).eq("id", lead.id);

      // Heads-up to the owner for anything a person should look at.
      if (kind !== "unsubscribe") {
        try {
          await sendMail({
            to: config.ownerEmail(),
            subject: `[${kind.replace("_", " ")}] ${lead.name} replied`,
            text: `${gist}\n\n${lead.name} (${lead.city ?? ""}, ${lead.category ?? ""})\nPhone: ${lead.phone ?? "n/a"}\nEmail: ${lead.email}\n\nTheir reply:\n${text.slice(0, 2000)}\n\n${kind === "interested" ? "They were sent your booking link automatically." : "Reply to them from your inbox."}\n\nDashboard: ${config.appUrl()}`,
          });
        } catch (e) {
          summary.errors.push(`owner alert: ${(e as Error).message}`);
        }
      }
    }
  } finally {
    lock.release();
    await client.logout();
  }

  await supabase.from("job_runs").insert({ job: "check-replies", summary });
  return summary;
}
