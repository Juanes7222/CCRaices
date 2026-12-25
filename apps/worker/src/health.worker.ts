import { createPostgresProbe } from "@ccraices/database";
import { Injectable, Logger, type OnApplicationShutdown } from "@nestjs/common";
import { UnrecoverableError, Worker } from "bullmq";
import { Redis } from "ioredis";
import { HEALTH_JOB, HEALTH_QUEUE } from "./health-queue";

@Injectable()
export class HealthWorker implements OnApplicationShutdown {
  private readonly logger = new Logger(HealthWorker.name);
  private postgres?: ReturnType<typeof createPostgresProbe>;
  private redis?: Redis;
  private worker?: Worker;

  async start() {
    const { DATABASE_URL, REDIS_URL } = process.env;
    if (!DATABASE_URL || !REDIS_URL) {
      throw new Error("DATABASE_URL and REDIS_URL are required to start the worker.");
    }

    const postgres = createPostgresProbe(DATABASE_URL);
    this.postgres = postgres;
    this.redis = new Redis(REDIS_URL, {
      lazyConnect: true,
      connectTimeout: 2_000,
      maxRetriesPerRequest: null,
    });

    await Promise.all([postgres.ping(), this.redis.connect()]);

    this.worker = new Worker(HEALTH_QUEUE, async (job) => {
      if (job.name !== HEALTH_JOB) {
        throw new UnrecoverableError("Unsupported health job.");
      }

      await postgres.ping();
      return { postgres: "ok", redis: "ok" };
    }, { connection: this.redis });

    this.worker.on("error", (error) => this.logger.error(error.message));
    await this.worker.waitUntilReady();
    this.logger.log("Connected to PostgreSQL and Redis. Listening for health jobs.");
  }

  async onApplicationShutdown() {
    try {
      await this.worker?.close();
    } finally {
      this.redis?.disconnect();
      await this.postgres?.close();
    }
  }
}
