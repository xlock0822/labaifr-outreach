import { findLeads } from "@/jobs/findLeads";
import { sendEmails } from "@/jobs/sendEmails";
import { checkReplies } from "@/jobs/checkReplies";

export const maxDuration = 300;

const JOBS = {
  "find-leads": findLeads,
  "send-emails": sendEmails,
  "check-replies": checkReplies,
} as const;

// Called by Vercel Schedules (see vercel.json). Protected by CRON_SECRET.
async function handle(request: Request, ctx: RouteContext<"/api/jobs/[job]">) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { job } = await ctx.params;
  const run = JOBS[job as keyof typeof JOBS];
  if (!run) return new Response("Unknown job", { status: 404 });
  try {
    return Response.json(await run());
  } catch (e) {
    console.error(`[job:${job}]`, e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
