const formats = new Map([
  [".pdf", { type: "application/pdf", signature: [0x25, 0x50, 0x44, 0x46, 0x2d] }],
  [".png", { type: "image/png", signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }],
  [".jpg", { type: "image/jpeg", signature: [0xff, 0xd8, 0xff] }],
  [".jpeg", { type: "image/jpeg", signature: [0xff, 0xd8, 0xff] }],
]);
const previewQuery = "?vista=previa";
const privateFileHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
};

function privateDocumentType(name, content) {
  const format = formats.get(name.slice(name.lastIndexOf(".")).toLowerCase());
  return format?.signature.every((byte, index) => content[index] === byte) ? format.type : undefined;
}

async function privateDocumentResponse(upstream, request, { allowSameOriginFrame = false } = {}) {
  const attachmentPrefix = "attachment; filename*=UTF-8''";
  const disposition = upstream.headers.get("Content-Disposition");
  if (!upstream.ok || !upstream.body || !disposition?.startsWith(attachmentPrefix)) return null;
  if (new URL(request.url).searchParams.get("vista") !== "previa") {
    return new Response(upstream.body, {
      headers: { ...privateFileHeaders, "Content-Type": "application/octet-stream", "Content-Disposition": disposition },
    });
  }

  const filename = disposition.slice(attachmentPrefix.length);
  const content = await upstream.arrayBuffer();
  const type = privateDocumentType(decodeURIComponent(filename), new Uint8Array(content));
  if (!type) {
    return new Response("Este archivo no tiene vista previa. Puedes descargarlo desde el expediente.", {
      status: 415, headers: privateFileHeaders,
    });
  }
  return new Response(content, {
    headers: {
      ...privateFileHeaders,
      "Content-Type": type,
      "Content-Disposition": "inline; filename*=UTF-8''" + filename,
      "X-Frame-Options": allowSameOriginFrame ? "SAMEORIGIN" : "DENY",
      "Content-Security-Policy": `default-src 'none'; frame-ancestors ${allowSameOriginFrame ? "'self'" : "'none'"}; base-uri 'none'; form-action 'none'`,
    },
  });
}

module.exports = { previewQuery, privateFileHeaders, privateDocumentType, privateDocumentResponse };
