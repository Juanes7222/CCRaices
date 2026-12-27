import { createConnection } from "node:net";
import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";

let active = 0;
const unavailable = () => new ServiceUnavailableException("No se pudo verificar el archivo. Inténtalo de nuevo.");

// ClamD INSTREAM: a NUL-terminated command, length-prefixed bytes and an empty final chunk.
export async function scanUpload(buffer: Uint8Array) {
  if (active >= 4) throw unavailable();
  active++;
  try {
    await new Promise<void>((resolve, reject) => {
      const socket = createConnection({ host: "127.0.0.1", port: 3310 });
      const timer = setTimeout(() => finish(unavailable()), 6500);
      let reply = "";
      function finish(error?: Error) {
        clearTimeout(timer);
        socket.destroy();
        if (error) reject(error);
        else resolve();
      }
      socket.once("connect", () => {
        const length = Buffer.alloc(4);
        length.writeUInt32BE(buffer.byteLength);
        socket.write("zINSTREAM\0");
        socket.write(length);
        socket.write(buffer);
        socket.write(Buffer.alloc(4));
      });
      socket.on("data", chunk => {
        reply += chunk.toString("utf8");
        if (reply.length > 1024) return finish(unavailable());
        if (!reply.includes("\0")) return;
        if (reply === "stream: OK\0") return finish();
        if (reply.endsWith(" FOUND\0")) return finish(new BadRequestException("El antivirus rechazó el archivo. Elige otro."));
        finish(unavailable());
      });
      socket.once("error", () => finish(unavailable()));
      socket.once("close", () => {
        if (!reply.includes("\0")) finish(unavailable());
      });
    });
  } finally {
    active--;
  }
}
