import { unsubscribe } from "@/lib/unsubscribe";

export const instant = false;

export default async function UnsubscribePage({ params }: PageProps<"/u/[token]">) {
  const { token } = await params;
  const name = await unsubscribe(token);
  return (
    <main className="mx-auto max-w-md p-10 text-center">
      <h1 className="text-xl font-semibold">You&apos;re unsubscribed</h1>
      <p className="mt-3 text-gray-600">
        {name ? `${name} won't receive any more emails from us.` : "You won't receive any more emails from us."} Sorry for the bother!
      </p>
    </main>
  );
}
