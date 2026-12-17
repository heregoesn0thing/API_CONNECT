# FPL Exercise API

API REST pequeña para compartir ejercicios FPL por ID entre el generador y el simulador. Cada ID es aleatorio, tiene 256 bits de entropía y vence una hora después de su creación. La base conserva un solo ejercicio activo: guardar uno nuevo reemplaza atómicamente al anterior.

## Requisitos

- Node.js 20 o posterior
- PostgreSQL
- `DATABASE_URL` con la cadena de conexión de PostgreSQL

## Desarrollo local

```sh
npm install
psql "$DATABASE_URL" -f db/schema.sql
npm start
```

El servidor usa `PORT` si está definido; localmente usa el puerto 3000. Escucha en `0.0.0.0`.

## Despliegue en Render

1. Crea una base de datos PostgreSQL en Render y copia su URL de conexión interna.
2. Crea un **Web Service** conectado a este proyecto y selecciona Node como entorno.
3. Usa `npm install` como **Build Command** y `npm start` como **Start Command**.
4. Añade `DATABASE_URL` como variable de entorno del servicio. Render proporciona `PORT` para el servidor.
5. Ejecuta el contenido de `db/schema.sql` contra esa base de datos antes de usar la API (por ejemplo, desde una consola `psql`). Si ya existía la tabla, el SQL la migra y conserva únicamente el ejercicio más reciente.

No se necesita ninguna otra clave o secreto de aplicación.

## Endpoints

- `GET /healthz` devuelve `{"ok":true}`.
- `POST /api/exercises` recibe `{"text":"..."}` y devuelve HTTP 201 con `{"id":"...","expiresAt":"..."}`. Rechaza texto vacío o de más de 256 KiB. El límite total del cuerpo JSON es 1 MiB. Cada nuevo POST reemplaza atómicamente el ejercicio anterior y emite un ID nuevo.
- `GET /api/exercises/:id` devuelve el ID, texto y fechas de creación y vencimiento del ejercicio activo. Responde 404 si el ID no existe o fue reemplazado y 410 si el ejercicio activo caducó.

Los únicos orígenes CORS habilitados son `https://generator-4b8k.onrender.com` y `https://radar-sim.onrender.com`; también se admiten preflight `OPTIONS`. El ejercicio activo vencido permanece en la tabla para que la API pueda responder 410; al guardar el siguiente se reemplaza.
