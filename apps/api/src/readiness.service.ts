import { createPostgresProbe } from "@ccraices/database";
import { Injectable, ServiceUnavailableException, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";

@Injectable()
export class ReadinessService implements OnApplicationShutdown {
  private readonly postgres = process.env.DATABASE_URL
    ? createPostgresProbe(process.env.DATABASE_URL)
    : undefined;

  private readonly redis = process.env.REDIS_URL
    ? new Redis(process.env.REDIS_URL, {
        lazyConnect: true,
        connectTimeout: 2_000,
        commandTimeout: 2_000,
        maxRetriesPerRequest: 1,
      })
    : undefined;

  async check() {
    const [postgresReady, redisReady] = await Promise.all([
      this.postgres?.ping().then(() => true, () => false) ?? false,
      this.redis?.ping().then((reply) => reply === "PONG", () => false) ?? false,
    ]);

    const ready = postgresReady && redisReady;
    const result = {
      status: ready ? "ok" : "unavailable",
      postgres: postgresReady ? "ok" : "unavailable",
      redis: redisReady ? "ok" : "unavailable",
    };

    if (!ready) {
      throw new ServiceUnavailableException(result);
    }

    return result;
  }

  async onApplicationShutdown() {
    this.redis?.disconnect();
    await this.postgres?.close();
  }
}
