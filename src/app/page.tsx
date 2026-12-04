import Link from "next/link";
import { db, type Lead } from "@/lib/db";
import { updateLead, runJob } from "./actions";

export const maxDuration = 300;
// Private dashboard: render on each request instead of prerendering.
export const instant = false;

const STATUS_ORDER = ["queued","emailed","replied","interested","meeting_booked","proposal_sent","won","lost","new","skipped","do_not_contact","bounced"];
const LABEL: Record<string, string> = {
  new: "New (no email: call list)", skipped: "Skipped", queued: "Queued to email", emailed: "Emailed",
  replied: "Replied", interested: "Interested", meeting_booked: "Meeting booked", proposal_sent: "Proposal sent",
  won: "Won", lost: "Lost", do_not_contact: "Do not contact", bounced: "Bounced",
};

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const filter = typeof sp.status === "string" ? sp.status : "active";
  const supabase = db();

  const { data: all } = await supabase.from("leads").select("status, deal_value");
  const counts: Record<string, number> = {};
  let won = 0;
  for (const l of all ?? []) {
    counts[l.status] = (counts[l.status] ?? 0) + 1;
    if (l.status === "won") won += Number(l.deal_value ?? 0);
  }
  const contacted = ["emailed","replied","interested","meeting_booked","proposal_sent","won","lost"].reduce((n, s) => n + (counts[s] ?? 0), 0);

  let q = supabase.from("leads").select("*").order("updated_at", { ascending: false }).limit(200);
  if (filter === "active") q = q.in("status", ["replied", "interested", "meeting_booked", "proposal_sent"]);
  else if (filter !== "all") q = q.eq("status", filter);
  const { data: leads } = await q;

  const { data: runs } = await supabase.from("job_runs").select("*").order("created_at", { ascending: false }).limit(5);

  return (
    <main className="mx-auto max-w-7xl p-6 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">LABAIFR Outreach</h1>
        <form action={runJob} className="flex gap-2">
          {["find-leads", "send-emails", "check-replies"].map((j) => (
            <button key={j} name="job" value={j} className="rounded border px-3 py-1.5 hover:bg-gray-100">Run {j.replace("-", " ")}</button>
          ))}
        </form>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Total leads" value={all?.length ?? 0} />
        <Stat label="Emailed" value={contacted} />
        <Stat label="Interested + meetings" value={(counts.interested ?? 0) + (counts.meeting_booked ?? 0)} />
        <Stat label="Won revenue" value={`$${won.toLocaleString()}`} />
      </section>

      <nav className="mt-6 flex flex-wrap gap-2">
        {["active", "all", ...STATUS_ORDER].map((s) => (
          <Link key={s} href={`/?status=${s}`} className={`rounded-full border px-3 py-1 ${filter === s ? "bg-black text-white" : ""}`}>
            {s === "active" ? "Needs attention" : s === "all" ? "All" : LABEL[s]} {s in counts ? `(${counts[s]})` : ""}
          </Link>
        ))}
      </nav>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b bg-gray-50 text-left">
              {["Business", "City", "Type", "Website", "Contact", "Step", "Status / deal"].map((h) => <th key={h} className="p-2">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {((leads as Lead[] | null) ?? []).map((l) => (
              <tr key={l.id} className="border-b align-top">
                <td className="p-2"><div className="font-medium">{l.name}</div><div className="text-gray-500">{l.category}</div></td>
                <td className="p-2">{l.city}</td>
                <td className="p-2">{l.lead_type}</td>
                <td className="p-2">{l.website_status}{l.notes ? <div className="text-gray-500">{l.notes}</div> : null}</td>
                <td className="p-2"><div>{l.email}</div><div className="text-gray-500">{l.phone}</div></td>
                <td className="p-2">{l.step}/3</td>
                <td className="p-2">
                  <form action={updateLead} className="flex gap-1">
                    <input type="hidden" name="id" value={l.id} />
                    <select name="status" defaultValue={l.status} className="rounded border p-1">
                      {STATUS_ORDER.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
                    </select>
                    <input name="deal_value" defaultValue={l.deal_value ?? ""} placeholder="$" className="w-20 rounded border p-1" />
                    <button className="rounded border px-2">Save</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!leads?.length && <p className="p-6 text-center text-gray-500">No leads here yet.</p>}
      </div>

      <section className="mt-8">
        <h2 className="font-semibold">Recent runs</h2>
        <ul className="mt-2 space-y-1 text-gray-600">
          {(runs ?? []).map((r) => (
            <li key={r.id}><span className="font-mono">{new Date(r.created_at).toLocaleString("en-US", { timeZone: "America/Phoenix" })}</span> · {r.job} · {JSON.stringify(r.summary)}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded border p-4">
      <div className="text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}
