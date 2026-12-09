import { useQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { workspaceConfigApi, type Channel, type ChannelRefusal } from "@/api/workspaceConfig";
import { ForcedRemovalPanel } from "@/features/configuracao/ForcedRemovalPanel";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState, ErrorText } from "@/ui/feedback";
import { PageHeader } from "@/ui/page";

/** O que a janela de exclusão forçada precisa do canal (a mesma da aba Canais do cliente). */
const asChannel = (r: ChannelRefusal): Channel => ({
  id: r.canal.id,
  display_name: r.canal.display_name,
  provider: r.canal.provider,
  status: r.canal.status,
  number: r.canal.numero,
  official: false,
});

/**
 * Canais que o fornecedor recusou excluir, de todos os clientes (adendo pd do backend). O cliente de parceiro não
 * aparece na Carteira da equipe AG3; a conta do fornecedor é da AG3, então a exclusão forçada é feita daqui.
 */
export function ExclusoesRecusadasPage() {
  const [aberto, setAberto] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["channel-refusals"],
    queryFn: () => workspaceConfigApi.channelRefusals(),
  });
  return (
    <>
      <PageHeader title="Exclusões recusadas">
        Canais que o fornecedor recusou excluir, de todos os clientes, diretos e de parceiros. O
        financeiro remove a instância na conta do fornecedor; depois, abra o canal aqui e clique em
        Forçar exclusão.
      </PageHeader>
      {query.isPending && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {query.isError && <ErrorText>{query.error.message}</ErrorText>}
      {query.data && !query.data.length && (
        <div className="surface">
          <EmptyState icon={CircleCheck} title="Nenhuma exclusão recusada">
            Quando o fornecedor recusar excluir um canal, ele aparece aqui.
          </EmptyState>
        </div>
      )}
      <div className="space-y-4">
        {query.data?.map((r) => (
          <section key={r.canal.id} className="surface space-y-4 p-5" aria-label={r.canal.nome}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold">{r.canal.nome}</h2>
                <p className="text-sm text-muted-foreground">
                  {r.empresa.nome}
                  {r.empresa.parceiro
                    ? ` · cliente do parceiro ${r.empresa.parceiro}`
                    : " · cliente direto"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.recusas === 1 ? "1 recusa" : `${r.recusas} recusas`} · última em{" "}
                  {formatDateTime(r.ultima_em)}
                  {r.ref ? ` · ref. ${r.ref}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {r.suporte && <Badge tone="warning">Cliente encaminhado ao suporte</Badge>}
                <Badge tone="danger">O fornecedor recusou a exclusão</Badge>
              </div>
            </div>
            {aberto === r.canal.id ? (
              <ForcedRemovalPanel
                companyId={r.empresa.id}
                channel={asChannel(r)}
                onClose={() => setAberto(null)}
              />
            ) : (
              <Button variant="destructive" onClick={() => setAberto(r.canal.id)}>
                Excluir canal (equipe AG3)
              </Button>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
