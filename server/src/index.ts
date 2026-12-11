import { createApp } from './app.js';
import { env } from './config/env.js';
import { ensureSchema } from './db/schema.js';

const app = createApp();

ensureSchema()
  .then(() => {
    app.listen(env.port, () => {
      console.log(`EventCraft API running on http://localhost:${env.port}`);
    });
  })
  .catch((error: unknown) => {
    console.error('Failed to initialize database schema:', error);
    process.exitCode = 1;
  });
