import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { addMonthsToDateStr } from "@/lib/format";

function extractErrMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err) || fallback;
  } catch {
    return fallback;
  }
}

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: summaries, error: sumErr } = await supabase
      .from("loan_summary")
      .select("*")
      .order("status", { ascending: true })
      .order("next_due_date", { ascending: true, nullsFirst: false });

    if (sumErr) throw sumErr;

    const { data: loanMeta } = await supabase
      .from("loans")
      .select("id, notes");

    const notesByLoan = new Map<string, string | null>();
    for (const m of loanMeta ?? []) {
      notesByLoan.set(m.id, m.notes ?? null);
    }

    const { data: installments, error: emiErr } = await supabase
      .from("emi_installments")
      .select("*")
      .order("due_date", { ascending: true })
      .order("sr_no", { ascending: true });

    if (emiErr) throw emiErr;

    const byLoan = new Map<string, typeof installments>();
    for (const row of installments ?? []) {
      const list = byLoan.get(row.loan_id) ?? [];
      list.push(row);
      byLoan.set(row.loan_id, list);
    }

    const result = (summaries ?? []).map((loan) => ({
      ...loan,
      notes: notesByLoan.get(loan.id) ?? null,
      total_amount: Number(loan.total_amount ?? 0),
      emi_amount: Number(loan.emi_amount ?? 0),
      paid_amount: Number(loan.paid_amount ?? 0),
      pending_amount: Number(loan.pending_amount ?? 0),
      paid_count: Number(loan.paid_count ?? 0),
      pending_count: Number(loan.pending_count ?? 0),
      logged_installments: Number(loan.logged_installments ?? 0),
      installments: (byLoan.get(loan.id) ?? []).map((i) => ({
        ...i,
        amount: Number(i.amount ?? 0),
      })),
    }));

    return NextResponse.json({ loans: result });
  } catch (err) {
    return NextResponse.json({ error: extractErrMessage(err, "Database error") }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const title = String(body.title ?? "").trim();
    const group_tag = String(body.group_tag ?? "Personal").trim() || "Personal";
    const lender = body.lender ? String(body.lender).trim() : null;
    const emi_amount = Number(body.emi_amount ?? 0);
    const total_installments = Math.max(1, Math.min(240, Number(body.total_installments ?? 1)));
    const first_due_date = String(body.first_due_date ?? "");
    const already_paid = Math.max(0, Math.min(total_installments, Number(body.already_paid ?? 0)));
    const notes = body.notes ? String(body.notes).trim() : null;

    if (!title || !Number.isFinite(emi_amount) || emi_amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(first_due_date)) {
      return NextResponse.json({ error: "Please provide valid loan title, EMI amount, and first due date." }, { status: 400 });
    }

    const total_amount = Math.round(emi_amount * total_installments * 100) / 100;
    const status = already_paid >= total_installments ? "Closed" : "Active";
    const todayIso = new Date().toISOString().split("T")[0];

    const supabase = getSupabaseAdmin();
    const { data: loan, error: loanErr } = await supabase
      .from("loans")
      .insert({
        title,
        group_tag,
        lender,
        total_amount,
        total_installments,
        emi_amount,
        start_date: first_due_date,
        status,
        closed_date: status === "Closed" ? todayIso : null,
        notes,
      })
      .select()
      .single();

    if (loanErr) throw loanErr;

    const rows = Array.from({ length: total_installments }, (_, idx) => {
      const dueDate = addMonthsToDateStr(first_due_date, idx);
      const isPaid = idx < already_paid;
      return {
        loan_id: loan.id,
        sr_no: idx + 1,
        due_date: dueDate,
        amount: emi_amount,
        is_paid: isPaid,
        paid_date: isPaid ? dueDate : null,
      };
    });

    const { error: emiErr } = await supabase.from("emi_installments").insert(rows);
    if (emiErr) throw emiErr;

    return NextResponse.json({ loan }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: extractErrMessage(err, "Failed to create loan") }, { status: 500 });
  }
}
