import { z } from "zod";
import { api } from "./client";

/**
 * Balões explicativos do app (adendo og do backend): textos gerais, iguais para todos os clientes, editados só pela
 * equipe AG3. A âncora é um dos pontos que o app marca na tela (`screens[].anchors`) ou vazia (balão no centro).
 */
const stepSchema = z.object({
  id: z.string(),
  key: z.string(),
  screen: z.string(),
  anchor: z.string().nullable(),
  position: z.number(),
  title: z.string(),
  body: z.string(),
  active: z.boolean(),
  updated_at: z.string(),
});

const screenSchema = z.object({
  key: z.string(),
  label: z.string(),
  anchors: z.array(z.object({ key: z.string(), label: z.string() })),
});

const listSchema = z.object({
  data: z.array(stepSchema),
  screens: z.array(screenSchema),
  can_write: z.boolean(),
});

const one = z.object({ data: stepSchema });

export type TourStep = z.infer<typeof stepSchema>;
export type TourScreenInfo = z.infer<typeof screenSchema>;
export type TourList = z.infer<typeof listSchema>;
export interface TourStepInput {
  anchor: string | null;
  position: number;
  title: string;
  body: string;
  active: boolean;
}

export const toursApi = {
  list: async (): Promise<TourList> => api.get("/partners/help-tours", listSchema),
  create: async (input: TourStepInput & { screen: string }): Promise<TourStep> =>
    (await api.post("/partners/help-tours", one, input)).data,
  update: async (id: string, input: Partial<TourStepInput>): Promise<TourStep> =>
    (await api.put(`/partners/help-tours/${id}`, one, input)).data,
  remove: async (id: string): Promise<void> => {
    await api.delete(`/partners/help-tours/${id}`, z.object({ deleted: z.boolean() }));
  },
};
