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

    const { data, error } = await supabase.rpc("get_daily_reminder");

    if (error) {
      // Fallback if RPC not migrated yet
      const { data: row, error: selectError } = await supabase
        .from("user_plans")
        .select("daily_reminder_enabled")
        .eq("user_id", user.id)
        .maybeSingle();

      if (selectError) {
        console.error("Reminder preference load failed:", error, selectError);
        return NextResponse.json(
          {
            error: "Unable to load reminder setting.",
            detail: selectError.message || error.message,
          },
          { status: 500 }
        );
      }

      return NextResponse.json(
        { enabled: Boolean(row?.daily_reminder_enabled) },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    return NextResponse.json(
      { enabled: Boolean(data) },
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

    const { data, error } = await supabase.rpc("set_daily_reminder", {
      p_enabled: enabled,
    });

    if (error) {
      console.error("Reminder preference save failed:", error);
      return NextResponse.json(
        {
          error: "Unable to save reminder setting.",
          detail: error.message,
          code: error.code,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { enabled: Boolean(data) },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
