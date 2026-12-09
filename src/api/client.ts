import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import type { ZodType } from "zod";
import { apiUrl } from "@/config/runtimeEnv";
import { getToken } from "@/lib/session";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly body?: unknown
  ) {
    super(detail);
    this.name = "ApiError";
  }

  /** Sem resposta do servidor: rede fora, tempo esgotado. */
  get isNetwork(): boolean {
    return this.status === 0;
  }
}

/**
 * Texto para o usuário. O backend devolve `detail` como texto, lista ou objeto. Erro de fornecedor (adendos oo e ot do
 * backend): `detail` já traz "(ref. XXXXXXXX)" e, para quem entrou pelo Painel, `support_detail` com o motivo cru do
 * fornecedor — aqui ele vai junto, para a equipe e o parceiro não precisarem pedir o log.
 */
export function formatDetail(data: unknown, status: number): string {
  // Página de erro de proxy (nginx, Cloudflare) não é texto para mostrar a ninguém.
  if (typeof data === "string" && data.trim() && !data.trimStart().startsWith("<")) return data;
  const detail = (data as { detail?: unknown } | null | undefined)?.detail;
  const support = (data as { support_detail?: unknown } | null | undefined)?.support_detail;
  if (typeof detail === "string" && detail.trim()) {
    return typeof support === "string" && support.trim() ? `${detail} — Suporte: ${support.trim()}` : detail;
  }
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => (typeof item === "string" ? item : (item as { msg?: string } | null)?.msg))
      .filter(Boolean);
    if (parts.length) return parts.join("; ");
  }
  const message = (detail as { message?: unknown } | null | undefined)?.message;
  if (typeof message === "string") return message;
  return `Erro ${status}`;
}

const http = axios.create({ timeout: 30_000 });

export const MISSING_CONFIG =
  "O painel não carregou o endereço do servidor. Recarregue a página e, se continuar, limpe os dados do site.";

http.interceptors.request.use((config) => {
  config.baseURL = apiUrl();
  const token = getToken();
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let onUnauthorized: (() => void) | null = null;

/** Registrado pelo AuthProvider: token recusado encerra a sessão local. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const response = (error as AxiosError).response;
  if (!response) return new ApiError(0, "Sem conexão com o servidor. Tente de novo.");
  return new ApiError(response.status, formatDetail(response.data, response.status), response.data);
}

async function call<T>(config: AxiosRequestConfig, schema: ZodType<T>): Promise<T> {
  // Sem o endereço, o pedido iria para o próprio site do app, e o erro não diria nada a quem está usando.
  if (!apiUrl()) throw new ApiError(0, MISSING_CONFIG);
  let data: unknown;
  try {
    data = (await http.request(config)).data;
  } catch (error) {
    const apiError = toApiError(error);
    // Login errado também responde 401, e aí não há sessão para encerrar.
    if (apiError.status === 401 && getToken()) onUnauthorized?.();
    throw apiError;
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.error(
      `[api] resposta inesperada em ${config.method} ${config.url}`,
      parsed.error.issues
    );
    throw new ApiError(502, "O servidor respondeu em um formato inesperado.", data);
  }
  return parsed.data;
}

export const api = {
  get: <T>(url: string, schema: ZodType<T>, params?: Record<string, unknown>) =>
    call({ method: "GET", url, params }, schema),
  post: <T>(url: string, schema: ZodType<T>, body?: unknown, headers?: Record<string, string>) =>
    call({ method: "POST", url, data: body, headers }, schema),
  put: <T>(url: string, schema: ZodType<T>, body?: unknown) =>
    call({ method: "PUT", url, data: body }, schema),
  patch: <T>(url: string, schema: ZodType<T>, body?: unknown) =>
    call({ method: "PATCH", url, data: body }, schema),
  delete: <T>(url: string, schema: ZodType<T>) => call({ method: "DELETE", url }, schema),
  /** Formulário com arquivos (anexos dos chamados): o navegador põe o `Content-Type` com o separador; prazo maior. */
  upload: <T>(url: string, schema: ZodType<T>, form: FormData) =>
    call({ method: "POST", url, data: form, timeout: 300_000 }, schema),
  /** Arquivo gerado pelo servidor (CSV da auditoria): devolve o conteúdo, sem envelope. */
  download: async (url: string, params?: Record<string, unknown>): Promise<Blob> => {
    if (!apiUrl()) throw new ApiError(0, MISSING_CONFIG);
    try {
      return (
        await http.request<Blob>({
          method: "GET",
          url,
          params,
          responseType: "blob",
          timeout: 120_000,
        })
      ).data;
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.status === 401 && getToken()) onUnauthorized?.();
      throw apiError;
    }
  },
};
