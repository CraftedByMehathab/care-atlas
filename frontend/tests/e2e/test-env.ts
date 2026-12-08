// The e2e server uses its own database, never calls Google and never calls Atlas.
export const testEnv = {
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ??
    "postgresql://careatlas:careatlas@localhost:5433/careatlas_test",
  AUTH_SECRET: "e2e-only-secret-not-used-anywhere-else-000000",
  AUTH_GOOGLE_ID: "e2e-google-id",
  AUTH_GOOGLE_SECRET: "e2e-google-secret",
  AUTH_URL: "http://localhost:3100",
  AUTH_TRUST_HOST: "true",
  // The planning workspace runs on recorded fixtures, never Agent Runtime.
  CAREATLAS_BACKEND: "fixture",
  CAREATLAS_FIXTURE_DIR: ".careatlas/e2e-artifacts",
  CAREATLAS_FIXTURE_TURN_DELAY_MS: "40",
};
