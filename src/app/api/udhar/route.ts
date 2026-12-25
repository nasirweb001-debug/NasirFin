import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function GET() {
  try {
    const { data, error } = await supabase
      .from("udhar_entries")
      .select("*, udhar_payments(*)")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json(data || []);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { person_name, phone, type, amount, due_date, notes } = body;

    if (!person_name || !type || !amount) {
      return NextResponse.json({ error: "person_name, type, and amount are required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("udhar_entries")
      .insert({
        person_name,
        phone: phone || null,
        type,
        amount: Number(amount),
        paid_amount: 0,
        due_date: due_date || null,
        status: "pending",
        notes: notes || null,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json(data, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, type, person_name, amount, due_date, phone, notes } = body;
    if (!id) {
      return NextResponse.json({ error: "Missing entry id" }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (type !== undefined) updates.type = type;
    if (person_name !== undefined) updates.person_name = person_name;
    if (amount !== undefined) updates.amount = Number(amount);
    if (due_date !== undefined) updates.due_date = due_date || null;
    if (phone !== undefined) updates.phone = phone || null;
    if (notes !== undefined) updates.notes = notes || null;

    const { data, error } = await supabase
      .from("udhar_entries")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ entry: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update entry";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing entry id" }, { status: 400 });
    }

    const { error } = await supabase
      .from("udhar_entries")
      .delete()
      .eq("id", id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete entry";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
