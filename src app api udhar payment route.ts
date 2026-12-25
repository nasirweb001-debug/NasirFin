import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// POST add a part payment (or full settlement) for an udhar entry
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { udhar_id, amount, paid_date, note } = body;
    const payAmt = Number(amount);

    if (!udhar_id || !payAmt || payAmt <= 0) {
      return NextResponse.json({ error: "Valid udhar_id and amount are required" }, { status: 400 });
    }

    // 1. Fetch current entry
    const { data: entry, error: fetchErr } = await supabase
      .from("udhar_entries")
      .select("*")
      .eq("id", udhar_id)
      .single();

    if (fetchErr || !entry) {
      return NextResponse.json({ error: "Udhar entry not found" }, { status: 404 });
    }

    const remaining = Number(entry.amount) - Number(entry.paid_amount || 0);
    if (payAmt > remaining) {
      return NextResponse.json(
        { error: `Amount remaining balance (₹${remaining}) se zyada hai` },
        { status: 400 }
      );
    }

    // 2. Insert payment history row
    const { error: payErr } = await supabase.from("udhar_payments").insert({
      udhar_id,
      amount: payAmt,
      paid_date: paid_date || new Date().toISOString().split("T")[0],
      note: note || null,
    });

    if (payErr) {
      return NextResponse.json({ error: payErr.message }, { status: 400 });
    }

    // 3. Update udhar_entries paid_amount & status
    const newPaid = Number(entry.paid_amount || 0) + payAmt;
    const newStatus = newPaid >= Number(entry.amount) ? "settled" : "pending";

    const { data: updated, error: updErr } = await supabase
      .from("udhar_entries")
      .update({ paid_amount: newPaid, status: newStatus })
      .eq("id", udhar_id)
      .select()
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    return NextResponse.json(updated, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}
