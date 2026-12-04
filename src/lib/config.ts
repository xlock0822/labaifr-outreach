// Central config. Every value comes from environment variables (see .env.example).
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const config = {
  supabaseUrl: () => required("SUPABASE_URL"),
  supabaseSecretKey: () => required("SUPABASE_SECRET_KEY"),
  googleMapsKey: () => required("GOOGLE_MAPS_API_KEY"),

  smtp: () => ({
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 465),
    user: required("MAIL_USER"),
    pass: required("MAIL_APP_PASSWORD"),
  }),
  imap: () => ({
    host: process.env.IMAP_HOST ?? "imap.gmail.com",
    port: Number(process.env.IMAP_PORT ?? 993),
    user: required("MAIL_USER"),
    pass: required("MAIL_APP_PASSWORD"),
  }),

  senderName: () => process.env.SENDER_NAME ?? "Xavier",
  businessName: () => process.env.BUSINESS_NAME ?? "LABAIFR",
  mailingAddress: () => required("BUSINESS_MAILING_ADDRESS"),
  portfolioUrl: () => required("PORTFOLIO_URL"),
  bookingUrl: () => required("BOOKING_URL"),
  ownerEmail: () => required("OWNER_EMAIL"),
  appUrl: () => required("APP_URL"),
  phone: () => process.env.BUSINESS_PHONE ?? "",

  aiModel: () => process.env.AI_MODEL ?? "anthropic/claude-haiku-5.5",
  dailySendLimit: () => Number(process.env.DAILY_SEND_LIMIT ?? 25),
  searchesPerRun: () => Number(process.env.SEARCHES_PER_RUN ?? 6),
  // Safety switch: nothing is sent until this is exactly "true".
  sendingEnabled: () => process.env.SENDING_ENABLED === "true",
  timezone: "America/Phoenix",
};
