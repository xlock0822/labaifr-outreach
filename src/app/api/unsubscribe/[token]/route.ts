import { unsubscribe } from "@/lib/unsubscribe";

// One-click unsubscribe (RFC 8058) used by Gmail/Yahoo's built-in "Unsubscribe" button.
export async function POST(_req: Request, ctx: RouteContext<"/api/unsubscribe/[token]">) {
  const { token } = await ctx.params;
  await unsubscribe(token);
  return new Response("Unsubscribed", { status: 200 });
}
