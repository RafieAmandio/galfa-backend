"use server";

import { getFloatingRateInvestmentsWithMonthlyPerformancePaginatedOptimized } from "./get-floating-rate-investments-with-monthly-performance-paginated-optimized/index";

export async function exportAllFloatingRateData() {
  return getFloatingRateInvestmentsWithMonthlyPerformancePaginatedOptimized({
    limit: 9999,
    page: 1,
  });
}
