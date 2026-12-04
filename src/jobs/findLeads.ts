import { db, type Lead } from "@/lib/db";
import { config } from "@/lib/config";
import { searchPlaces, cityFromAddress } from "@/lib/places";
import { enrich } from "@/lib/enrich";

const TARGET_CITIES = ["Phoenix", "Scottsdale", "Tempe", "Mesa", "Chandler", "Gilbert", "Glendale"];

// 1) Run a few Google Maps searches (least recently run first) and save new businesses.
// 2) Check websites and find emails for businesses not yet checked.
export async function findLeads() {
  const supabase = db();
  const summary = { searches: 0, found: 0, inserted: 0, enriched: 0, queued: 0, errors: [] as string[] };

  const { data: queue, error } = await supabase
    .from("search_queue")
    .select("*")
    .order("last_run_at", { ascending: true, nullsFirst: true })
    .limit(config.searchesPerRun());
  if (error) throw error;

  for (const q of queue ?? []) {
    try {
      const places = await searchPlaces(`${q.category} in ${q.city}, AZ`);
      summary.searches++;
      summary.found += places.length;
      const rows = places
        .filter((p) => p.businessStatus !== "CLOSED_PERMANENTLY")
        .map((p) => {
          const city = cityFromAddress(p.address);
          return {
            place_id: p.id,
            name: p.name,
            city: city && TARGET_CITIES.includes(city) ? city : city ?? q.city,
            category: q.category,
            address: p.address,
            phone: p.phone,
            website: p.website,
            rating: p.rating,
            review_count: p.reviewCount,
            lead_type: q.lead_type_hint,
          };
        })
        .filter((r) => TARGET_CITIES.includes(r.city));
      if (rows.length) {
        const { data: inserted, error: insErr } = await supabase
          .from("leads")
          .upsert(rows, { onConflict: "place_id", ignoreDuplicates: true })
          .select("id");
        if (insErr) throw insErr;
        summary.inserted += inserted?.length ?? 0;
      }
      await supabase
        .from("search_queue")
        .update({ last_run_at: new Date().toISOString(), runs: (q.runs ?? 0) + 1 })
        .eq("id", q.id);
    } catch (e) {
      summary.errors.push(`${q.category} / ${q.city}: ${(e as Error).message}`);
    }
  }

  // Enrich up to 40 unchecked leads per run (keeps the job well under the time limit).
  const { data: toEnrich } = await supabase
    .from("leads")
    .select("*")
    .is("enriched_at", null)
    .limit(40);

  await Promise.all(
    (toEnrich as Lead[] | null ?? []).map(async (lead) => {
      const r = await enrich(lead.website);
      summary.enriched++;
      // Website leads: only businesses with no site, a social page only, or an outdated site.
      // App leads: any booking/membership business we can email.
      let status: Lead["status"] = "new";
      let leadType = lead.lead_type;
      if (r.websiteStatus === "good" && lead.lead_type === "website") status = "skipped";
      if (r.websiteStatus !== "good" && lead.lead_type === "app") leadType = "website";
      if (status === "new" && r.email) {
        status = "queued";
        summary.queued++;
      }
      await supabase
        .from("leads")
        .update({
          website_status: r.websiteStatus,
          email: r.email,
          lead_type: leadType,
          status,
          notes: r.signals.join(", ") || null,
          enriched_at: new Date().toISOString(),
        })
        .eq("id", lead.id);
    }),
  );

  await supabase.from("job_runs").insert({ job: "find-leads", summary });
  return summary;
}
