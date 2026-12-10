import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function canAccessMap(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  mapId: string
) {
  const { data: owned } = await supabase
    .from("research_maps")
    .select("id")
    .eq("id", mapId)
    .eq("user_id", userId)
    .maybeSingle();
  if (owned) return true;
  const { data: member } = await supabase
    .from("research_map_members")
    .select("map_id")
    .eq("map_id", mapId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(member);
}

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
    }

    const mapId = new URL(request.url).searchParams.get("mapId");
    if (!mapId || !uuidPattern.test(mapId)) {
      return NextResponse.json({ error: "A valid mapId is required." }, { status: 400 });
    }

    if (!(await canAccessMap(supabase, user.id, mapId))) {
      return NextResponse.json(
        { error: "You do not have access to this workspace." },
        { status: 403 }
      );
    }

    const { data, error } = await supabase
      .from("research_map_messages")
      .select("id, body, user_id, created_at")
      .eq("map_id", mapId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error(error);
      return NextResponse.json({ error: "Could not load messages." }, { status: 500 });
    }

    const userIds = [...new Set((data ?? []).map((m) => m.user_id))];
    const emailById: Record<string, string | null> = {};
    if (userIds.length > 0) {
      const { data: members } = await supabase
        .from("research_map_members")
        .select("user_id, email")
        .eq("map_id", mapId)
        .in("user_id", userIds);
      for (const m of members ?? []) {
        emailById[m.user_id] = m.email ?? null;
      }
    }

    const messages = (data ?? [])
      .map((m) => ({
        ...m,
        email: emailById[m.user_id] ?? (m.user_id === user.id ? user.email : null),
      }))
      .reverse();

    return NextResponse.json({ messages });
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
    const input = body as Record<string, unknown>;
    const mapId = input.mapId;
    const text = input.body;

    if (typeof mapId !== "string" || !uuidPattern.test(mapId)) {
      return NextResponse.json({ error: "A valid mapId is required." }, { status: 400 });
    }
    if (typeof text !== "string" || !text.trim() || text.trim().length > 2000) {
      return NextResponse.json(
        { error: "Message must be 1–2000 characters." },
        { status: 400 }
      );
    }

    if (!(await canAccessMap(supabase, user.id, mapId))) {
      return NextResponse.json(
        { error: "You do not have access to this workspace." },
        { status: 403 }
      );
    }

    const { data, error } = await supabase
      .from("research_map_messages")
      .insert({
        map_id: mapId,
        user_id: user.id,
        body: text.trim(),
      })
      .select("id, body, user_id, created_at")
      .single();

    if (error) {
      console.error(error);
      return NextResponse.json({ error: "Could not send message." }, { status: 500 });
    }

    return NextResponse.json({
      message: { ...data, email: user.email ?? null },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
