// Runtime configuration. All values are read from environment variables.
// In AWS, these variables are injected into the container from SSM Parameter Store.
const required = ["DATABASE_URL", "REDIS_URL", "SQS_URL"];

export function loadConfig(env = process.env) {
  const missing = required.filter((k) => !env[k]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
  return {
    databaseUrl: env.DATABASE_URL,
    redisUrl: env.REDIS_URL,
    sqsUrl: env.SQS_URL,
    awsRegion: env.AWS_REGION || "us-east-1",
    sqsEndpoint: env.SQS_ENDPOINT || undefined, // only for LocalStack
    port: Number(env.PORT || 3000),
    nodeEnv: env.NODE_ENV || "development",
    clinicName: env.CLINIC_NAME || "Klinik Antre",
    dbSsl: (env.DB_SSL || (env.NODE_ENV === "production" ? "true" : "false")) === "true",
  };
}
