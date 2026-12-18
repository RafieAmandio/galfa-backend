"use client";

import { useRouter } from "next/navigation";
import { MutationsAdminTable } from "@/features/mutations/components/mutations-admin-table";
import { RedeemFlatRateModal } from "@/features/flat-rate/components/redeem-flat-rate-modal";
import { RedeemTotalNominalFlatRateModal } from "@/features/flat-rate/components/redeem-total-nominal-flat-rate-modal";
import { RedeemFloatingRateModal } from "@/features/floating-rate/components/redeem-floating-rate-modal";
import { RedeemTotalNominalModal } from "@/features/floating-rate/components/redeem-total-nominal-modal";
import { RedeemTotalNominalAllModal } from "./redeem-total-nominal-all-modal";
import { Button } from "@/components/ui/button";

export function RedemptionsView() {
  const router = useRouter();
  const handleRefresh = () => router.refresh();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Redemptions</h1>
          <p className="text-sm text-muted-foreground">
            All redemption transactions across investment accounts
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <RedeemFlatRateModal
            onRedemptionComplete={handleRefresh}
            trigger={
              <Button variant="outline" className="cursor-pointer border-red-300 text-red-700 hover:bg-red-50">
                Redeem Fixed Rate
              </Button>
            }
          />
          <RedeemTotalNominalFlatRateModal
            onRedemptionComplete={handleRefresh}
            trigger={
              <Button variant="outline" className="cursor-pointer border-red-300 text-red-700 hover:bg-red-50">
                Total Nominal (Fixed)
              </Button>
            }
          />
          <RedeemFloatingRateModal
            onRedemptionComplete={handleRefresh}
            trigger={
              <Button variant="outline" className="cursor-pointer border-orange-300 text-orange-700 hover:bg-orange-50">
                Redeem Floating Rate
              </Button>
            }
          />
          <RedeemTotalNominalModal
            onRedemptionComplete={handleRefresh}
            trigger={
              <Button variant="outline" className="cursor-pointer border-orange-300 text-orange-700 hover:bg-orange-50">
                Total Nominal (Floating)
              </Button>
            }
          />
          <RedeemTotalNominalAllModal
            onRedemptionComplete={handleRefresh}
            trigger={
              <Button variant="outline" className="cursor-pointer border-purple-300 text-purple-700 hover:bg-purple-50">
                Total Nominal (All)
              </Button>
            }
          />
        </div>
      </div>
      <MutationsAdminTable typeFilter="redemption" />
    </div>
  );
}
