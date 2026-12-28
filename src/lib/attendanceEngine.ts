import type {
  AttendanceLog,
  AttendanceProfile,
  AttendanceStatus,
  SalaryPayout,
  SalaryTransaction,
} from "./types";
import { daysInMonth } from "./format";

export const DEFAULT_ATTENDANCE_PROFILE: AttendanceProfile = {
  userName: "Nasir",
  workplace: "Personal Workplace",
  payType: "monthly",
  baseSalary: 25000,
  allowance: 5000,
  monthlyBasis: "calendar",
  paidWeekOff: true,
  shiftStart: "09:30",
  shiftEnd: "18:30",
  shiftHours: 9,
  graceMinutes: 15,
  lateRule: "3_halfday",
  latePenaltyAmount: 200,
  otEnabled: true,
  otMultiplier: 1.5,
  otMinThreshold: 30,
  pfEnabled: false,
  pfRate: 12,
  pfBasicCap: true,
  esiEnabled: false,
  esiRate: 0.75,
  tds: 0,
};

export const STATUS_META: Record<
  AttendanceStatus,
  { label: string; short: AttendanceStatus; badgeClass: string }
> = {
  P: { label: "Present", short: "P", badgeClass: "bg-[#E7F3EB] text-[#166534] border-[#C6E1CF]" },
  L: { label: "Late", short: "L", badgeClass: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]" },
  HD: { label: "Half Day", short: "HD", badgeClass: "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]" },
  A: { label: "Absent", short: "A", badgeClass: "bg-[#F7E9E6] text-[#9F2B2B] border-[#E6C9C3]" },
  LV: { label: "Leave", short: "LV", badgeClass: "bg-[#F4ECDD] text-[#9A7020] border-[#D3C5AD]" },
  WO: { label: "Week Off", short: "WO", badgeClass: "bg-[#EAE1D5] text-[#6E5D4F] border-[#D8CBB8]" },
  H: { label: "Holiday", short: "H", badgeClass: "bg-[#F4ECDD] text-[#9A7020] border-[#D3C5AD]" },
};

export function timeToMinutes(t: string | undefined | null): number | null {
  if (!t || !/^\d{2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function computeTimeMetrics(
  checkIn: string,
  checkOut: string,
  profile: AttendanceProfile
): { workedHours: number; otHours: number; lateMinutes: number } {
  const inM = timeToMinutes(checkIn);
  const outM = timeToMinutes(checkOut);
  const shiftStartM = timeToMinutes(profile.shiftStart) ?? 570;
  const shiftMins = Number(profile.shiftHours || 9) * 60;
  const otThreshold = Number(profile.otMinThreshold ?? 30);

  const lateMinutes = inM !== null ? Math.max(0, inM - shiftStartM) : 0;
  if (inM === null || outM === null) {
    return { workedHours: 0, otHours: 0, lateMinutes };
  }
  let diff = outM - inM;
  if (diff < 0) diff += 1440;
  const workedHours = Math.round((diff / 60) * 100) / 100;
  const extraMins = diff - shiftMins;
  const otHours = extraMins >= otThreshold ? Math.round((extraMins / 60) * 2) / 2 : 0;
  return { workedHours, otHours, lateMinutes };
}

export interface MonthlySalarySummary {
  monthStr: string;
  basisDays: number;
  totalCalendarDays: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  paidLeaveDays: number;
  holidayDays: number;
  weekOffDays: number;
  unmarkedDays: number;
  effectiveEarnedDays: number;
  projectedPaidDays: number;
  latePenaltyDays: number;
  lateFixedFine: number;
  otHours: number;
  workedHours: number;
  dailyRate: number;
  hourlyRate: number;
  otPay: number;
  dailyExtraPay: number;
  bonusTotal: number;
  advanceTotal: number;
  otherDedTotal: number;
  absenceCut: number;
  lateCut: number;
  earnedBaseTillDate: number;
  earnedAllowTillDate: number;
  earnedGross: number;
  earnedDed: { pf: number; esi: number; tds: number; total: number };
  earnedNet: number;
  projectedBase: number;
  projectedAllow: number;
  projectedGross: number;
  projDed: { pf: number; esi: number; tds: number; total: number };
  projectedNet: number;
  received: SalaryPayout | null;
}

export function calculateMonthSalary(
  monthStr: string,
  profile: AttendanceProfile,
  logs: Record<string, AttendanceLog>,
  transactions: SalaryTransaction[],
  receivedSalary: Record<string, SalaryPayout>
): MonthlySalarySummary {
  const totalCalendarDays = daysInMonth(monthStr);
  let basisDays = totalCalendarDays;
  if (profile.monthlyBasis === "fixed30") basisDays = 30;
  else if (profile.monthlyBasis === "fixed26") basisDays = 26;

  let presentDays = 0;
  let lateDays = 0;
  let halfDays = 0;
  let absentDays = 0;
  let paidLeaveDays = 0;
  let holidayDays = 0;
  let weekOffDays = 0;
  let unmarkedDays = 0;
  let otHours = 0;
  let workedHours = 0;
  let dailyExtraPay = 0;

  for (let d = 1; d <= totalCalendarDays; d++) {
    const ds = `${monthStr}-${String(d).padStart(2, "0")}`;
    const rec = logs[ds];
    if (!rec || !rec.status) {
      unmarkedDays++;
      continue;
    }
    const st = rec.status;
    if (st === "P") presentDays++;
    else if (st === "L") lateDays++;
    else if (st === "HD") halfDays++;
    else if (st === "A") absentDays++;
    else if (st === "LV") paidLeaveDays++;
    else if (st === "H") holidayDays++;
    else if (st === "WO") weekOffDays++;

    otHours += Number(rec.otHours || 0);
    workedHours += Number(rec.workedHours || 0);
    dailyExtraPay += Number(rec.extraPay || 0);
  }

  let latePenaltyDays = 0;
  let lateFixedFine = 0;
  if (profile.lateRule === "3_halfday") latePenaltyDays = Math.floor(lateDays / 3) * 0.5;
  else if (profile.lateRule === "3_fullday") latePenaltyDays = Math.floor(lateDays / 3) * 1;
  else if (profile.lateRule === "fixed_penalty") {
    lateFixedFine = lateDays * Number(profile.latePenaltyAmount || 0);
  }

  const shiftHrs = Number(profile.shiftHours || 9);
  const otMult = profile.otEnabled ? Number(profile.otMultiplier || 1.5) : 0;

  const base = Number(profile.baseSalary || 0);
  const allow = Number(profile.allowance || 0);

  let fullMonthlyPackage = 0;
  let dailyRate = 0;
  let hourlyRate = 0;

  const rawEarnedDays =
    presentDays +
    lateDays +
    paidLeaveDays +
    holidayDays +
    (profile.paidWeekOff ? weekOffDays : 0) +
    halfDays * 0.5;
  const effectiveEarnedDays = Math.max(0, rawEarnedDays - latePenaltyDays);

  let earnedBaseTillDate = 0;
  let earnedAllowTillDate = 0;
  let projectedBase = 0;
  let projectedAllow = 0;
  let projectedPaidDays = 0;
  let absenceCut = 0;
  let lateCut = 0;

  if (profile.payType === "monthly") {
    fullMonthlyPackage = base + allow;
    dailyRate = fullMonthlyPackage / basisDays;
    hourlyRate = dailyRate / shiftHrs;

    const earnedRatio = Math.min(1, effectiveEarnedDays / basisDays);
    earnedBaseTillDate = base * earnedRatio;
    earnedAllowTillDate = allow * earnedRatio;

    const unpaidUnits = absentDays + halfDays * 0.5 + latePenaltyDays;
    projectedPaidDays = Math.max(0, basisDays - unpaidUnits);
    const projRatio = Math.min(1, projectedPaidDays / basisDays);
    projectedBase = base * projRatio;
    projectedAllow = allow * projRatio;
    absenceCut = (absentDays + halfDays * 0.5) * dailyRate;
    lateCut = latePenaltyDays * dailyRate;
  } else if (profile.payType === "daily") {
    dailyRate = base;
    hourlyRate = dailyRate / shiftHrs;
    earnedBaseTillDate = effectiveEarnedDays * dailyRate;
    earnedAllowTillDate = allow;
    projectedPaidDays = effectiveEarnedDays;
    projectedBase = earnedBaseTillDate;
    projectedAllow = allow;
    lateCut = latePenaltyDays * dailyRate;
  } else {
    hourlyRate = base;
    dailyRate = hourlyRate * shiftHrs;
    const regularHours = Math.max(0, workedHours - otHours);
    const effHours = Math.max(0, regularHours - latePenaltyDays * shiftHrs);
    earnedBaseTillDate = effHours * hourlyRate;
    earnedAllowTillDate = allow;
    projectedPaidDays = effectiveEarnedDays;
    projectedBase = earnedBaseTillDate;
    projectedAllow = allow;
    lateCut = latePenaltyDays * dailyRate;
  }

  const otPay = profile.otEnabled ? otHours * hourlyRate * otMult : 0;

  const txs = transactions.filter((t) => t.month === monthStr);
  const bonusTotal = txs
    .filter((t) => t.type === "bonus")
    .reduce((a, t) => a + Number(t.amount || 0), 0);
  const advanceTotal = txs
    .filter((t) => t.type === "advance")
    .reduce((a, t) => a + Number(t.amount || 0), 0);
  const otherDedTotal = txs
    .filter((t) => t.type === "deduction")
    .reduce((a, t) => a + Number(t.amount || 0), 0);

  const earnedGross = earnedBaseTillDate + earnedAllowTillDate + otPay + bonusTotal + dailyExtraPay;
  const projectedGross = projectedBase + projectedAllow + otPay + bonusTotal + dailyExtraPay;

  function computeDeductions(baseAmt: number, grossAmt: number) {
    let pf = 0;
    if (profile.pfEnabled) {
      const pfWage = profile.pfBasicCap ? Math.min(baseAmt, 15000) : baseAmt;
      pf = pfWage * (Number(profile.pfRate || 12) / 100);
    }
    let esi = 0;
    if (profile.esiEnabled && grossAmt <= 21000) {
      esi = grossAmt * (Number(profile.esiRate || 0.75) / 100);
    }
    const tds = Number(profile.tds || 0);
    const total = pf + esi + tds + advanceTotal + lateFixedFine + otherDedTotal;
    return { pf, esi, tds, total };
  }

  const earnedDed = computeDeductions(earnedBaseTillDate, earnedGross);
  const projDed = computeDeductions(projectedBase, projectedGross);

  const earnedNet = Math.max(0, earnedGross - earnedDed.total);
  const projectedNet = Math.max(0, projectedGross - projDed.total);

  return {
    monthStr,
    basisDays,
    totalCalendarDays,
    presentDays,
    lateDays,
    halfDays,
    absentDays,
    paidLeaveDays,
    holidayDays,
    weekOffDays,
    unmarkedDays,
    effectiveEarnedDays: Math.round(effectiveEarnedDays * 100) / 100,
    projectedPaidDays: Math.round(projectedPaidDays * 100) / 100,
    latePenaltyDays,
    lateFixedFine,
    otHours: Math.round(otHours * 100) / 100,
    workedHours: Math.round(workedHours * 100) / 100,
    dailyRate,
    hourlyRate,
    otPay,
    dailyExtraPay,
    bonusTotal,
    advanceTotal,
    otherDedTotal,
    absenceCut,
    lateCut,
    earnedBaseTillDate,
    earnedAllowTillDate,
    earnedGross,
    earnedDed,
    earnedNet,
    projectedBase,
    projectedAllow,
    projectedGross,
    projDed,
    projectedNet,
    received: receivedSalary[monthStr] ?? null,
  };
}
