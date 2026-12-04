import { NextResponse, type NextRequest } from "next/server";

// Simple password protection for the dashboard. Unsubscribe pages and job routes stay reachable.
export function proxy(request: NextRequest) {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) return new NextResponse("Set DASHBOARD_PASSWORD to use the dashboard.", { status: 503 });
  const header = request.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    const [, pass] = atob(encoded).split(":");
    if (pass === password) return NextResponse.next();
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="LABAIFR Outreach"' },
  });
}

export const config = {
  matcher: ["/((?!api/jobs|api/unsubscribe|u/|_next|favicon.ico).*)"],
};
