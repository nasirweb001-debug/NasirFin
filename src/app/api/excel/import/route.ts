import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

function parseDateValue(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().split("T")[0];
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const dmy = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, "0");
    const m = dmy[2].padStart(2, "0");
    const y = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${y}-${m}-${d}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split("T")[0];
  }
  return null;
}

function parseAmount(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (val && typeof val === "object" && "result" in val) {
    return parseAmount((val as { result: unknown }).result);
  }
  const cleaned = String(val ?? "").replace(/[₹,\s]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function cellText(val: unknown): string {
  if (!val) return "";
  if (typeof val === "object" && "result" in val) {
    return String((val as { result: unknown }).result ?? "").trim();
  }
  if (typeof val === "object" && "text" in val) {
    return String((val as { text: unknown }).text ?? "").trim();
  }
  return String(val).trim();
}

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No .xlsx file uploaded." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);

    const supabase = getSupabaseAdmin();
    let importedLoans = 0;
    let importedEmis = 0;
    const skippedTabs: string[] = [];

    for (const ws of wb.worksheets) {
      const tabName = ws.name.trim();
      const lower = tabName.toLowerCase();

      // Skip aggregate dashboard/summary tabs
      if (lower === "monthly payment" || lower === "summary" || lower === "close emi" || lower === "closed emis") {
        skippedTabs.push(tabName);
        continue;
      }

      // Detect header row by looking for "due" / "date" + "emi" / "amount" / "repayment"
      let headerRowIdx = -1;
      let colDue = -1;
      let colAmount = -1;
      let colPaidDate = -1;
      let colPaidFlag = -1;

      ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (headerRowIdx !== -1 || rowNumber > 30) return;
        let foundDate = -1;
        let foundAmt = -1;
        let foundPaidDate = -1;
        let foundPaidFlag = -1;

        row.eachCell((cell, colNumber) => {
          const text = cellText(cell.value).toLowerCase();
          if ((text.includes("due") && text.includes("date")) || text === "date" || text === "emi date") {
            if (foundDate === -1) foundDate = colNumber;
          }
          if (text.includes("repayment") || text.includes("emi amount") || text === "emi" || text === "amount" || text.includes("payable")) {
            if (foundAmt === -1) foundAmt = colNumber;
          }
          if (text.includes("paid") && text.includes("date")) {
            foundPaidDate = colNumber;
          } else if (text.includes("paid") || text === "status") {
            foundPaidFlag = colNumber;
          }
        });

        if (foundDate !== -1 && foundAmt !== -1) {
          headerRowIdx = rowNumber;
          colDue = foundDate;
          colAmount = foundAmt;
          colPaidDate = foundPaidDate;
          colPaidFlag = foundPaidFlag;
        }
      });

      if (headerRowIdx === -1) {
        skippedTabs.push(tabName);
        continue;
      }

      const rowsToInsert: Array<{
        sr_no: number;
        due_date: string;
        amount: number;
        is_paid: boolean;
        paid_date: string | null;
      }> = [];

      ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber <= headerRowIdx) return;
        const dueDate = parseDateValue(row.getCell(colDue).value);
        const amount = parseAmount(row.getCell(colAmount).value);
        if (!dueDate || amount <= 0) return;

        const paidDate = colPaidDate !== -1 ? parseDateValue(row.getCell(colPaidDate).value) : null;
        const flagText = colPaidFlag !== -1 ? cellText(row.getCell(colPaidFlag).value).toLowerCase() : "";
        const isPaid =
          Boolean(paidDate) ||
          flagText === "paid" ||
          flagText === "yes" ||
          flagText === "done" ||
          flagText.includes("✓") ||
          flagText.includes("✅");

        rowsToInsert.push({
          sr_no: rowsToInsert.length + 1,
          due_date: dueDate,
          amount,
          is_paid: isPaid,
          paid_date: paidDate ?? (isPaid ? dueDate : null),
        });
      });

      if (rowsToInsert.length === 0) {
        skippedTabs.push(tabName);
        continue;
      }

      const groupTag = lower.includes("sayar") ? "Sayar H." : "Personal";
      const totalAmount = rowsToInsert.reduce((acc, r) => acc + r.amount, 0);
      const emiAmount = rowsToInsert[0].amount;
      const allPaid = rowsToInsert.every((r) => r.is_paid);

      const { data: loan, error: loanErr } = await supabase
        .from("loans")
        .insert({
          title: tabName,
          group_tag: groupTag,
          total_amount: Math.round(totalAmount * 100) / 100,
          total_installments: rowsToInsert.length,
          emi_amount: emiAmount,
          start_date: rowsToInsert[0].due_date,
          status: allPaid ? "Closed" : "Active",
          closed_date: allPaid ? rowsToInsert[rowsToInsert.length - 1].paid_date : null,
          notes: `Imported from ${file.name}`,
        })
        .select()
        .single();

      if (loanErr) throw loanErr;

      const { error: emiErr } = await supabase.from("emi_installments").insert(
        rowsToInsert.map((r) => ({ ...r, loan_id: loan.id }))
      );
      if (emiErr) {
        await supabase.from("loans").delete().eq("id", loan.id);
        throw emiErr;
      }

      importedLoans += 1;
      importedEmis += rowsToInsert.length;
    }

    return NextResponse.json({ importedLoans, importedEmis, skippedTabs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Excel import failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
