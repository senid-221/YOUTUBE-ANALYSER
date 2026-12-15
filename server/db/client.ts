import { neon } from '@neondatabase/serverless';

type DatabaseRow = Record<string, unknown>;

let cachedSql: ReturnType<typeof neon> | null = null;

function getSql() {
  const connectionString = process.env['DATABASE_URL']?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured. Add your Neon PostgreSQL connection string in Hostinger environment variables.');
  }

  if (!cachedSql) cachedSql = neon(connectionString);
  return cachedSql;
}

/**
 * Execute a parameterized SQL statement against Neon using its serverless HTTP
 * driver. Values must always be supplied through the params array; never
 * interpolate user input into SQL text.
 */
export async function dbQuery<T extends DatabaseRow = DatabaseRow>(
  statement: string,
  params: unknown[] = [],
): Promise<T[]> {
  const sql = getSql();
  return (await sql.query(statement, params)) as T[];
}

export async function dbQueryOne<T extends DatabaseRow = DatabaseRow>(
  statement: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await dbQuery<T>(statement, params);
  return rows[0] ?? null;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env['DATABASE_URL']?.trim());
}
