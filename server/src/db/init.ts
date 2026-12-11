import { ensureSchema } from './schema.js';
import { pool } from './client.js';

ensureSchema()
  .then(() => console.log('Neon database schema is ready.'))
  .catch((error: unknown) => {
    console.error('Failed to initialize Neon database schema:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
