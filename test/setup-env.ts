// Runs before the spec imports AppModule, whose ConfigModule validates the environment at import
// time. Without this the e2e tests only pass where a local .env provides a token (not in CI).
process.env.NODE_ENV = 'test';
process.env.OPEN_TRANSPORT_DATA_API_TOKEN = 'e'.repeat(120);
