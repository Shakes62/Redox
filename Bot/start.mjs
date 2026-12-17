import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const envPath = join(dirname(fileURLToPath(import.meta.url)), '.env');

// Locally, load the ignored .env file when present. Render injects environment
// variables from its dashboard, so a missing .env file is expected in production.
if (existsSync(envPath)) process.loadEnvFile(envPath);

await import('./server.mjs');
