import { randomBytes } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import pg from 'pg';

const { Pool } = pg;
const app = express();
const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const databaseUrl = process.env.DATABASE_URL;
const maxTextBytes = 256 * 1024;
const allowedOrigins = [
  'https://generator-4b8k.onrender.com',
  'https://radar-sim.onrender.com',
];

if (!databaseUrl) {
  throw new Error('Falta la variable de entorno DATABASE_URL.');
}

// Render services should use the database's internal URL in the same region.
const pool = new Pool({ connectionString: databaseUrl });


app.disable('x-powered-by');
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
  optionsSuccessStatus: 204,
}));
app.use(express.json({ limit: '1mb', strict: true }));

app.get('/healthz', (_req, res) => {
  res.status(200).json({ ok: true });
});

app.post('/api/exercises', async (req, res, next) => {
  try {
    const { text } = req.body ?? {};

    if (typeof text !== 'string') {
      return res.status(400).json({ error: 'El campo "text" debe ser una cadena.' });
    }
    if (text.trim().length === 0) {
      return res.status(400).json({ error: 'El campo "text" no puede estar vacío.' });
    }
    if (Buffer.byteLength(text, 'utf8') > maxTextBytes) {
      return res.status(413).json({ error: 'El texto no puede superar 256 KB.' });
    }

    const id = randomBytes(32).toString('hex');
    const result = await pool.query(
      `INSERT INTO exercises (id, text, slot)
       VALUES ($1, $2, 1)
       ON CONFLICT (slot) DO UPDATE
       SET id = EXCLUDED.id,
           text = EXCLUDED.text,
           created_at = CURRENT_TIMESTAMP,
           expires_at = CURRENT_TIMESTAMP + INTERVAL '1 hour'
       RETURNING expires_at AS "expiresAt"`,
      [id, text],
    );

    return res.status(201).json({ id, expiresAt: result.rows[0].expiresAt.toISOString() });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/exercises/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!/^[a-f0-9]{64}$/.test(id)) {
      return res.status(404).json({ error: 'Ejercicio no encontrado.' });
    }

    const result = await pool.query(
      `SELECT id, text, created_at AS "createdAt", expires_at AS "expiresAt",
              expires_at <= CURRENT_TIMESTAMP AS expired
       FROM exercises
       WHERE id = $1`,
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Ejercicio no encontrado.' });
    }

    const exercise = result.rows[0];
    if (exercise.expired) {
      return res.status(410).json({ error: 'El ejercicio ha caducado.' });
    }

    return res.status(200).json({
      id: exercise.id,
      text: exercise.text,
      createdAt: exercise.createdAt.toISOString(),
      expiresAt: exercise.expiresAt.toISOString(),
    });
  } catch (error) {
    return next(error);
  }
});

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

app.use((error, _req, res, _next) => {
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'El cuerpo de la solicitud supera el límite de 1 MB.' });
  }
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ error: 'El cuerpo debe contener JSON válido.' });
  }

  console.error('Error al procesar la solicitud:', {
    code: error?.code,
    detail: error?.detail,
    message: error?.message,
  });
  return res.status(500).json({ error: 'Error interno del servidor.' });
});

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`API escuchando en 0.0.0.0:${port}`);
});

async function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
