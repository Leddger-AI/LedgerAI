// Fixed, test-only key so the suite does not depend on the developer's shell.
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || '00'.repeat(32);
