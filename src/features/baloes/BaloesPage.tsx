import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CirclePlus, Loader2, MessageSquareText } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toursApi, type TourScreenInfo, type TourStep, type TourStepInput } from "@/api/tours";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState, ErrorText } from "@/ui/feedback";
import { Field, TextArea } from "@/ui/field";
import { PageHeader } from "@/ui/page";

const TITLE_MAX = 60;
const BODY_MAX = 400;
const CENTER = "";

type Mode = { kind: "list" } | { kind: "new"; screen: string } | { kind: "edit"; step: TourStep };

/**
 * Balões explicativos do app (adendo og): aparecem na 1ª vez que cada pessoa abre a tela, e pelo "?" do cabeçalho.
 * Textos gerais, iguais para todos os clientes (diretos e de parceiros): só a equipe AG3 edita aqui.
 */
export function BaloesPage() {
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const list = useQuery({ queryKey: ["help-tours"], queryFn: toursApi.list });

  if (mode.kind !== "list" && list.data) {
    const screenKey = mode.kind === "new" ? mode.screen : mode.step.screen;
    const screen = list.data.screens.find((s) => s.key === screenKey);
    if (screen) {
      return (
        <Editor
          screen={screen}
          step={mode.kind === "edit" ? mode.step : null}
          nextPosition={
            Math.max(
              -1,
              ...list.data.data.filter((s) => s.screen === screenKey).map((s) => s.position)
            ) + 1
          }
          onClose={() => setMode({ kind: "list" })}
        />
      );
    }
  }

  return (
    <>
      <PageHeader title="Balões explicativos">
        Aparecem na primeira vez que cada pessoa abre a tela no app, e de novo pelo botão “?” do
        cabeçalho. Os textos são os mesmos para todos os clientes, diretos e de parceiros: não cite
        a marca.
      </PageHeader>
      {list.isPending ? (
        <div className="surface flex justify-center p-10" role="status">
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
          <span className="sr-only">Carregando balões</span>
        </div>
      ) : list.isError ? (
        <ErrorText>{list.error.message}</ErrorText>
      ) : (
        <div className="space-y-6">
          {list.data.screens.map((screen) => {
            const steps = list.data.data
              .filter((s) => s.screen === screen.key)
              .sort((a, b) => a.position - b.position);
            const anchorLabel = (a: string | null) =>
              a ? (screen.anchors.find((x) => x.key === a)?.label ?? a) : "Centro da tela";
            return (
              <section key={screen.key} aria-labelledby={`tela-${screen.key}`}>
                <div className="mb-2 flex flex-wrap items-center gap-3">
                  <h2 id={`tela-${screen.key}`} className="flex-1 text-base font-semibold">
                    {screen.label}
                  </h2>
                  {list.data.can_write && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setMode({ kind: "new", screen: screen.key })}
                      aria-label={`Novo balão em ${screen.label}`}
                    >
                      <CirclePlus aria-hidden="true" />
                      Novo balão
                    </Button>
                  )}
                </div>
                {steps.length === 0 ? (
                  <div className="surface">
                    <EmptyState icon={MessageSquareText} title="Sem balões">
                      Esta tela não abre tour.
                    </EmptyState>
                  </div>
                ) : (
                  <ol className="surface divide-y divide-border">
                    {steps.map((s, i) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => setMode({ kind: "edit", step: s })}
                          disabled={!list.data.can_write}
                          className="flex min-h-14 w-full flex-wrap items-center gap-2 px-4 py-3 text-left hover:bg-muted/50 disabled:hover:bg-transparent"
                        >
                          <span className="w-6 text-sm tabular-nums text-muted-foreground">
                            {i + 1}.
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium break-words">{s.title}</span>
                            <span className="block text-xs text-muted-foreground">
                              {anchorLabel(s.anchor)}
                            </span>
                          </span>
                          {!s.active && <Badge tone="warning">Desligado</Badge>}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

function Editor({
  screen,
  step,
  nextPosition,
  onClose,
}: {
  screen: TourScreenInfo;
  step: TourStep | null;
  nextPosition: number;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<TourStepInput>(
    step
      ? {
          anchor: step.anchor,
          position: step.position,
          title: step.title,
          body: step.body,
          active: step.active,
        }
      : { anchor: null, position: Math.min(99, nextPosition), title: "", body: "", active: true }
  );
  const set = (patch: Partial<TourStepInput>) => setDraft((d) => ({ ...d, ...patch }));
  const done = () => {
    void client.invalidateQueries({ queryKey: ["help-tours"] });
    onClose();
  };
  const save = useMutation({
    mutationFn: (d: TourStepInput) =>
      step ? toursApi.update(step.id, d) : toursApi.create({ ...d, screen: screen.key }),
    onSuccess: done,
  });
  const remove = useMutation({ mutationFn: () => toursApi.remove(step!.id), onSuccess: done });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ ...draft, title: draft.title.trim(), body: draft.body.trim() });
  };

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Balões explicativos
      </button>
      <PageHeader title={step ? "Editar balão" : `Novo balão em ${screen.label}`}>
        Texto curto e direto, como se estivesse ao lado da pessoa. O balão aponta para o ponto
        escolhido; se a tela não mostrar esse ponto naquele momento (lista vazia, botão só do
        gestor), o balão é pulado.
      </PageHeader>
      <form onSubmit={submit} className="surface space-y-4 p-5">
        <Field
          label="Título"
          required
          maxLength={TITLE_MAX}
          value={draft.title}
          onChange={(e) => set({ title: e.target.value })}
        />
        <TextArea
          label="Texto"
          required
          rows={4}
          maxLength={BODY_MAX}
          value={draft.body}
          hint={`${draft.body.length}/${BODY_MAX}`}
          onChange={(e) => set({ body: e.target.value })}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="balao-ponto" className="block text-sm font-medium">
              Aponta para
            </label>
            <select
              id="balao-ponto"
              className="min-h-12 w-full rounded-xl border border-input bg-background px-3.5 text-base"
              value={draft.anchor ?? CENTER}
              onChange={(e) => set({ anchor: e.target.value || null })}
            >
              <option value={CENTER}>Centro da tela</option>
              {screen.anchors.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>
          <Field
            label="Ordem"
            type="number"
            min={0}
            max={99}
            value={String(draft.position)}
            onChange={(e) =>
              set({ position: Math.min(99, Math.max(0, Number(e.target.value) || 0)) })
            }
          />
          <label className="flex min-h-12 items-center gap-3 self-end rounded-xl border border-input px-3.5 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={draft.active}
              onChange={(e) => set({ active: e.target.checked })}
            />
            Ligado
          </label>
        </div>
        {save.isError && <ErrorText>{save.error.message}</ErrorText>}
        {remove.isError && <ErrorText>{remove.error.message}</ErrorText>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={save.isPending}>
            {step ? "Salvar" : "Criar balão"}
          </Button>
          {step && (
            <Button
              type="button"
              variant="destructive"
              loading={remove.isPending}
              onClick={() => {
                if (
                  window.confirm("Apagar este balão? Para só esconder, desligue em vez de apagar.")
                ) {
                  remove.mutate();
                }
              }}
            >
              Apagar
            </Button>
          )}
        </div>
      </form>
    </>
  );
}
