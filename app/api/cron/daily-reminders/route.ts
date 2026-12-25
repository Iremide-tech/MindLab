import { NextResponse } from "next/server";
import { sendDailyReminderEmail } from "@/lib/reminders/email";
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
    const settingsUrl = new URL("/workspaces?reminder=1", siteOrigin).toString();

    const { data: optedIn, error: plansError } = await admin
      .from("user_plans")
      .select("user_id")
      .eq("daily_reminder_enabled", true);

    if (plansError) {
      console.error("Failed to load reminder recipients:", plansError);
      return NextResponse.json({ error: "Failed to load recipients." }, { status: 500 });
    }

    const userIds = (optedIn ?? []).map((row) => row.user_id as string);
    if (userIds.length === 0) {
      return NextResponse.json({ sent: 0, skipped: 0, total: 0 });
    }

    let sent = 0;
    let skipped = 0;
    const errors: string[] = [];

    // Resolve emails via Auth Admin API in batches
    for (const userId of userIds) {
      try {
        const { data, error } = await admin.auth.admin.getUserById(userId);
        if (error || !data?.user?.email) {
          skipped += 1;
          continue;
        }
        await sendDailyReminderEmail({
          recipientEmail: data.user.email,
          dashboardUrl,
          settingsUrl,
        });
        sent += 1;
      } catch (err) {
        skipped += 1;
        const message = err instanceof Error ? err.message : "unknown";
        errors.push(`${userId}: ${message}`);
        console.error("Daily reminder failed for", userId, err);
      }
    }

    return NextResponse.json({
      sent,
      skipped,
      total: userIds.length,
      errors: errors.slice(0, 10),
    });
  } catch (error) {
    console.error("Daily reminder cron failed:", error);
    return NextResponse.json({ error: "Cron job failed." }, { status: 500 });
  }
}
