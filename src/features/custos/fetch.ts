import { useQuery } from "@tanstack/react-query";
import { costsApi, type CostsParams } from "@/api/costs";
import type { CostsRange } from "./types";

/** Parâmetros das rotas de custos (período e cliente), no formato do backend. */
export function costsParams(
  range: CostsRange,
  company = "all",
  extra?: Record<string, string | number>
): CostsParams {
  return {
    period: range.period === "custom" ? "30d" : range.period,
    start_date: range.startDate,
    end_date: range.endDate,
    company_id: company !== "all" ? company : undefined,
    ...extra,
  };
}

/** Clientes para os filtros do Financeiro. */
export function useCostsCompanies() {
  return useQuery({
    queryKey: ["costs", "companies"],
    queryFn: costsApi.companies,
    staleTime: 300_000,
  });
}
