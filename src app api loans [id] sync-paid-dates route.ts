import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();
    const { data: paidRows, error: fetchErr } = await supabase
      .from("emi_installments")
      .select("id, due_date")
      .eq("loan_id", id)
      .eq("is_paid", true);

    if (fetchErr) throw fetchErr;

    for (const row of paidRows ?? []) {
      await supabase
        .from("emi_installments")
        .update({ paid_date: row.due_date })
        .eq("id", row.id);
    }

    return NextResponse.json({ updated: (paidRows ?? []).length });
  } catch (err) {
    const msg =
      err && typeof err === "object" && "message" in err
        ? String((err as { message: unknown }).message)
        : "Failed to sync paid dates";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
