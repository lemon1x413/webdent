import { defineConfig, env } from 'prisma/config';

// Prisma 7 no longer reads .env by itself; Node's built-in loader does, when the file exists (local dev).
try {
  process.loadEnvFile();
} catch {
  // no .env: variables come from the environment (CI, Docker)
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
