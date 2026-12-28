import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getIndiaTodayIso } from "@/lib/format";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: loans, error: loanErr } = await supabase
      .from("loan_summary")
      .select("*")
      .order("status", { ascending: true })
      .order("title", { ascending: true });
    if (loanErr) throw loanErr;

    const { data: installments, error: emiErr } = await supabase
      .from("emi_installments")
      .select("*")
      .order("due_date", { ascending: true });
    if (emiErr) throw emiErr;

    const loanMap = new Map<string, { title: string; group_tag: string }>();
    for (const l of loans ?? []) {
      loanMap.set(l.id, { title: l.title, group_tag: l.group_tag });
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = "NasirFin";
    wb.created = new Date();

    const headerStyle = {
      font: { bold: true, color: { argb: "FFFFFFFF" }, size: 11 },
      fill: { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF0F172A" } },
      alignment: { vertical: "middle" as const, horizontal: "left" as const },
    };

    // Sheet 1: Summary
    const wsSummary = wb.addWorksheet("Summary");
    wsSummary.columns = [
      { header: "Loan Name", key: "title", width: 28 },
      { header: "Group", key: "group_tag", width: 16 },
      { header: "Status", key: "status", width: 12 },
      { header: "Total Amount", key: "total_amount", width: 16 },
      { header: "EMI Amount", key: "emi_amount", width: 14 },
      { header: "Paid Count", key: "paid_count", width: 12 },
      { header: "Pending Count", key: "pending_count", width: 14 },
      { header: "Paid Amount", key: "paid_amount", width: 16 },
      { header: "Pending Amount", key: "pending_amount", width: 16 },
      { header: "Next Due Date", key: "next_due_date", width: 15 },
    ];
    wsSummary.getRow(1).eachCell((cell) => Object.assign(cell, headerStyle));
    for (const l of loans ?? []) {
      wsSummary.addRow({
        title: l.title,
        group_tag: l.group_tag,
        status: l.status,
        total_amount: Number(l.total_amount ?? 0),
        emi_amount: Number(l.emi_amount ?? 0),
        paid_count: Number(l.paid_count ?? 0),
        pending_count: Number(l.pending_count ?? 0),
        paid_amount: Number(l.paid_amount ?? 0),
        pending_amount: Number(l.pending_amount ?? 0),
        next_due_date: l.next_due_date ?? "",
      });
    }

    // Sheet 2: Monthly Schedule
    const wsSchedule = wb.addWorksheet("Monthly Schedule");
    wsSchedule.columns = [
      { header: "Loan Name", key: "title", width: 26 },
      { header: "Group", key: "group_tag", width: 15 },
      { header: "Sr No", key: "sr_no", width: 8 },
      { header: "Due Date", key: "due_date", width: 14 },
      { header: "Amount", key: "amount", width: 14 },
      { header: "Status", key: "status", width: 12 },
      { header: "Paid Date", key: "paid_date", width: 14 },
    ];
    wsSchedule.getRow(1).eachCell((cell) => Object.assign(cell, headerStyle));
    for (const e of installments ?? []) {
      const meta = loanMap.get(e.loan_id);
      wsSchedule.addRow({
        title: meta?.title ?? "",
        group_tag: meta?.group_tag ?? "",
        sr_no: e.sr_no,
        due_date: e.due_date,
        amount: Number(e.amount ?? 0),
        status: e.is_paid ? "Paid" : "Pending",
        paid_date: e.paid_date ?? "",
      });
    }

    // Sheet 3: Closed EMIs
    const wsClosed = wb.addWorksheet("Closed EMIs");
    wsClosed.columns = [
      { header: "Loan Name", key: "title", width: 28 },
      { header: "Group", key: "group_tag", width: 16 },
      { header: "Total Amount", key: "total_amount", width: 16 },
      { header: "Total EMIs", key: "paid_count", width: 12 },
      { header: "Closed Date", key: "closed_date", width: 15 },
    ];
    wsClosed.getRow(1).eachCell((cell) => Object.assign(cell, headerStyle));
    for (const l of (loans ?? []).filter((x) => x.status === "Closed")) {
      wsClosed.addRow({
        title: l.title,
        group_tag: l.group_tag,
        total_amount: Number(l.total_amount ?? 0),
        paid_count: Number(l.paid_count ?? 0),
        closed_date: l.closed_date ?? "",
      });
    }

    const buffer = await wb.xlsx.writeBuffer();
    const fileDate = getIndiaTodayIso();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="NasirFin-Backup-${fileDate}.xlsx"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
