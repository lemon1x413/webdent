// Loads apps/api/.env in local development. In CI and Docker the variables come from the environment.
try {
  process.loadEnvFile();
} catch {
  // no .env file
}
