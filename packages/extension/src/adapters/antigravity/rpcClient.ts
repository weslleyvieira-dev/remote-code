import { z } from "zod";

export const antigravityExportsSchema = z.object({
  csrfToken: z.string().min(1),
  port: z.number().int().positive(),
});

export type AntigravityExports = z.infer<typeof antigravityExportsSchema>;

export type FetchLike = (
  input: string,
  init: {
    method: "POST";
    headers: Record<string, string>;
    body: string;
  }
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

const SERVICE_BASE = "exa.language_server_pb.LanguageServerService";

/**
 * Connect-RPC HTTP JSON client using only the official public `exports`
 * (`port` and `csrfToken`) exposed by `google.google-antigravity`.
 */
export class AntigravityRpcClient {
  constructor(
    private readonly getExports: () => AntigravityExports | null,
    private readonly fetchFn: FetchLike = (url, init) => fetch(url, init)
  ) {}

  async call<T>(
    method: string,
    payload: Record<string, unknown>,
    schema: z.ZodType<T>
  ): Promise<T> {
    const exports = this.getExports();
    if (!exports) {
      throw new Error("Antigravity RPC exports (port/csrfToken) unavailable.");
    }

    const url = `http://127.0.0.1:${String(exports.port)}/${SERVICE_BASE}/${method}`;
    const response = await this.fetchFn(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-codeium-csrf-token": exports.csrfToken,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Antigravity RPC ${method} failed with HTTP ${String(response.status)}.`);
    }

    const raw: unknown = await response.json();
    return schema.parse(raw);
  }
}
