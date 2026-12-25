import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { HealthWorker } from "./health.worker";

@Module({ providers: [HealthWorker] })
class WorkerModule {}

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();

  try {
    await app.get(HealthWorker).start();
  } catch (error) {
    await app.close();
    throw error;
  }
}

void bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Worker startup failed.");
  process.exitCode = 1;
});
