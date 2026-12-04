import { db } from "./db";

export async function unsubscribe(token: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const { data } = await db()
    .from("leads")
    .update({ status: "do_not_contact", next_send_at: null })
    .eq("unsubscribe_token", token)
    .select("name")
    .limit(1);
  return data?.[0]?.name ?? null;
}
