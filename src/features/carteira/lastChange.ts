import type { PortfolioCompany } from "@/api/partners";

type LastChange = NonNullable<PortfolioCompany["last_change"]>;

const ORIGIN: Record<string, string> = {
  client: "cliente",
  partner: "parceiro",
  system: "sistema",
};

/** Quem fez a última modificação. "Equipe AG3" só para a equipe; o parceiro lê "suporte" (white label). */
export function lastChangeBy(change: LastChange, staff: boolean): string | null {
  const origin =
    change.origin === "support" || change.origin === "global_admin"
      ? staff
        ? "equipe AG3"
        : "suporte"
      : change.origin
        ? (ORIGIN[change.origin] ?? null)
        : null;
  if (change.by) return origin ? `${change.by} (${origin})` : change.by;
  return origin;
}
