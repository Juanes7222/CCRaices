import { deepStrictEqual } from "node:assert/strict";
import { Queue, QueueEvents } from "bullmq";
import { Redis } from "ioredis";
import { HEALTH_JOB, HEALTH_QUEUE } from "./health-queue";

async function smoke() {
  const { REDIS_URL } = process.env;
  if (!REDIS_URL) {
    throw new Error("REDIS_URL is required to enqueue the health job.");
  }

  const connection = new Redis(REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 2_000,
    maxRetriesPerRequest: null,
    retryStrategy: () => null,
  });

  try {
    await connection.connect();

    const queue = new Queue(HEALTH_QUEUE, { connection });
    const events = new QueueEvents(HEALTH_QUEUE, { connection });

    try {
      await events.waitUntilReady();
      const retention = { age: 60, count: 100 };
      const job = await queue.add(HEALTH_JOB, {}, {
        removeOnComplete: retention,
        removeOnFail: retention,
      });

      const result: unknown = await job.waitUntilFinished(events, 10_000);
      deepStrictEqual(result, { postgres: "ok", redis: "ok" });
      console.log(JSON.stringify(result));
    } finally {
      await Promise.allSettled([events.close(), queue.close()]);
    }
  } finally {
    connection.disconnect();
  }
}

void smoke().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Worker health check failed.");
  process.exitCode = 1;
});
