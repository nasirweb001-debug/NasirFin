import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { LoanWithInstallments } from "./types";
import { formatShortDate } from "./format";

function pdfINR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return "Rs. 0";
  return `Rs. ${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num)}`;
}

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "loan";
}

export function downloadLoanPdf(loan: LoanWithInstallments) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const generatedOn = new Date().toISOString().split("T")[0];

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 82, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("NasirFin — Loan Statement", 40, 38);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated on: ${formatShortDate(generatedOn)}`, 40, 58);

  // Loan Title & Status
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(loan.title, 40, 114);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Group: ${loan.group_tag}  |  Lender: ${loan.lender || "—"}  |  Status: ${loan.status}`,
    40,
    132
  );

  // Summary grid table
  autoTable(doc, {
    startY: 148,
    theme: "grid",
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: 255,
      fontSize: 9,
      fontStyle: "bold",
    },
    bodyStyles: { fontSize: 10, textColor: [15, 23, 42] },
    head: [["Total Amount", "EMI Amount", "Paid Amount", "Pending Amount", "EMIs Paid", "Next Due"]],
    body: [[
      pdfINR(loan.total_amount),
      pdfINR(loan.emi_amount),
      pdfINR(loan.paid_amount),
      pdfINR(loan.pending_amount),
      `${loan.paid_count} / ${loan.logged_installments}`,
      formatShortDate(loan.next_due_date),
    ]],
    margin: { left: 40, right: 40 },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 210;

  let cursorY = afterSummaryY + 20;
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Start Date: ${formatShortDate(loan.start_date)}${
      loan.closed_date ? `  |  Closed Date: ${formatShortDate(loan.closed_date)}` : ""
    }`,
    40,
    cursorY
  );
  cursorY += 16;

  if (loan.notes) {
    doc.text(`Notes: ${loan.notes}`, 40, cursorY);
    cursorY += 18;
  }

  // Full EMI Schedule table
  autoTable(doc, {
    startY: cursorY + 4,
    theme: "striped",
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: 255,
      fontSize: 9,
      fontStyle: "bold",
    },
    bodyStyles: { fontSize: 9.5, textColor: [15, 23, 42] },
    columnStyles: {
      0: { halign: "center", cellWidth: 42 },
      2: { halign: "right" },
      3: { halign: "center" },
    },
    head: [["#", "Due Date", "Amount", "Status", "Paid Date"]],
    body: loan.installments.map((emi) => [
      String(emi.sr_no),
      formatShortDate(emi.due_date),
      pdfINR(emi.amount),
      emi.is_paid ? "Paid" : "Pending",
      emi.is_paid ? formatShortDate(emi.paid_date) : "—",
    ]),
    margin: { left: 40, right: 40 },
  });

  doc.save(`NasirFin-${safeFileName(loan.title)}.pdf`);
}

export function downloadAllLoansPdf(loans: LoanWithInstallments[]) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const generatedOn = new Date().toISOString().split("T")[0];

  const totalVolume = loans.reduce((s, l) => s + l.total_amount, 0);
  const totalPaid = loans.reduce((s, l) => s + l.paid_amount, 0);
  const totalPending = loans.reduce((s, l) => s + l.pending_amount, 0);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 82, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("NasirFin — All Loans Report", 40, 38);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated on: ${formatShortDate(generatedOn)}  |  Total Loans: ${loans.length}`, 40, 58);

  autoTable(doc, {
    startY: 102,
    theme: "grid",
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 10.5, fontStyle: "bold", textColor: [15, 23, 42] },
    head: [["Total Loan Volume", "Total Paid", "Total Pending"]],
    body: [[pdfINR(totalVolume), pdfINR(totalPaid), pdfINR(totalPending)]],
    margin: { left: 40, right: 40 },
  });

  const y1 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 160;

  autoTable(doc, {
    startY: y1 + 20,
    theme: "striped",
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: [15, 23, 42] },
    head: [["Loan Name", "Group", "Status", "Total", "Paid", "Pending", "EMIs", "Next Due"]],
    body: loans.map((l) => [
      l.title,
      l.group_tag,
      l.status,
      pdfINR(l.total_amount),
      pdfINR(l.paid_amount),
      pdfINR(l.pending_amount),
      `${l.paid_count}/${l.logged_installments}`,
      formatShortDate(l.next_due_date),
    ]),
    margin: { left: 40, right: 40 },
  });

  doc.save(`NasirFin-All-Loans-Report-${generatedOn}.pdf`);
}
