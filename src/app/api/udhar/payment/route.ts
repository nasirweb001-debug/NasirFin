import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getIndiaTodayIso } from "@/lib/format";

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { udhar_id, amount, paid_date, note } = body;
    const payAmt = Number(amount);

    if (!udhar_id || !Number.isFinite(payAmt) || payAmt <= 0) {
      return NextResponse.json({ error: "Valid udhar_id and amount are required" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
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

    const { error: payErr } = await supabase.from("udhar_payments").insert({
      udhar_id,
      amount: payAmt,
      paid_date: paid_date || getIndiaTodayIso(),
      note: note || null,
    });

    if (payErr) return NextResponse.json({ error: payErr.message }, { status: 400 });

    const { data: allPays } = await supabase
      .from("udhar_payments")
      .select("amount")
      .eq("udhar_id", udhar_id);

    const recomputedPaid = (allPays ?? []).reduce((s, p) => s + Number(p.amount || 0), 0);
    const newPaid = Math.max(recomputedPaid, Number(entry.paid_amount || 0) + payAmt);
    const newStatus = newPaid >= Number(entry.amount) ? "settled" : "pending";

    const { data: updated, error: updErr } = await supabase
      .from("udhar_entries")
      .update({ paid_amount: newPaid, status: newStatus })
      .eq("id", udhar_id)
      .select()
      .single();

    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 400 });
    return NextResponse.json(updated, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const paymentId = searchParams.get("id");
    if (!paymentId) {
      return NextResponse.json({ error: "Missing payment id" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: payment, error: pErr } = await supabase
      .from("udhar_payments")
      .select("id, udhar_id")
      .eq("id", paymentId)
      .single();

    if (pErr || !payment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    const { error: delErr } = await supabase
      .from("udhar_payments")
      .delete()
      .eq("id", paymentId);

    if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });

    const { data: entry } = await supabase
      .from("udhar_entries")
      .select("amount")
      .eq("id", payment.udhar_id)
      .single();

    const { data: remainingPays } = await supabase
      .from("udhar_payments")
      .select("amount")
      .eq("udhar_id", payment.udhar_id);

    const newPaid = (remainingPays ?? []).reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalAmt = Number(entry?.amount || 0);
    const newStatus = totalAmt > 0 && newPaid >= totalAmt ? "settled" : "pending";

    await supabase
      .from("udhar_entries")
      .update({ paid_amount: newPaid, status: newStatus })
      .eq("id", payment.udhar_id);

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to undo payment";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
