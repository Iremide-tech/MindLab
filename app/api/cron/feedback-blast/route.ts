import { NextResponse } from "next/server";
import { sendImprovementFeedbackEmail } from "@/lib/feedback/email";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorized(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;
  const authHeader = request.headers.get("authorization");
  if (authHeader === `Bearer ${cronSecret}`) return true;
  const url = new URL(request.url);
  return url.searchParams.get("secret") === cronSecret;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const siteOrigin = getSiteUrl();
    const dashboardUrl = new URL("/workspaces", siteOrigin).toString();

    const emails: string[] = [];
    let page = 1;
    const perPage = 100;

    // Paginate through Auth users
    for (;;) {
      const { data, error } = await admin.auth.admin.listUsers({
        page,
        perPage,
      });

      if (error) {
        console.error("Failed to list users for feedback blast:", error);
        return NextResponse.json({ error: "Failed to list users." }, { status: 500 });
      }

      const batch = data?.users ?? [];
      for (const user of batch) {
        if (user.email) emails.push(user.email);
      }

      if (batch.length < perPage) break;
      page += 1;
      if (page > 20) break; // safety cap
    }

    // De-dupe
    const uniqueEmails = Array.from(new Set(emails.map((e) => e.toLowerCase())));

    if (uniqueEmails.length === 0) {
      return NextResponse.json({ sent: 0, skipped: 0, total: 0 });
    }

    let sent = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const email of uniqueEmails) {
      try {
        await sendImprovementFeedbackEmail({
          recipientEmail: email,
          dashboardUrl,
        });
        sent += 1;
      } catch (err) {
        skipped += 1;
        const message = err instanceof Error ? err.message : "unknown";
        errors.push(`${email}: ${message}`);
        console.error("Feedback email failed for", email, err);
      }
    }

    return NextResponse.json({
      sent,
      skipped,
      total: uniqueEmails.length,
      errors: errors.slice(0, 10),
    });
  } catch (error) {
    console.error("Feedback blast failed:", error);
    return NextResponse.json({ error: "Feedback blast failed." }, { status: 500 });
  }
}
