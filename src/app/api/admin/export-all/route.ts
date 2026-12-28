import { NextResponse } from "next/server";
import { createServerClient } from "@/db/supabase/server";
import { createDrizzleConnection } from "@/db/drizzle/connection";
import { getFlatRateInvestments } from "@/features/flat-rate/actions/get-flat-rate-investments";
import { getAdminInstallmentInvestments } from "@/features/installment/actions/get-installments";
import { exportAllFloatingRateData } from "@/features/floating-rate/actions/export-all-floating-rate-data";
import {
  capitalMarketAccounts,
  capitalMarketPerformance,
  profiles,
  authUsers,
} from "@/db/drizzle/schema";
import { eq, desc } from "drizzle-orm";
import ExcelJS from "exceljs";
import { format } from "date-fns";

export const dynamic = "force-dynamic";

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "1B3A4B" },
};
const HEADER_FONT: Partial<ExcelJS.Font> = {
  bold: true,
  color: { argb: "FFFFFF" },
  size: 10,
};
const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  bottom: { style: "thin", color: { argb: "1B3A4B" } },
};
const IDR_FMT = '#,##0';
const PCT_FMT = '0.00"%"';
const DATE_FMT = "yyyy-mm-dd";

function styleHeader(ws: ExcelJS.Worksheet) {
  const row = ws.getRow(1);
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.border = HEADER_BORDER;
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });
  ws.views = [{ state: "frozen", ySplit: 1, xSplit: 0 }];
}

function autoWidth(ws: ExcelJS.Worksheet) {
  ws.columns.forEach((col) => {
    let maxLen = 10;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const len = String(cell.value ?? "").length;
      if (len > maxLen) maxLen = len;
    });
    col.width = Math.min(maxLen + 3, 35);
  });
}

function fmtDate(d: any): string {
  if (!d) return "";
  try {
    return format(new Date(d), "yyyy-MM-dd");
  } catch {
    return "";
  }
}

function addSummarySheet(
  wb: ExcelJS.Workbook,
  stats: {
    floatingCount: number;
    floatingActive: number;
    floatingTotalCapital: number;
    floatingTotalPV: number;
    floatingTotalGain: number;
    fixedCount: number;
    fixedActive: number;
    fixedTotalCapital: number;
    fixedTotalPV: number;
    installCount: number;
    installActive: number;
    installTotalCapital: number;
    installTotalPV: number;
    cmCount: number;
    cmTotalInvested: number;
    cmTotalGross: number;
  }
) {
  const ws = wb.addWorksheet("Summary", {
    properties: { tabColor: { argb: "1B3A4B" } },
  });

  // Title
  ws.mergeCells("A1:E1");
  const titleCell = ws.getCell("A1");
  titleCell.value = "GALFA Investment Portfolio Export";
  titleCell.font = { bold: true, size: 16, color: { argb: "1B3A4B" } };
  titleCell.alignment = { horizontal: "left", vertical: "middle" };
  ws.getRow(1).height = 32;

  // Date
  ws.mergeCells("A2:E2");
  const dateCell = ws.getCell("A2");
  dateCell.value = `Generated: ${format(new Date(), "dd MMM yyyy, HH:mm")} WIB`;
  dateCell.font = { size: 10, color: { argb: "666666" }, italic: true };
  ws.getRow(2).height = 20;

  // Summary table
  const summaryStart = 4;
  const headers = ["Investment Type", "Accounts", "Active", "Total Capital (IDR)", "Present Value (IDR)"];
  const headerRow = ws.getRow(summaryStart);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: i >= 3 ? "right" : "center" };
    cell.border = HEADER_BORDER;
  });
  headerRow.height = 24;

  const data = [
    ["Floating Rate", stats.floatingCount, stats.floatingActive, stats.floatingTotalCapital, stats.floatingTotalPV],
    ["Fixed Rate", stats.fixedCount, stats.fixedActive, stats.fixedTotalCapital, stats.fixedTotalPV],
    ["Installments", stats.installCount, stats.installActive, stats.installTotalCapital, stats.installTotalPV],
    ["Capital Market", stats.cmCount, "-", stats.cmTotalInvested, stats.cmTotalGross],
  ];

  const stripeFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F5F7FA" } };

  data.forEach((row, idx) => {
    const r = ws.getRow(summaryStart + 1 + idx);
    row.forEach((val, ci) => {
      const cell = r.getCell(ci + 1);
      cell.value = val;
      if (ci >= 3 && typeof val === "number") cell.numFmt = IDR_FMT;
      if (idx % 2 === 0) cell.fill = stripeFill;
      cell.alignment = { horizontal: ci >= 3 ? "right" : ci === 0 ? "left" : "center" };
      cell.font = { size: 10 };
      cell.border = { bottom: { style: "hair", color: { argb: "DDDDDD" } } };
    });
    r.height = 22;
  });

  // Totals row
  const totalRow = ws.getRow(summaryStart + 5);
  const totalCapital = stats.floatingTotalCapital + stats.fixedTotalCapital + stats.installTotalCapital + stats.cmTotalInvested;
  const totalPV = stats.floatingTotalPV + stats.fixedTotalPV + stats.installTotalPV + stats.cmTotalGross;
  const totals = ["TOTAL", stats.floatingCount + stats.fixedCount + stats.installCount + stats.cmCount, "", totalCapital, totalPV];
  totals.forEach((val, ci) => {
    const cell = totalRow.getCell(ci + 1);
    cell.value = val;
    cell.font = { bold: true, size: 10, color: { argb: "1B3A4B" } };
    cell.border = { top: { style: "medium", color: { argb: "1B3A4B" } }, bottom: { style: "medium", color: { argb: "1B3A4B" } } };
    if (ci >= 3 && typeof val === "number") cell.numFmt = IDR_FMT;
    cell.alignment = { horizontal: ci >= 3 ? "right" : ci === 0 ? "left" : "center" };
  });
  totalRow.height = 24;

  // Floating rate gain note
  const noteRow = ws.getRow(summaryStart + 7);
  ws.mergeCells(`A${summaryStart + 7}:E${summaryStart + 7}`);
  const noteCell = noteRow.getCell(1);
  noteCell.value = `Floating Rate Total Gained Fund: Rp ${stats.floatingTotalGain.toLocaleString("id-ID")}`;
  noteCell.font = { size: 10, color: { argb: "2E7D32" }, bold: true };

  ws.columns = [{ width: 20 }, { width: 12 }, { width: 10 }, { width: 25 }, { width: 25 }];
}

function createNameMasker() {
  const map = new Map<string, string>();
  let counter = 0;
  return (name: string) => {
    if (!name) return "";
    const key = name.toLowerCase().trim();
    if (!map.has(key)) map.set(key, `Investor ${++counter}`);
    return map.get(key)!;
  };
}

async function buildValidoExport(shouldMask: boolean) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Galfa Investment Platform";
  wb.created = new Date();

  const ws = wb.addWorksheet("Portfolio Summary", {
    properties: { tabColor: { argb: "1B3A4B" } },
  });
  ws.columns = [
    { header: "Fund", key: "fund" },
    { header: "Type", key: "type" },
    { header: "Investor", key: "investor" },
    { header: "Start Date", key: "start" },
    { header: "End Date", key: "end" },
    { header: "Rate (%)", key: "rate" },
    { header: "Total Profit (IDR)", key: "profit" },
    { header: "NPV (IDR)", key: "npv" },
  ];

  const stripeFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F5F7FA" } };
  const mask = shouldMask ? createNameMasker() : (n: string) => n;

  // Floating rate
  try {
    const result = await exportAllFloatingRateData();
    if (result?.success && result.data) {
      for (const inv of result.data.investments) {
        const lastPerf = inv.monthlyPerformance?.[inv.monthlyPerformance.length - 1];
        ws.addRow({
          fund: inv.accountNumber,
          type: "Floating",
          investor: mask(inv.investorName ?? inv.investorEmail ?? ""),
          start: fmtDate(inv.transactionDate),
          end: fmtDate(inv.endDate),
          rate: lastPerf?.growthRate ?? "",
          profit: Math.round(inv.totalGainedFund ?? 0),
          npv: Math.round(inv.presentValueFund),
        });
      }
    }
  } catch (e) {
    console.error("Valido export floating error:", e);
  }

  // Fixed rate
  try {
    const result = await getFlatRateInvestments({ page: 1, pageSize: 9999 });
    if (result?.data) {
      for (const inv of result.data) {
        ws.addRow({
          fund: inv.name,
          type: "Fixed",
          investor: "",
          start: fmtDate(inv.transDate),
          end: fmtDate(inv.endDate),
          rate: inv.rate,
          profit: Math.round(inv.currentValue - inv.netCapital),
          npv: Math.round(inv.currentValue),
        });
      }
    }
  } catch (e) {
    console.error("Valido export fixed error:", e);
  }

  // Installments
  try {
    const result = await getAdminInstallmentInvestments({ page: 1, pageSize: 9999 });
    if (result?.data) {
      for (const inv of result.data) {
        ws.addRow({
          fund: inv.accountNumber,
          type: "Installment",
          investor: mask(inv.investorEmail),
          start: fmtDate(inv.startDate),
          end: fmtDate(inv.endDate),
          rate: inv.monthlyCof,
          profit: Math.round(inv.totalGainedFunds),
          npv: Math.round(inv.presentValueFund),
        });
      }
    }
  } catch (e) {
    console.error("Valido export installment error:", e);
  }

  styleHeader(ws);
  ws.getColumn("profit").numFmt = IDR_FMT;
  ws.getColumn("npv").numFmt = IDR_FMT;
  ws.eachRow((row, num) => {
    if (num > 1 && num % 2 === 0) row.eachCell((cell) => { cell.fill = stripeFill; });
    if (num > 1) row.eachCell((cell) => {
      cell.border = { bottom: { style: "hair", color: { argb: "E0E0E0" } } };
      cell.font = { size: 9 };
    });
  });
  autoWidth(ws);

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="galfa-summary-${format(new Date(), "yyyy-MM-dd")}.xlsx"`,
    },
  });
}

export async function GET(request: Request) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const fmt = url.searchParams.get("format");
  const shouldMask = url.searchParams.get("mask") === "true";
  if (fmt === "valido") return buildValidoExport(shouldMask);
  const mask = shouldMask ? createNameMasker() : (n: string) => n;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Galfa Investment Platform";
  wb.created = new Date();

  const stats = {
    floatingCount: 0, floatingActive: 0, floatingTotalCapital: 0, floatingTotalPV: 0, floatingTotalGain: 0,
    fixedCount: 0, fixedActive: 0, fixedTotalCapital: 0, fixedTotalPV: 0,
    installCount: 0, installActive: 0, installTotalCapital: 0, installTotalPV: 0,
    cmCount: 0, cmTotalInvested: 0, cmTotalGross: 0,
  };

  const stripeFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F5F7FA" } };

  // --- Floating Rate ---
  try {
    const floatingResult = await exportAllFloatingRateData();
    if (floatingResult?.success && floatingResult.data) {
      const ws = wb.addWorksheet("Floating Rate", {
        properties: { tabColor: { argb: "2196F3" } },
      });
      ws.columns = [
        { header: "Account", key: "account" },
        { header: "Investor", key: "investor" },
        { header: "Gross Capital", key: "gross" },
        { header: "Admin Fee", key: "fee" },
        { header: "Net Fund", key: "net" },
        { header: "Status", key: "status" },
        { header: "Start Date", key: "start" },
        { header: "End Date", key: "end" },
        { header: "Present Value", key: "pv" },
        { header: "Gained Fund", key: "gained" },
        { header: "Month", key: "month" },
        { header: "Growth Rate", key: "rate" },
        { header: "Days Active", key: "days" },
        { header: "Prev Value", key: "prev" },
        { header: "Month PV", key: "mpv" },
        { header: "Month Gain", key: "mgain" },
        { header: "Rule", key: "rule" },
        { header: "Redemptions", key: "redemptions" },
      ];

      const invs = floatingResult.data.investments;
      stats.floatingCount = invs.length;

      for (const inv of invs) {
        if (inv.status === "active") stats.floatingActive++;
        stats.floatingTotalCapital += Math.round(inv.netInvestorFund);
        stats.floatingTotalPV += Math.round(inv.presentValueFund);
        stats.floatingTotalGain += Math.round(inv.totalGainedFund ?? 0);

        const perfs = inv.monthlyPerformance?.length ? inv.monthlyPerformance : [null];
        for (const m of perfs) {
          ws.addRow({
            account: inv.accountNumber,
            investor: mask(inv.investorName ?? inv.investorEmail ?? ""),
            gross: Math.round(inv.grossCapital),
            fee: Math.round(inv.adminFee),
            net: Math.round(inv.netInvestorFund),
            status: inv.status,
            start: fmtDate(inv.transactionDate),
            end: fmtDate(inv.endDate),
            pv: Math.round(inv.presentValueFund),
            gained: Math.round(inv.totalGainedFund ?? 0),
            month: m?.monthLabel ?? "",
            rate: m?.growthRate ?? "",
            days: m?.isFirstMonth ? `${m.daysActive}/${m.totalDaysInMonth}` : "",
            prev: m ? Math.round(m.previousMonthValue) : "",
            mpv: m ? Math.round(m.presentValueFund) : "",
            mgain: m ? Math.round(m.gainedFund) : "",
            rule: m?.appliedRule ?? "",
            redemptions: m?.redemptions?.reduce((s: number, r: any) => s + r.amount, 0) || "",
          });
        }
      }

      styleHeader(ws);
      // Format columns
      ws.getColumn("gross").numFmt = IDR_FMT;
      ws.getColumn("fee").numFmt = IDR_FMT;
      ws.getColumn("net").numFmt = IDR_FMT;
      ws.getColumn("pv").numFmt = IDR_FMT;
      ws.getColumn("gained").numFmt = IDR_FMT;
      ws.getColumn("prev").numFmt = IDR_FMT;
      ws.getColumn("mpv").numFmt = IDR_FMT;
      ws.getColumn("mgain").numFmt = IDR_FMT;
      // Stripe rows
      ws.eachRow((row, num) => {
        if (num > 1 && num % 2 === 0) {
          row.eachCell((cell) => { cell.fill = stripeFill; });
        }
        if (num > 1) {
          row.eachCell((cell) => {
            cell.border = { bottom: { style: "hair", color: { argb: "E0E0E0" } } };
            cell.font = { size: 9 };
          });
        }
      });
      autoWidth(ws);
    }
  } catch (e) {
    console.error("Floating rate export error:", e);
  }

  // --- Fixed Rate ---
  try {
    const fixedResult = await getFlatRateInvestments({ page: 1, pageSize: 9999 });
    if (fixedResult?.data) {
      const ws = wb.addWorksheet("Fixed Rate", {
        properties: { tabColor: { argb: "4CAF50" } },
      });
      ws.columns = [
        { header: "Account", key: "account" },
        { header: "Gross Capital", key: "gross" },
        { header: "Admin Fee", key: "fee" },
        { header: "Net Capital", key: "net" },
        { header: "Rate %", key: "rate" },
        { header: "Status", key: "status" },
        { header: "Start Date", key: "start" },
        { header: "End Date", key: "end" },
        { header: "Current Value", key: "cv" },
        { header: "Total Redemptions", key: "redeemed" },
        { header: "Month", key: "month" },
        { header: "Days", key: "days" },
        { header: "Beginning Balance", key: "begin" },
        { header: "Monthly Interest", key: "interest" },
        { header: "Ending Balance", key: "ending" },
      ];

      stats.fixedCount = fixedResult.data.length;

      for (const inv of fixedResult.data) {
        if (inv.status === "active") stats.fixedActive++;
        stats.fixedTotalCapital += Math.round(inv.netCapital);
        stats.fixedTotalPV += Math.round(inv.currentValue);

        const months = inv.monthlyData?.length ? inv.monthlyData : [null];
        for (const m of months) {
          ws.addRow({
            account: inv.name,
            gross: Math.round(inv.grossCapital),
            fee: Math.round(inv.adminFee),
            net: Math.round(inv.netCapital),
            rate: inv.rate,
            status: inv.status,
            start: fmtDate(inv.transDate),
            end: fmtDate(inv.endDate),
            cv: Math.round(inv.currentValue),
            redeemed: Math.round(inv.totalRedemptions),
            month: m?.monthYear ?? "",
            days: m?.daysInPeriod ?? "",
            begin: m ? Math.round(m.beginningBalance) : "",
            interest: m ? Math.round(m.monthlyInterest) : "",
            ending: m ? Math.round(m.endingBalance) : "",
          });
        }
      }

      styleHeader(ws);
      ["gross", "fee", "net", "cv", "redeemed", "begin", "interest", "ending"].forEach((k) => {
        ws.getColumn(k).numFmt = IDR_FMT;
      });
      ws.eachRow((row, num) => {
        if (num > 1 && num % 2 === 0) row.eachCell((cell) => { cell.fill = stripeFill; });
        if (num > 1) row.eachCell((cell) => {
          cell.border = { bottom: { style: "hair", color: { argb: "E0E0E0" } } };
          cell.font = { size: 9 };
        });
      });
      autoWidth(ws);
    }
  } catch (e) {
    console.error("Fixed rate export error:", e);
  }

  // --- Installments ---
  try {
    const installResult = await getAdminInstallmentInvestments({ page: 1, pageSize: 9999 });
    if (installResult?.data) {
      const ws = wb.addWorksheet("Installments", {
        properties: { tabColor: { argb: "FF9800" } },
      });
      ws.columns = [
        { header: "Account", key: "account" },
        { header: "Investor", key: "investor" },
        { header: "Gross Capital", key: "gross" },
        { header: "Admin Fee", key: "fee" },
        { header: "Net Capital", key: "net" },
        { header: "Type", key: "type" },
        { header: "Monthly CoF", key: "cof" },
        { header: "Duration", key: "dur" },
        { header: "Status", key: "status" },
        { header: "Start Date", key: "start" },
        { header: "End Date", key: "end" },
        { header: "Present Value", key: "pv" },
        { header: "Total Gained", key: "gained" },
        { header: "Month", key: "month" },
        { header: "Principal", key: "principal" },
        { header: "Interest", key: "interest" },
        { header: "Total Payment", key: "total" },
        { header: "NPV", key: "npv" },
      ];

      stats.installCount = installResult.data.length;

      for (const inv of installResult.data) {
        if (inv.status === "active") stats.installActive++;
        stats.installTotalCapital += Math.round(inv.netCapital);
        stats.installTotalPV += Math.round(inv.presentValueFund);

        const months = inv.monthlyData?.length ? inv.monthlyData : [null];
        for (const m of months) {
          ws.addRow({
            account: inv.accountNumber,
            investor: mask(inv.investorEmail),
            gross: Math.round(inv.grossCapital),
            fee: Math.round(inv.adminFee),
            net: Math.round(inv.netCapital),
            type: inv.investmentType,
            cof: inv.monthlyCof,
            dur: inv.durationMonths,
            status: inv.status,
            start: fmtDate(inv.startDate),
            end: fmtDate(inv.endDate),
            pv: Math.round(inv.presentValueFund),
            gained: Math.round(inv.totalGainedFunds),
            month: m?.monthYear ?? "",
            principal: m ? Math.round(m.principalPayment) : "",
            interest: m ? Math.round(m.interestPayment) : "",
            total: m ? Math.round(m.totalPayment) : "",
            npv: m ? Math.round(m.netPresentValue) : "",
          });
        }
      }

      styleHeader(ws);
      ["gross", "fee", "net", "pv", "gained", "principal", "interest", "total", "npv"].forEach((k) => {
        ws.getColumn(k).numFmt = IDR_FMT;
      });
      ws.eachRow((row, num) => {
        if (num > 1 && num % 2 === 0) row.eachCell((cell) => { cell.fill = stripeFill; });
        if (num > 1) row.eachCell((cell) => {
          cell.border = { bottom: { style: "hair", color: { argb: "E0E0E0" } } };
          cell.font = { size: 9 };
        });
      });
      autoWidth(ws);
    }
  } catch (e) {
    console.error("Installments export error:", e);
  }

  // --- Capital Market ---
  try {
    const db = createDrizzleConnection();
    const cmData = await db
      .select({
        accountId: capitalMarketAccounts.id,
        investorName: profiles.full_name,
        investorEmail: authUsers.email,
        performanceDate: capitalMarketPerformance.performance_date,
        totalInvested: capitalMarketPerformance.total_invested,
        grossPerformance: capitalMarketPerformance.gross_performance,
        netPerformance: capitalMarketPerformance.net_performance,
      })
      .from(capitalMarketAccounts)
      .leftJoin(profiles, eq(capitalMarketAccounts.user_id, profiles.id))
      .leftJoin(authUsers, eq(profiles.id, authUsers.id))
      .leftJoin(
        capitalMarketPerformance,
        eq(capitalMarketPerformance.capital_market_account_id, capitalMarketAccounts.id)
      )
      .orderBy(desc(capitalMarketPerformance.performance_date));

    const ws = wb.addWorksheet("Capital Market", {
      properties: { tabColor: { argb: "9C27B0" } },
    });
    ws.columns = [
      { header: "Investor", key: "investor" },
      { header: "Date", key: "date" },
      { header: "Total Invested", key: "invested" },
      { header: "Gross Performance", key: "gross" },
      { header: "Net Performance", key: "net" },
    ];

    const seenAccounts = new Set<number>();
    for (const r of cmData) {
      seenAccounts.add(r.accountId);
      if (r.totalInvested) stats.cmTotalInvested = Math.max(stats.cmTotalInvested, Math.round(Number(r.totalInvested)));
      if (r.grossPerformance) stats.cmTotalGross += Math.round(Number(r.grossPerformance));

      ws.addRow({
        investor: mask(r.investorName ?? r.investorEmail ?? ""),
        date: fmtDate(r.performanceDate),
        invested: r.totalInvested ? Math.round(Number(r.totalInvested)) : "",
        gross: r.grossPerformance ? Math.round(Number(r.grossPerformance)) : "",
        net: r.netPerformance ? Math.round(Number(r.netPerformance)) : "",
      });
    }
    stats.cmCount = seenAccounts.size;

    styleHeader(ws);
    ["invested", "gross", "net"].forEach((k) => {
      ws.getColumn(k).numFmt = IDR_FMT;
    });
    ws.eachRow((row, num) => {
      if (num > 1 && num % 2 === 0) row.eachCell((cell) => { cell.fill = stripeFill; });
      if (num > 1) row.eachCell((cell) => {
        cell.border = { bottom: { style: "hair", color: { argb: "E0E0E0" } } };
        cell.font = { size: 9 };
      });
    });
    autoWidth(ws);
  } catch (e) {
    console.error("Capital market export error:", e);
  }

  // --- Summary (last sheet, but useful as overview) ---
  addSummarySheet(wb, stats);

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        `attachment; filename="galfa-export-${format(new Date(), "yyyy-MM-dd")}.xlsx"`,
    },
  });
}
