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

export interface UdharPayment {
  id: string;
  udhar_id: string;
  amount: number;
  paid_date: string;
  note?: string | null;
  created_at?: string;
}

export interface UdharItem {
  id: string;
  person_name: string;
  phone?: string | null;
  type: "lena" | "dena";
  amount: number;
  paid_amount: number;
  remaining_amount?: number;
  due_date?: string | null;
  status: "pending" | "settled";
  notes?: string | null;
  created_at?: string;
  udhar_payments?: UdharPayment[];
  payments?: UdharPayment[];
}

export type AttendanceStatus = "P" | "L" | "HD" | "A" | "LV" | "WO" | "H";
export type PayType = "monthly" | "daily" | "hourly";
export type MonthlyBasis = "calendar" | "fixed30" | "fixed26";
export type LateRule = "none" | "3_halfday" | "3_fullday" | "fixed_penalty";

export interface AttendanceProfile {
  userName: string;
  workplace: string;
  payType: PayType;
  baseSalary: number;
  allowance: number;
  monthlyBasis: MonthlyBasis;
  paidWeekOff: boolean;
  shiftStart: string;
  shiftEnd: string;
  shiftHours: number;
  graceMinutes: number;
  lateRule: LateRule;
  latePenaltyAmount: number;
  otEnabled: boolean;
  otMultiplier: number;
  otMinThreshold: number;
  pfEnabled: boolean;
  pfRate: number;
  pfBasicCap: boolean;
  esiEnabled: boolean;
  esiRate: number;
  tds: number;
}

export interface AttendanceLog {
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  checkIn: string;
  checkOut: string;
  workedHours: number;
  otHours: number;
  extraPay: number;
  note: string;
}

export interface SalaryTransaction {
  id: string;
  month: string; // YYYY-MM
  date: string;
  type: "advance" | "bonus" | "deduction";
  title: string;
  amount: number;
}

export interface SalaryPayout {
  month: string;
  amount: number;
  date: string;
  mode: string;
}

export interface AttendanceStateBundle {
  profile: AttendanceProfile;
  logs: Record<string, AttendanceLog>;
  transactions: SalaryTransaction[];
  receivedSalary: Record<string, SalaryPayout>;
}
