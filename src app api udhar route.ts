import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// GET all udhar entries with their part payments
export async function GET() {
  try {
    const { data, error } = await supabase
      .from("udhar_entries")
      .select("*, udhar_payments(*)")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(data || []);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}

// POST create a new udhar entry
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

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(data, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}
