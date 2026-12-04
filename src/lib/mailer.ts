import nodemailer from "nodemailer";
import { config } from "./config";

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function transport() {
  if (!transporter) {
    const s = config.smtp();
    transporter = nodemailer.createTransport({
      host: s.host,
      port: s.port,
      secure: s.port === 465,
      auth: { user: s.user, pass: s.pass },
    });
  }
  return transporter;
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  text: string;
  unsubscribeUrl?: string;
  inReplyTo?: string;
}): Promise<string> {
  const from = `"${config.senderName()} at ${config.businessName()}" <${config.smtp().user}>`;
  const headers: Record<string, string> = {};
  if (opts.unsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${opts.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  const info = await transport().sendMail({
    from,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    headers,
    ...(opts.inReplyTo ? { inReplyTo: opts.inReplyTo, references: opts.inReplyTo } : {}),
  });
  return info.messageId;
}
