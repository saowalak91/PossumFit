import { Pool, QueryResult, QueryResultRow } from 'pg';
import { env } from '../config/env';

export interface DbClient {
  query<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>>;
}

let activePool: DbClient | null = null;

export function getDb(): DbClient {
  if (!activePool) {
    const needsSsl =
      env.DATABASE_URL.includes('neon.tech') ||
      env.DATABASE_URL.includes('supabase.co') ||
      env.DATABASE_URL.includes('sslmode=require') ||
      (env.NODE_ENV === 'production' && !env.DATABASE_URL.includes('localhost') && !env.DATABASE_URL.includes('postgres:5432'));

    // On Vercel many function instances run at once, each with its own pool, so keep
    // each pool small and close idle connections fast. Use Neon's pooled (-pooler) URL there.
    const serverless = Boolean(process.env.VERCEL);
    activePool = new Pool({
      connectionString: env.DATABASE_URL,
      ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      ...(serverless ? { max: 3, idleTimeoutMillis: 10_000 } : {}),
    });
  }
  return activePool;
}

export function setDbClient(client: DbClient): void {
  activePool = client;
}
