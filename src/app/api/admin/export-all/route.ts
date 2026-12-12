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
import * as XLSX from "xlsx";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const wb = XLSX.utils.book_new();

  // --- Floating Rate ---
  try {
    const floatingResult = await exportAllFloatingRateData();
    if (floatingResult?.success && floatingResult.data) {
      const rows: any[][] = [];
      for (const inv of floatingResult.data.investments) {
        if (!inv.monthlyPerformance?.length) {
          rows.push([
            inv.accountNumber,
            inv.investorName ?? inv.investorEmail ?? "",
            Math.round(inv.grossCapital),
            Math.round(inv.adminFee),
            Math.round(inv.netInvestorFund),
            inv.status,
            inv.transactionDate ? new Date(inv.transactionDate) : "",
            inv.endDate ? new Date(inv.endDate) : "",
            Math.round(inv.presentValueFund),
            Math.round(inv.totalGainedFund ?? 0),
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
          ]);
        } else {
          for (const m of inv.monthlyPerformance) {
            rows.push([
              inv.accountNumber,
              inv.investorName ?? inv.investorEmail ?? "",
              Math.round(inv.grossCapital),
              Math.round(inv.adminFee),
              Math.round(inv.netInvestorFund),
              inv.status,
              inv.transactionDate ? new Date(inv.transactionDate) : "",
              inv.endDate ? new Date(inv.endDate) : "",
              Math.round(inv.presentValueFund),
              Math.round(inv.totalGainedFund ?? 0),
              m.monthLabel,
              m.growthRate?.toFixed(2) ?? "",
              m.isFirstMonth
                ? `${m.daysActive}/${m.totalDaysInMonth}`
                : "",
              Math.round(m.previousMonthValue),
              Math.round(m.presentValueFund),
              Math.round(m.gainedFund),
              m.appliedRule ?? "",
              m.redemptions?.reduce(
                (s: number, r: any) => s + r.amount,
                0
              ) || "",
            ]);
          }
        }
      }
      const header = [
        "Account",
        "Investor",
        "Gross Capital",
        "Admin Fee",
        "Net Fund",
        "Status",
        "Start Date",
        "End Date",
        "Present Value",
        "Gained Fund",
        "Month",
        "Growth Rate %",
        "Days Active",
        "Prev Value",
        "Month PV",
        "Month Gain",
        "Rule",
        "Redemptions",
      ];
      const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
      XLSX.utils.book_append_sheet(wb, ws, "Floating Rate");
    }
  } catch (e) {
    console.error("Floating rate export error:", e);
  }

  // --- Fixed Rate ---
  try {
    const fixedResult = await getFlatRateInvestments({
      page: 1,
      pageSize: 9999,
    });
    if (fixedResult?.data) {
      const rows: any[][] = [];
      for (const inv of fixedResult.data) {
        if (!inv.monthlyData?.length) {
          rows.push([
            inv.name,
            Math.round(inv.grossCapital),
            Math.round(inv.adminFee),
            Math.round(inv.netCapital),
            inv.rate,
            inv.status,
            inv.transDate ? new Date(inv.transDate) : "",
            inv.endDate ? new Date(inv.endDate) : "",
            Math.round(inv.currentValue),
            Math.round(inv.totalRedemptions),
            "",
            "",
            "",
            "",
            "",
          ]);
        } else {
          for (const m of inv.monthlyData) {
            rows.push([
              inv.name,
              Math.round(inv.grossCapital),
              Math.round(inv.adminFee),
              Math.round(inv.netCapital),
              inv.rate,
              inv.status,
              inv.transDate ? new Date(inv.transDate) : "",
              inv.endDate ? new Date(inv.endDate) : "",
              Math.round(inv.currentValue),
              Math.round(inv.totalRedemptions),
              m.monthYear,
              m.daysInPeriod,
              Math.round(m.beginningBalance),
              Math.round(m.monthlyInterest),
              Math.round(m.endingBalance),
            ]);
          }
        }
      }
      const header = [
        "Account",
        "Gross Capital",
        "Admin Fee",
        "Net Capital",
        "Rate %",
        "Status",
        "Start Date",
        "End Date",
        "Current Value",
        "Total Redemptions",
        "Month",
        "Days In Period",
        "Beginning Balance",
        "Monthly Interest",
        "Ending Balance",
      ];
      const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
      XLSX.utils.book_append_sheet(wb, ws, "Fixed Rate");
    }
  } catch (e) {
    console.error("Fixed rate export error:", e);
  }

  // --- Installments ---
  try {
    const installResult = await getAdminInstallmentInvestments({
      page: 1,
      pageSize: 9999,
    });
    if (installResult?.data) {
      const rows: any[][] = [];
      for (const inv of installResult.data) {
        if (!inv.monthlyData?.length) {
          rows.push([
            inv.accountNumber,
            inv.investorEmail,
            Math.round(inv.grossCapital),
            Math.round(inv.adminFee),
            Math.round(inv.netCapital),
            inv.investmentType,
            inv.monthlyCof,
            inv.durationMonths,
            inv.status,
            inv.startDate ? new Date(inv.startDate) : "",
            inv.endDate ? new Date(inv.endDate) : "",
            Math.round(inv.presentValueFund),
            Math.round(inv.totalGainedFunds),
            "",
            "",
            "",
            "",
            "",
          ]);
        } else {
          for (const m of inv.monthlyData) {
            rows.push([
              inv.accountNumber,
              inv.investorEmail,
              Math.round(inv.grossCapital),
              Math.round(inv.adminFee),
              Math.round(inv.netCapital),
              inv.investmentType,
              inv.monthlyCof,
              inv.durationMonths,
              inv.status,
              inv.startDate ? new Date(inv.startDate) : "",
              inv.endDate ? new Date(inv.endDate) : "",
              Math.round(inv.presentValueFund),
              Math.round(inv.totalGainedFunds),
              m.monthYear,
              Math.round(m.principalPayment),
              Math.round(m.interestPayment),
              Math.round(m.totalPayment),
              Math.round(m.netPresentValue),
            ]);
          }
        }
      }
      const header = [
        "Account",
        "Investor",
        "Gross Capital",
        "Admin Fee",
        "Net Capital",
        "Type",
        "Monthly CoF",
        "Duration (Months)",
        "Status",
        "Start Date",
        "End Date",
        "Present Value",
        "Total Gained",
        "Month",
        "Principal Payment",
        "Interest Payment",
        "Total Payment",
        "NPV",
      ];
      const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
      XLSX.utils.book_append_sheet(wb, ws, "Installments");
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

    const rows: any[][] = [];
    for (const r of cmData) {
      rows.push([
        r.investorName ?? r.investorEmail ?? "",
        r.performanceDate ? new Date(r.performanceDate) : "",
        r.totalInvested ? Math.round(Number(r.totalInvested)) : "",
        r.grossPerformance ? Math.round(Number(r.grossPerformance)) : "",
        r.netPerformance ? Math.round(Number(r.netPerformance)) : "",
      ]);
    }
    const header = [
      "Investor",
      "Date",
      "Total Invested",
      "Gross Performance",
      "Net Performance",
    ];
    const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
    XLSX.utils.book_append_sheet(wb, ws, "Capital Market");
  } catch (e) {
    console.error("Capital market export error:", e);
  }

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return new NextResponse(buf, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="galfa-all-investments-export.xlsx"',
    },
  });
}
