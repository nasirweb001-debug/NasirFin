import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getIndiaTodayIso } from "@/lib/format";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const updates: Record<string, unknown> = {};

    if (body.title !== undefined) updates.title = String(body.title).trim();
    if (body.group_tag !== undefined) updates.group_tag = String(body.group_tag).trim() || "Personal";
    if (body.lender !== undefined) updates.lender = body.lender ? String(body.lender).trim() : null;
    if (body.notes !== undefined) updates.notes = body.notes ? String(body.notes).trim() : null;
    if (body.status === "Closed" || body.status === "Active") {
      updates.status = body.status;
      updates.closed_date = body.status === "Closed" ? getIndiaTodayIso() : null;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.from("loans").update(updates).eq("id", id).select().single();
    if (error) throw error;

    return NextResponse.json({ loan: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update loan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("loans").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete loan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
