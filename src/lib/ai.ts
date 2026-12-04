import { generateText, Output } from "ai";
import { z } from "zod";
import { config } from "./config";
import type { Lead } from "./db";
import { stepBrief } from "./templates";

// Uses Vercel AI Gateway (auth via OIDC on Vercel, or AI_GATEWAY_API_KEY locally).
export async function writeEmail(lead: Lead, step: number): Promise<{ subject: string; body: string }> {
  const brief = stepBrief(lead, step);
  const { output } = await generateText({
    model: config.aiModel(),
    output: Output.object({
      schema: z.object({
        subject: z.string().describe("Short, plain subject line. No clickbait, no emojis."),
        body: z.string().describe("Plain-text email body without signature or footer."),
      }),
    }),
    system: [
      `You write short, friendly cold emails for ${config.businessName()}, a small web and app studio in the Phoenix area run by ${config.senderName()}.`,
      "Rules: under 110 words. Plain text, no markdown, no links except the ones provided. Sound like a real local person, not marketing copy.",
      "Never invent facts about the business. Only use the details given. Never claim to have worked with them before.",
      "Do not include a signature, phone number, address or unsubscribe line; those are added automatically.",
    ].join("\n"),
    prompt: brief,
  });
  return output;
}

export type ReplyKind = "interested" | "question" | "not_now" | "unsubscribe" | "auto_reply" | "other";

export async function classifyReply(text: string): Promise<{ kind: ReplyKind; summary: string }> {
  const { output } = await generateText({
    model: config.aiModel(),
    output: Output.object({
      schema: z.object({
        kind: z.enum(["interested", "question", "not_now", "unsubscribe", "auto_reply", "other"]),
        summary: z.string().describe("One sentence summary of the reply."),
      }),
    }),
    system:
      "Classify a reply to a cold email offering website or app development. " +
      "interested = wants to talk, get a quote, or see more. question = asks something without clearly saying yes. " +
      "not_now = polite no or maybe later. unsubscribe = asks to stop, remove, or is hostile. " +
      "auto_reply = out-of-office or automated. other = anything else.",
    prompt: text.slice(0, 4000),
  });
  return output;
}
