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
    const is_paid = Boolean(body.is_paid);
    const todayIso = getIndiaTodayIso();
    const paid_date = is_paid ? (body.paid_date ? String(body.paid_date) : todayIso) : null;

    const supabase = getSupabaseAdmin();
    const { data: updated, error: upErr } = await supabase
      .from("emi_installments")
      .update({
        is_paid,
        paid_date,
        ...(body.payment_mode !== undefined ? { payment_mode: body.payment_mode || null } : {}),
      })
      .eq("id", id)
      .select()
      .single();

    if (upErr) throw upErr;

    // Auto-close or reopen parent loan based on remaining unpaid EMIs
    const { count: unpaidCount, error: cntErr } = await supabase
      .from("emi_installments")
      .select("*", { count: "exact", head: true })
      .eq("loan_id", updated.loan_id)
      .eq("is_paid", false);

    if (!cntErr) {
      const nextStatus = (unpaidCount ?? 0) === 0 ? "Closed" : "Active";
      await supabase
        .from("loans")
        .update({
          status: nextStatus,
          closed_date: nextStatus === "Closed" ? todayIso : null,
        })
        .eq("id", updated.loan_id);
    }

    return NextResponse.json({ installment: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update EMI";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
