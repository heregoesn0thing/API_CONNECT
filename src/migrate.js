import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('Falta la variable de entorno DATABASE_URL.');
}

const schemaPath = new URL('../db/schema.sql', import.meta.url);
const migration = await readFile(fileURLToPath(schemaPath), 'utf8');
const client = new Client({ connectionString: databaseUrl });

try {
  await client.connect();
  await client.query(migration);
  console.log('Migración aplicada correctamente.');
} catch (error) {
  console.error('No se pudo aplicar la migración:', {
    code: error?.code,
    message: error?.message,
  });
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
