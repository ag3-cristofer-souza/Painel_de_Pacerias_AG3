import { describe, expect, it } from "vitest";
import { alertDetails } from "./detail";

describe("alertDetails", () => {
  it("canal parado: ocorrências e motivo técnico", () => {
    expect(
      alertDetails("account_issue", {
        canal: "Vendas",
        ocorrencias: 3,
        motivo: "meta:131042 Business eligibility payment issue",
      })
    ).toEqual([
      { label: "Ocorrências", value: "3" },
      { label: "Motivo técnico", value: "meta:131042 Business eligibility payment issue" },
    ]);
  });

  it("problemas da Meta juntos numa linha; vazios somem", () => {
    expect(
      alertDetails("meta_restricted", { problemas: ["Erro no meio de pagamento", "", 7] })
    ).toEqual([{ label: "Problemas na Meta", value: "Erro no meio de pagamento" }]);
    expect(alertDetails("meta_restricted", { problemas: [] })).toEqual([]);
  });

  it("tipo sem linha conhecida ou detalhe ausente: nada", () => {
    expect(alertDetails("channel_down", { canal: "Vendas" })).toEqual([]);
    expect(alertDetails("account_issue", undefined)).toEqual([]);
  });
});
