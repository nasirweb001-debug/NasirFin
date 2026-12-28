import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

function isMissingTableError(err: unknown): boolean {
  const msg =
    err && typeof err === "object" && "message" in err
      ? String((err as { message: unknown }).message)
      : String(err ?? "");
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("Could not find the table") ||
    msg.includes("does not exist")
  );
}

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();

    const [profRes, logsRes, txRes, payRes] = await Promise.all([
      supabase.from("attendance_settings").select("*").eq("id", "default").maybeSingle(),
      supabase.from("attendance_logs").select("*").order("work_date", { ascending: false }),
      supabase.from("salary_transactions").select("*").order("tx_date", { ascending: false }),
      supabase.from("salary_payouts").select("*").order("month", { ascending: false }),
    ]);

    for (const r of [profRes, logsRes, txRes, payRes]) {
      if (r.error) {
        if (isMissingTableError(r.error)) {
          return NextResponse.json({ supabaseReady: false });
        }
        throw r.error;
      }
    }

    const logs: Record<string, unknown> = {};
    for (const row of logsRes.data ?? []) {
      logs[row.work_date] = {
        date: row.work_date,
        status: row.status,
        checkIn: row.check_in || "",
        checkOut: row.check_out || "",
        workedHours: Number(row.worked_hours || 0),
        otHours: Number(row.ot_hours || 0),
        extraPay: Number(row.extra_pay || 0),
        note: row.note || "",
      };
    }

    const transactions = (txRes.data ?? []).map((row) => ({
      id: String(row.id),
      month: row.month,
      date: row.tx_date,
      type: row.type,
      title: row.title,
      amount: Number(row.amount || 0),
    }));

    const receivedSalary: Record<string, unknown> = {};
    for (const row of payRes.data ?? []) {
      receivedSalary[row.month] = {
        month: row.month,
        amount: Number(row.amount || 0),
        date: row.paid_date,
        mode: row.mode || "Bank Transfer",
      };
    }

    return NextResponse.json({
      supabaseReady: true,
      profile: profRes.data?.config ?? null,
      logs,
      transactions,
      receivedSalary,
    });
  } catch (err: unknown) {
    if (isMissingTableError(err)) {
      return NextResponse.json({ supabaseReady: false });
    }
    const message = err instanceof Error ? err.message : "Failed to load attendance";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body?.action ?? "");
    const supabase = getSupabaseAdmin();

    if (action === "save_profile") {
      const { error } = await supabase.from("attendance_settings").upsert({
        id: "default",
        config: body.profile,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        if (isMissingTableError(error)) return NextResponse.json({ supabaseReady: false });
        throw error;
      }
      return NextResponse.json({ ok: true, supabaseReady: true });
    }

    if (action === "upsert_log") {
      const l = body.log;
      const { error } = await supabase.from("attendance_logs").upsert(
        {
          work_date: l.date,
          status: l.status,
          check_in: l.checkIn || null,
          check_out: l.checkOut || null,
          worked_hours: Number(l.workedHours || 0),
          ot_hours: Number(l.otHours || 0),
          extra_pay: Number(l.extraPay || 0),
          note: l.note || null,
        },
        { onConflict: "work_date" }
      );
      if (error) {
        if (isMissingTableError(error)) return NextResponse.json({ supabaseReady: false });
        throw error;
      }
      return NextResponse.json({ ok: true, supabaseReady: true });
    }

    if (action === "delete_log") {
      const { error } = await supabase
        .from("attendance_logs")
        .delete()
        .eq("work_date", String(body.date));
      if (error) {
        if (isMissingTableError(error)) return NextResponse.json({ supabaseReady: false });
        throw error;
      }
      return NextResponse.json({ ok: true, supabaseReady: true });
    }

    if (action === "add_tx") {
      const tx = body.tx;
      const { data, error } = await supabase
        .from("salary_transactions")
        .insert({
          month: tx.month,
          tx_date: tx.date,
          type: tx.type,
          title: tx.title,
          amount: Number(tx.amount || 0),
        })
        .select()
        .single();
      if (error) {
        if (isMissingTableError(error)) return NextResponse.json({ supabaseReady: false });
        throw error;
      }
      return NextResponse.json({ ok: true, supabaseReady: true, id: String(data.id) });
    }

    if (action === "delete_tx") {
      const { error } = await supabase
        .from("salary_transactions")
        .delete()
        .eq("id", body.id);
      if (error) {
        if (isMissingTableError(error)) return NextResponse.json({ supabaseReady: false });
        throw error;
      }
      return NextResponse.json({ ok: true, supabaseReady: true });
    }

    if (action === "save_payout") {
      const p = body.payout;
      const { error } = await supabase.from("salary_payouts").upsert(
        {
          month: p.month,
          amount: Number(p.amount || 0),
          paid_date: p.date,
          mode: p.mode || "Bank Transfer",
        },
        { onConflict: "month" }
      );
      if (error) {
        if (isMissingTableError(error)) return NextResponse.json({ supabaseReady: false });
        throw error;
      }
      return NextResponse.json({ ok: true, supabaseReady: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err: unknown) {
    if (isMissingTableError(err)) {
      return NextResponse.json({ supabaseReady: false });
    }
    const message = err instanceof Error ? err.message : "Attendance sync failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
