import { describe, expect, it } from "vitest";
import { clientCostsHtml } from "./costsPrint";
import type { Report } from "./types";
const report: Report = {
  range: { start: "2026-09-01T00:00:00Z", end: "2026-09-30T23:59:59Z", timezone: "UTC" },
  providers: [],
  by_company: [
    {
      company_id: "a",
      company_name: "Cliente <script>alert(1)</script>",
      provider: "openai",
      costs: [{ currency: "USD", actual: 0, estimated: 10, unknown: 0 }],
      total_tokens: 120,
      usage_records: 1,
      unpriced_records: 0,
      messages_in: 0,
      messages_out: 0,
      messages_other: 0,
    },
  ],
};
describe("PDF por cliente", () => {
  it("impede exportar todos os clientes ou dados de outro cliente", () => {
    expect(() => clientCostsHtml(report, "all")).toThrow();
    expect(() => clientCostsHtml(report, "b")).toThrow();
    expect(() => clientCostsHtml({ ...report, by_company: [] }, "a")).toThrow();
  });
  it("escapa nomes e registra período, classificação e cotação", () => {
    const html = clientCostsHtml(report, "a", {
      rate: 5.2,
      source: "Cotação manual",
      quoted_at: "2026-10-06T13:00:00Z",
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("52,00");
    expect(html).toContain("Cotação manual");
    expect(html).toContain("Valores não conciliados");
    expect(html).toContain("Estimado");
  });
  it("não inventa reais quando falta cotação", () => {
    expect(clientCostsHtml(report, "a")).toContain("Cotação indisponível");
    expect(clientCostsHtml(report, "a", { rate: NaN, source: "x", quoted_at: "" })).not.toContain(
      "Equivalente:"
    );
  });
});

it("PDF discrimina base × instâncias sem somar projeção ao subtotal histórico", () => {
  const html = clientCostsHtml(
    {
      ...report,
      inventory_as_of: "2026-10-06T13:00:00Z",
      by_company: [
        ...report.by_company,
        {
          ...report.by_company[0]!,
          provider: "z-api",
          costs: [],
          registered_instances: 3,
          instance_projection: {
            unit_price: 79.9,
            quantity: 3,
            total: 239.7,
            currency: "BRL",
            basis: "current_registered_instances",
          },
        },
      ],
    },
    "a",
    { rate: 5.2, source: "Cotação manual", quoted_at: "2026-10-06T13:00:00Z" }
  );
  expect(html).toContain("multiplicador: 3");
  expect(html).toContain("79,90 × 3");
  expect(html).toContain("239,70");
  expect(html).toContain("Projeção do cadastro atual");
  const subtotal = html
    .split('<div class="summary">')[1]!
    .split('<div class="summary-metrics">')[0];
  expect(subtotal).toContain("52,00");
  expect(subtotal).not.toContain("239,70");
  expect(subtotal).not.toContain("291,70");
  expect(html).toContain("projeções por instância não entram no subtotal");
});
