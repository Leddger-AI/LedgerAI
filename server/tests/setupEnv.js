// Test-only defaults so the suite runs anywhere (CI, fresh clones) without a
// real .env. Values are dummies: nothing here can reach a real service, and
// any variable already set (e.g. from a local .env) is left untouched.
const defaults = {
  NODE_ENV: 'test',
  // 32-byte hex key for AES-256-GCM and unsubscribe-link signing
  ENCRYPTION_KEY: '0'.repeat(64),
  MONGODB_URI: 'mongodb://127.0.0.1:27017/ledgerai-test-unused',
  SUPABASE_URL: 'http://localhost:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  GOOGLE_CLIENT_ID: 'test-google-client-id',
  GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
  GOOGLE_REFRESH_TOKEN: 'test-google-refresh-token',
  GOOGLE_EMAIL: 'sender@example.test',
  FRONTEND_URL: 'http://localhost:5173',
};

for (const [key, value] of Object.entries(defaults)) {
  if (!process.env[key]) process.env[key] = value;
}
