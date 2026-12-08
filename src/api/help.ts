import { z } from "zod";
import { api } from "./client";

/** Artigos de ajuda (onda 9, ONB-04): os do parceiro, que só os clientes dele leem, e os gerais, que todos leem. */
const articleSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  category: z.string(),
  category_label: z.string(),
  status: z.enum(["draft", "published"]),
  position: z.number(),
  source: z.enum(["general", "partner"]),
  published_at: z.string().optional(),
  updated_at: z.string(),
  body: z.string().optional(),
  editable: z.boolean().optional(),
  /** Passo inicial que o artigo explica (adendo ol): o card do passo no app ganha "Ver artigo de ajuda". */
  onboarding_step: z.string().optional(),
});

const listSchema = z.object({
  data: z.array(articleSchema),
  categories: z.array(z.object({ key: z.string(), label: z.string() })),
  can_write: z.boolean().optional(),
  onboarding_steps: z.array(z.object({ key: z.string(), label: z.string() })).optional(),
});

const one = z.object({ data: articleSchema });
const imageSchema = z.object({ data: z.object({ url: z.string() }) });

export type Article = z.infer<typeof articleSchema>;
export type ArticleList = z.infer<typeof listSchema>;
export interface ArticleInput {
  title: string;
  summary: string;
  body: string;
  category: string;
  status: "draft" | "published";
  position: number;
  /** "" = nenhum passo. */
  onboarding_step: string;
}

export const helpApi = {
  list: async (q?: string): Promise<ArticleList> =>
    api.get("/partners/help-articles", listSchema, q ? { q } : undefined),
  get: async (id: string): Promise<Article> =>
    (await api.get(`/partners/help-articles/${id}`, one)).data,
  create: async (input: ArticleInput): Promise<Article> =>
    (await api.post("/partners/help-articles", one, input)).data,
  update: async (id: string, input: Partial<ArticleInput>): Promise<Article> =>
    (await api.put(`/partners/help-articles/${id}`, one, input)).data,
  /** Imagem do editor (adendo li): PNG, JPEG, WebP ou GIF até 5 MB → URL pública para o texto. */
  uploadImage: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append("file", file);
    return (await api.post("/partners/help-articles/images", imageSchema, form)).data.url;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/partners/help-articles/${id}`, z.object({ deleted: z.boolean() }));
  },
};
