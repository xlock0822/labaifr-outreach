# LABAIFR Outreach

Finds Phoenix-area businesses that need a website or an app, emails them, follows up, and handles replies. You only take the calls that get booked.

## How it works

| Job | When (Phoenix time) | What it does |
| --- | --- | --- |
| `find-leads` | Weekdays 6:00 AM | Runs 6 Google Maps searches (category × city, oldest first), saves new businesses, checks each website (none, social only, outdated, good) and pulls an email from the site. |
| `send-emails` | Weekdays 9:00 and 10:30 AM | Sends up to `DAILY_SEND_LIMIT` emails a day: first emails, then follow-ups on day 3 and day 7. Claude writes each email from the briefs in `src/lib/templates.ts`. |
| `check-replies` | Every 30 min, 7 AM to 7 PM | Reads the inbox, matches replies to leads, and sorts them. Interested replies get your booking link automatically. Unsubscribes and bounces are stopped, and you get an email about anything that needs a person. |

Who gets emailed:

- **Website leads:** businesses with no website, only a social page, or an outdated site, *and* an email found on their site. No-website businesses rarely list an email, so they show in the dashboard as a call list.
- **App leads:** gyms, studios, salons, barbers, med spas, tutoring and grooming businesses with a working site and an email.

Every email includes your name, mailing address and an unsubscribe link, and has one-click unsubscribe headers (CAN-SPAM and Gmail/Yahoo sender rules). The system never sends texts and never makes calls.

## Setup

1. **Supabase:** project `labaifr-outreach` (schema already applied). Copy the URL and a **secret** key from Project Settings > API Keys.
2. **Google Maps:** in Google Cloud, create a project, enable **Places API (New)**, and create an API key restricted to that API.
3. **Sending mailbox:** use a separate domain (for example `getlabaifr.com`) with a Google Workspace inbox. Set up SPF, DKIM and DMARC for it, turn on 2-Step Verification, and create an **App Password**. Let the new inbox warm up for 2 to 3 weeks with low volume before raising `DAILY_SEND_LIMIT`.
4. **Vercel:** import this repo, add every variable from `.env.example`, and deploy. The AI Gateway authenticates automatically on Vercel.
5. Open the dashboard (any username, `DASHBOARD_PASSWORD`). Press **Run find leads** and review what comes in.
6. When you're happy, set `SENDING_ENABLED=true` and redeploy.

## Local development

```bash
cp .env.example .env.local   # fill it in, including AI_GATEWAY_API_KEY
npm install
npm run dev
```

Trigger a job locally: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/jobs/find-leads`

## Changing what it does

- **Search categories and cities:** rows in the `search_queue` table.
- **Email wording:** `src/lib/templates.ts`.
- **Volume:** `DAILY_SEND_LIMIT` and `SEARCHES_PER_RUN`.
- **Schedules:** `vercel.json`.
