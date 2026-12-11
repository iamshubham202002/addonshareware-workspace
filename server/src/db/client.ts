import { Pool, PoolClient, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';
import { env } from '../config/env.js';

neonConfig.webSocketConstructor = ws;

const connectionString =
  process.env.NODE_ENV === 'test' ? process.env.TEST_DATABASE_URL : env.databaseUrl;
if (!connectionString) {
  throw new Error('TEST_DATABASE_URL must point to a dedicated test database before running tests.');
}

export const pool = new Pool({
  connectionString,
  max: 5,
  connectionTimeoutMillis: 30_000,
  idleTimeoutMillis: 30_000,
});

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  values: unknown[] = []
): Promise<T[]> {
  const result = await pool.query<T>(text, values);
  return result.rows;
}

export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
