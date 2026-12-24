export type Lang = "en" | "hi";

export interface LoanSummary {
  id: string;
  title: string;
  group_tag: string;
  lender: string | null;
  total_amount: number;
  total_installments: number;
  emi_amount: number;
  start_date: string | null;
  status: "Active" | "Closed";
  closed_date: string | null;
  notes?: string | null;
  logged_installments: number;
  paid_count: number;
  pending_count: number;
  paid_amount: number;
  pending_amount: number;
  next_due_date: string | null;
}

export interface Installment {
  id: string;
  loan_id: string;
  sr_no: number;
  due_date: string;
  amount: number;
  is_paid: boolean;
  paid_date: string | null;
  payment_mode: string | null;
  notes: string | null;
}

export interface LoanWithInstallments extends LoanSummary {
  installments: Installment[];
}
