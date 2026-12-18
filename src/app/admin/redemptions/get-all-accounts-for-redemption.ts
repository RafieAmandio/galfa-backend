"use server";

import { getAccountsForRedemptionWithBalance } from "@/features/flat-rate/actions/get-accounts-for-redemption-with-balance";
import { getFloatingRateAccountsForRedemption } from "@/features/floating-rate/actions/get-floating-rate-accounts-for-redemption/index";

export interface UnifiedAccountForRedemption {
  id: number;
  name: string;
  type: "fix" | "floating";
  currentValue: number;
}

export async function getAllAccountsForRedemption(
  redemptionDate: Date
): Promise<UnifiedAccountForRedemption[]> {
  const [fixAccounts, floatingAccounts] = await Promise.all([
    getAccountsForRedemptionWithBalance(redemptionDate),
    getFloatingRateAccountsForRedemption(redemptionDate),
  ]);

  const unified: UnifiedAccountForRedemption[] = [];

  for (const a of fixAccounts) {
    unified.push({
      id: a.id,
      name: `${a.investorName} - ${a.accountNumber}`.replace(/^\s*-\s*/, ""),
      type: "fix",
      currentValue: a.currentValue,
    });
  }

  for (const a of floatingAccounts) {
    unified.push({
      id: a.id,
      name: `${a.investorName} - ${a.accountNumber}`.replace(/^\s*-\s*/, ""),
      type: "floating",
      currentValue: a.currentValue,
    });
  }

  return unified;
}
