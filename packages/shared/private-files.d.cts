export const previewQuery: "?vista=previa";
export const privateFileHeaders: Readonly<Record<string, string>>;
export function privateDocumentType(name: string, content: Uint8Array): "application/pdf" | "image/png" | "image/jpeg" | undefined;
export function privateDocumentResponse(upstream: Response, request: Request, options?: { allowSameOriginFrame?: boolean }): Promise<Response | null>;
