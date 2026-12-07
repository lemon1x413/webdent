// Loads apps/api/.env in local development. In CI and Docker the variables come from the environment.
try {
  process.loadEnvFile();
} catch {
  // no .env file
}

/** Fails at startup instead of on the first request when a variable is missing. */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Environment variable ${name} is not set`);
  return value;
}
