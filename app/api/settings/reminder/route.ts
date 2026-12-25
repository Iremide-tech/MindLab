import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
    }

    const { data, error } = await supabase
      .from("user_plans")
      .select("daily_reminder_enabled")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Reminder preference load failed:", error);
      return NextResponse.json({ error: "Unable to load reminder setting." }, { status: 500 });
    }

    return NextResponse.json(
      { enabled: Boolean(data?.daily_reminder_enabled) },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const enabled =
      body && typeof body === "object" && "enabled" in body
        ? Boolean((body as { enabled?: unknown }).enabled)
        : null;

    if (enabled === null) {
      return NextResponse.json({ error: "enabled (boolean) is required." }, { status: 400 });
    }

    // Ensure a plan row exists, then set the flag
    const { error: upsertError } = await supabase.from("user_plans").upsert(
      {
        user_id: user.id,
        plan_code: "free",
        status: "active",
        provider: "manual",
        daily_reminder_enabled: enabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (upsertError) {
      // If upsert conflicts with plan_code constraints on existing paid rows,
      // fall back to update-only of the reminder flag.
      const { error: updateError } = await supabase
        .from("user_plans")
        .update({
          daily_reminder_enabled: enabled,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id);

      if (updateError) {
        console.error("Reminder preference save failed:", upsertError, updateError);
        // Try RPC-style path: insert minimal then update
        const { error: insertError } = await supabase.from("user_plans").insert({
          user_id: user.id,
          plan_code: "free",
          status: "active",
          provider: "manual",
          daily_reminder_enabled: enabled,
        });
        if (insertError) {
          console.error("Reminder insert failed:", insertError);
          return NextResponse.json(
            { error: "Unable to save reminder setting." },
            { status: 500 }
          );
        }
      }
    }

    return NextResponse.json(
      { enabled },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
