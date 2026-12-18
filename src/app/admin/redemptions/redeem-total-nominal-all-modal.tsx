"use client";

import React, { useState, useEffect } from "react";
import { redeemFlatRateAccount } from "@/features/flat-rate/actions/redemption-flat-rate-account";
import { redeemFloatingRateAccount } from "@/features/floating-rate/actions/redemption-floating-rate-account";
import {
  getAllAccountsForRedemption,
  type UnifiedAccountForRedemption,
} from "./get-all-accounts-for-redemption";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { format } from "date-fns";
import { CalendarIcon, Search, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface RedeemTotalNominalAllModalProps {
  onRedemptionComplete?: () => void;
  trigger?: React.ReactNode;
}

interface AllocationRow {
  accountId: number;
  name: string;
  type: "fix" | "floating";
  currentValue: number;
  allocatedAmount: number;
}

export function RedeemTotalNominalAllModal({
  onRedemptionComplete,
  trigger,
}: RedeemTotalNominalAllModalProps) {
  const [open, setOpen] = useState(false);
  const [accounts, setAccounts] = useState<UnifiedAccountForRedemption[]>([]);
  const [selectedAccountIds, setSelectedAccountIds] = useState<Set<number>>(
    new Set()
  );
  const [totalAmount, setTotalAmount] = useState("");
  const [redemptionDate, setRedemptionDate] = useState<Date>(new Date());
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [accountSearch, setAccountSearch] = useState("");
  const [results, setResults] = useState<
    {
      accountId: number;
      name: string;
      amount: number;
      success: boolean;
      message: string;
    }[]
  >([]);

  const loadAccounts = async (date: Date) => {
    setLoadingAccounts(true);
    try {
      const data = await getAllAccountsForRedemption(date);
      setAccounts(data);
    } catch {
      setMessage({ type: "error", text: "Failed to load accounts" });
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    if (open) loadAccounts(redemptionDate);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setSelectedAccountIds(new Set());
      setTotalAmount("");
      setDescription("");
      setMessage(null);
      setRedemptionDate(new Date());
      setAccountSearch("");
      setResults([]);
    }
  }, [open]);

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);

  const selectedAccounts = accounts.filter((a) =>
    selectedAccountIds.has(a.id)
  );
  const totalSelectedValue = selectedAccounts.reduce(
    (sum, a) => sum + a.currentValue,
    0
  );
  const parsedTotal = parseFloat(totalAmount) || 0;
  const exceedsTotal = parsedTotal > totalSelectedValue;

  const allocations: AllocationRow[] = selectedAccounts.map((acc) => {
    const proportion =
      totalSelectedValue > 0 ? acc.currentValue / totalSelectedValue : 0;
    return {
      accountId: acc.id,
      name: acc.name,
      type: acc.type,
      currentValue: acc.currentValue,
      allocatedAmount: Math.round(parsedTotal * proportion),
    };
  });

  const toggleAccount = (id: number) => {
    setSelectedAccountIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    const visible = filteredAccountList;
    setSelectedAccountIds(new Set(visible.map((a) => a.id)));
  };

  const deselectAll = () => setSelectedAccountIds(new Set());

  const handleDateChange = (date: Date | undefined) => {
    if (date) {
      setRedemptionDate(date);
      loadAccounts(date);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedAccountIds.size === 0 || parsedTotal <= 0) {
      setMessage({
        type: "error",
        text: "Select accounts and enter a valid total amount",
      });
      return;
    }
    if (exceedsTotal) {
      setMessage({
        type: "error",
        text: `Total amount exceeds combined balance of ${formatCurrency(totalSelectedValue)}`,
      });
      return;
    }

    setLoading(true);
    setMessage({ type: "success", text: "Processing redemptions..." });
    setResults([]);

    const batchResults: typeof results = [];

    for (const alloc of allocations) {
      if (alloc.allocatedAmount <= 0) continue;
      const redeemFn =
        alloc.type === "fix" ? redeemFlatRateAccount : redeemFloatingRateAccount;
      const result = await redeemFn({
        accountId: alloc.accountId,
        redemptionAmount: alloc.allocatedAmount,
        redemptionDate,
        description:
          description || `Batch redemption - total ${formatCurrency(parsedTotal)}`,
      });
      batchResults.push({
        accountId: alloc.accountId,
        name: alloc.name,
        amount: alloc.allocatedAmount,
        success: result.success,
        message: result.message,
      });
    }

    setResults(batchResults);
    const allSuccess = batchResults.every((r) => r.success);
    const successCount = batchResults.filter((r) => r.success).length;

    setMessage({
      type: allSuccess ? "success" : "error",
      text: allSuccess
        ? `All ${successCount} redemptions processed successfully`
        : `${successCount}/${batchResults.length} redemptions succeeded`,
    });

    setLoading(false);
    if (allSuccess) {
      onRedemptionComplete?.();
      setTimeout(() => setOpen(false), 3000);
    }
  };

  const filteredAccountList = accounts.filter((a) => {
    if (!accountSearch) return true;
    const q = accountSearch.toLowerCase();
    return a.name.toLowerCase().includes(q);
  });

  const typeLabel = (t: "fix" | "floating") =>
    t === "fix" ? "Fix" : "Float";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            variant="outline"
            className="flex items-center gap-2 cursor-pointer border-purple-300 text-purple-700 hover:bg-purple-50"
          >
            Total Nominal Redemption (All)
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold text-gray-900">
            Total Nominal Redemption (All Account Types)
          </DialogTitle>
          <DialogDescription>
            Enter a total redemption amount and select accounts across all types
            (fixed rate &amp; floating rate). The amount will be distributed
            proportionally based on each account&apos;s current value.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Redemption Date *
                </label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !redemptionDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {redemptionDate ? (
                        format(redemptionDate, "PPP")
                      ) : (
                        <span>Pick a date</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={redemptionDate}
                      onSelect={handleDateChange}
                      initialFocus
                      captionLayout="dropdown"
                      fromYear={2020}
                      toYear={2030}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Total Redemption Amount (IDR) *
                </label>
                <input
                  type="number"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  placeholder="Enter total amount to redeem"
                  className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                  min="1"
                />
                {parsedTotal > 0 && selectedAccountIds.size > 0 && (
                  <p
                    className={cn(
                      "text-sm mt-1",
                      exceedsTotal
                        ? "text-red-600 font-medium"
                        : "text-gray-600"
                    )}
                  >
                    {exceedsTotal
                      ? `Exceeds combined balance of ${formatCurrency(totalSelectedValue)}`
                      : `Distributing across ${selectedAccountIds.size} accounts (combined: ${formatCurrency(totalSelectedValue)})`}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description (Optional)
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add a note..."
                  rows={2}
                  className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">
                  Select Accounts *
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={selectAll}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={deselectAll}
                    className="text-xs text-gray-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 px-3 py-2 border rounded-md">
                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                <Input
                  placeholder="Search account..."
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  className="h-7 border-0 p-0 shadow-none focus-visible:ring-0"
                />
              </div>

              {loadingAccounts ? (
                <div className="p-4 text-center text-gray-500 border rounded-md">
                  Loading accounts...
                </div>
              ) : (
                <div className="max-h-[280px] overflow-y-auto border rounded-md divide-y">
                  {filteredAccountList.map((acc) => (
                    <label
                      key={acc.id}
                      className={cn(
                        "flex items-start gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50",
                        selectedAccountIds.has(acc.id) && "bg-blue-50"
                      )}
                    >
                      <Checkbox
                        checked={selectedAccountIds.has(acc.id)}
                        onCheckedChange={() => toggleAccount(acc.id)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate flex items-center gap-2">
                          {acc.name}
                          <span
                            className={cn(
                              "text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0",
                              acc.type === "fix"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-green-100 text-green-700"
                            )}
                          >
                            {typeLabel(acc.type)}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatCurrency(acc.currentValue)}
                        </div>
                      </div>
                    </label>
                  ))}
                  {filteredAccountList.length === 0 && (
                    <div className="py-4 text-center text-sm text-muted-foreground">
                      No accounts found
                    </div>
                  )}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {selectedAccountIds.size} selected
              </p>
            </div>
          </div>

          {parsedTotal > 0 && allocations.length > 0 && !exceedsTotal && (
            <div className="border rounded-lg overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 border-b">
                <h4 className="text-sm font-medium text-gray-700">
                  Distribution Preview
                </h4>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50/50">
                    <th className="text-left px-4 py-2 font-medium text-gray-600">
                      Account
                    </th>
                    <th className="text-left px-4 py-2 font-medium text-gray-600">
                      Type
                    </th>
                    <th className="text-right px-4 py-2 font-medium text-gray-600">
                      Current Value
                    </th>
                    <th className="text-right px-4 py-2 font-medium text-gray-600">
                      Proportion
                    </th>
                    <th className="text-right px-4 py-2 font-medium text-gray-600">
                      Redeem Amount
                    </th>
                    <th className="text-right px-4 py-2 font-medium text-gray-600">
                      Remaining
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {allocations.map((alloc) => (
                    <tr
                      key={alloc.accountId}
                      className="border-b last:border-0"
                    >
                      <td className="px-4 py-2">
                        <div className="font-medium truncate max-w-[200px]">
                          {alloc.name}
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={cn(
                            "text-[10px] px-1.5 py-0.5 rounded font-medium",
                            alloc.type === "fix"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-green-100 text-green-700"
                          )}
                        >
                          {typeLabel(alloc.type)}
                        </span>
                      </td>
                      <td className="text-right px-4 py-2 tabular-nums">
                        {formatCurrency(alloc.currentValue)}
                      </td>
                      <td className="text-right px-4 py-2 tabular-nums">
                        {totalSelectedValue > 0
                          ? (
                              (alloc.currentValue / totalSelectedValue) *
                              100
                            ).toFixed(1)
                          : 0}
                        %
                      </td>
                      <td className="text-right px-4 py-2 tabular-nums font-medium text-red-700">
                        {formatCurrency(alloc.allocatedAmount)}
                      </td>
                      <td className="text-right px-4 py-2 tabular-nums">
                        {formatCurrency(
                          alloc.currentValue - alloc.allocatedAmount
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 font-medium">
                    <td className="px-4 py-2" colSpan={2}>
                      Total
                    </td>
                    <td className="text-right px-4 py-2 tabular-nums">
                      {formatCurrency(totalSelectedValue)}
                    </td>
                    <td className="text-right px-4 py-2">100%</td>
                    <td className="text-right px-4 py-2 tabular-nums text-red-700">
                      {formatCurrency(
                        allocations.reduce((s, a) => s + a.allocatedAmount, 0)
                      )}
                    </td>
                    <td className="text-right px-4 py-2 tabular-nums">
                      {formatCurrency(
                        totalSelectedValue -
                          allocations.reduce(
                            (s, a) => s + a.allocatedAmount,
                            0
                          )
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {results.length > 0 && (
            <div className="border rounded-lg overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 border-b">
                <h4 className="text-sm font-medium text-gray-700">Results</h4>
              </div>
              <div className="divide-y">
                {results.map((r) => (
                  <div
                    key={r.accountId}
                    className={cn(
                      "px-4 py-2 flex items-center justify-between text-sm",
                      r.success ? "bg-green-50" : "bg-red-50"
                    )}
                  >
                    <div>
                      <span className="font-medium">{r.name}</span>
                      <span className="ml-2 text-muted-foreground">
                        {formatCurrency(r.amount)}
                      </span>
                    </div>
                    <span
                      className={
                        r.success ? "text-green-700" : "text-red-700"
                      }
                    >
                      {r.success ? "Done" : r.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {message && (
            <div
              className={cn(
                "p-4 rounded-md",
                message.type === "success"
                  ? "bg-green-50 text-green-800 border border-green-200"
                  : "bg-red-50 text-red-800 border border-red-200"
              )}
            >
              {message.text}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={
                loading ||
                selectedAccountIds.size === 0 ||
                parsedTotal <= 0 ||
                exceedsTotal
              }
              className="min-w-[160px]"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing...
                </span>
              ) : (
                `Redeem ${formatCurrency(parsedTotal)}`
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
