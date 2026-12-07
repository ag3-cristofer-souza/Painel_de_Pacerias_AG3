import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  createContext,
  useContext,
  useId,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import type { CostsRange } from "./types";

/**
 * Peças do Financeiro (adendo of). O Painel não tem os componentes do app do cliente (cards, abas, tabela, calendário,
 * gráficos): estas são as mínimas, com a mesma forma de uso, para a tela portada ficar igual à de lá.
 */

// ── cartão ──
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("surface border border-border/60", className)} {...props} />;
}
export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("space-y-1 p-5 pb-3", className)} {...props} />;
}
export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("font-semibold text-foreground", className)} {...props} />;
}
export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-muted-foreground", className)} {...props} />;
}
export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5 pt-0", className)} {...props} />;
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse rounded-lg bg-muted/60", className)} aria-hidden="true" />
  );
}

/** Etiqueta pequena (origem do custo, item de fatura). */
export function Tag({
  children,
  tone = "outline",
  className,
}: {
  children: ReactNode;
  tone?: "solid" | "soft" | "outline";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs",
        tone === "solid" && "bg-primary/10 font-medium text-primary",
        tone === "soft" && "bg-muted text-foreground",
        tone === "outline" && "border border-border text-muted-foreground",
        className
      )}
    >
      {children}
    </span>
  );
}

// ── abas ──
const TabsCtx = createContext<{ value: string; set: (v: string) => void; id: string } | null>(null);

export function Tabs({
  defaultValue,
  children,
  className,
}: {
  defaultValue: string;
  children: ReactNode;
  className?: string;
}) {
  const [value, set] = useState(defaultValue);
  const id = useId();
  return (
    <TabsCtx.Provider value={{ value, set, id }}>
      <div className={className}>{children}</div>
    </TabsCtx.Provider>
  );
}

export function TabsList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      role="tablist"
      className={cn("inline-flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1", className)}
    >
      {children}
    </div>
  );
}

export function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  const ctx = useContext(TabsCtx)!;
  const active = ctx.value === value;
  return (
    <button
      type="button"
      role="tab"
      id={`${ctx.id}-t-${value}`}
      aria-selected={active}
      aria-controls={`${ctx.id}-p-${value}`}
      onClick={() => ctx.set(value)}
      className={cn(
        "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
        active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

export function TabsContent({ value, children }: { value: string; children: ReactNode }) {
  const ctx = useContext(TabsCtx)!;
  if (ctx.value !== value) return null;
  return (
    <div
      role="tabpanel"
      id={`${ctx.id}-p-${value}`}
      aria-labelledby={`${ctx.id}-t-${value}`}
      className="mt-4"
    >
      {children}
    </div>
  );
}

// ── tabela ──
export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full text-sm", className)}>{children}</table>
    </div>
  );
}
export function TableHeader({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <thead className={cn("text-left text-xs text-muted-foreground", className)}>{children}</thead>
  );
}
export function TableBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}
export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn("border-b border-border/50 transition-colors last:border-0", className)}
      {...props}
    />
  );
}
export function TableHead({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn("whitespace-nowrap px-3 py-2.5 font-medium", className)} {...props} />;
}
export function TableCell({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-3 py-2.5 align-top", className)} {...props} />;
}

export function Paginator({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        aria-label="Página anterior"
        disabled={page === 0}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft />
      </Button>
      <span className="px-2 text-xs text-muted-foreground">
        {page + 1} / {totalPages}
      </span>
      <Button
        variant="ghost"
        size="sm"
        aria-label="Próxima página"
        disabled={page >= totalPages - 1}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

/**
 * Barras horizontais de uma série só (magnitude): no lugar dos gráficos de barra e de pizza da tela antiga. O valor vai
 * escrito ao lado de cada barra; a cor é uma só, porque a identidade está no rótulo.
 */
export function BarList({
  items,
  format,
  label,
}: {
  items: { name: string; value: number }[];
  format: (v: number) => string;
  label: string;
}) {
  const max = Math.max(0, ...items.map((i) => i.value));
  const total = items.reduce((n, i) => n + i.value, 0);
  return (
    <ul className="space-y-3" aria-label={label}>
      {items.map((i) => (
        <li key={i.name} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-foreground">{i.name}</span>
            <span className="shrink-0 font-semibold tabular-nums text-foreground">
              {format(i.value)}
              {total > 0 && (
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  {Math.round((i.value / total) * 100)}%
                </span>
              )}
            </span>
          </div>
          <div className="h-2 w-full rounded-[3px] bg-muted/50" aria-hidden="true">
            <div
              className="h-full rounded-[3px] bg-[#3b82f6]"
              style={{ width: max > 0 ? `${(i.value / max) * 100}%` : 0 }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

// ── período ──
const PRESETS = [
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "90d", label: "Últimos 90 dias" },
];
const today = () => new Date().toLocaleDateString("en-CA"); // yyyy-MM-dd no fuso local

/** Período dos relatórios: atalhos ou um intervalo de datas (no lugar do calendário do app). */
export function PeriodPicker({
  value,
  onChange,
}: {
  value: CostsRange;
  onChange: (next: CostsRange) => void;
}) {
  const [start, setStart] = useState(value.startDate ?? "");
  const [end, setEnd] = useState(value.endDate ?? "");
  const custom = value.period === "custom";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm">
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Período</span>
        <select
          aria-label="Período"
          className="min-h-9 rounded-lg border border-input bg-background px-2 text-sm"
          value={custom ? "custom" : value.period}
          onChange={(e) =>
            e.target.value === "custom"
              ? onChange({
                  period: "custom",
                  startDate: start || undefined,
                  endDate: end || undefined,
                })
              : onChange({ period: e.target.value })
          }
        >
          {PRESETS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
          <option value="custom">Intervalo de datas</option>
        </select>
      </label>
      {custom && (
        <>
          <input
            type="date"
            aria-label="Início"
            max={end || today()}
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="min-h-9 rounded-lg border border-input bg-background px-2 text-sm"
          />
          <span className="text-xs text-muted-foreground">até</span>
          <input
            type="date"
            aria-label="Fim"
            min={start || undefined}
            max={today()}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className="min-h-9 rounded-lg border border-input bg-background px-2 text-sm"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!start || !end || start > end}
            onClick={() => onChange({ period: "custom", startDate: start, endDate: end })}
          >
            Aplicar
          </Button>
        </>
      )}
    </div>
  );
}
