# FPL Exercise API

API REST para transferir ejercicios FPL entre Generator y Radar Sim. La API usa IDs aleatorios de 256 bits; cada ejercicio vence una hora después de guardarse. La tabla conserva un único `slot = 1` activo, que se reemplaza atómicamente al crear otro ejercicio.

## Requisitos y configuración

- Node.js 20 o posterior.
- PostgreSQL.
- `DATABASE_URL` configurada como variable de entorno. No la guardes en el repositorio.

En Render, configura `DATABASE_URL` con la **Internal Database URL** de Postgres. El Web Service y Postgres deben estar en la misma región. En desarrollo local, usa la **External Database URL** para ejecutar la migración desde tu computadora.

## Despliegue del Web Service en Render

1. Sube este proyecto a un repositorio Git y conéctalo en Render con **New → Web Service**. Para publicar cambios posteriores, haz commit y push a la rama conectada.
2. Configura **Runtime: Node**. Si el repositorio contiene directamente esta API, deja **Root Directory** vacío; si está dentro de un monorepo, indica la ruta de esta carpeta.
3. Configura **Build Command** `npm install` y **Start Command** `npm start`.
4. En **Environment**, añade `DATABASE_URL` con la Internal Database URL de la base Postgres de Render. Mantén el servicio y la base en la misma región.
5. Configura el health check path como `/healthz` si Render muestra ese campo.
6. Despliega el servicio. La aplicación escucha en `0.0.0.0` y usa el puerto `PORT` de Render.

## Aplicar o actualizar el esquema

La migración está en `db/schema.sql` y se puede ejecutar repetidamente. No elimina tablas ni filas de ejercicios:

- Si el esquema no tiene `slot`, lo añade nullable. Si no hay ningún `slot = 1`, asigna ese slot al registro más reciente.
- Si hay varias filas con `slot = 1`, conserva activo el registro más reciente y pone `slot = NULL` en las otras. Sus filas y textos se conservan y continúan accesibles por sus IDs mientras no hayan vencido.
- Crea un índice UNIQUE para que pueda existir un solo `slot = 1`. Los otros registros pueden mantener `slot = NULL`.

**Filas afectadas:** solo cambia el valor de `slot`. Si había duplicados activos, se actualizan todas las filas `slot = 1` salvo la más reciente; no se borran registros. En una tabla antigua sin `slot`, se asigna `slot = 1` al registro más reciente y los demás quedan con `NULL`.

### Desde una Shell de Render

Si tu plan permite abrir **Shell** en el Web Service, ejecuta desde la carpeta desplegada:

```sh
npm run migrate
```

El comando usa `DATABASE_URL` configurada para el servicio.

### Desde tu computadora

Instala las dependencias del proyecto y define temporalmente `DATABASE_URL` con la **External Database URL** copiada de Render → base de datos → **Connect**. El comando habilita TLS automáticamente para el host externo de Render. En PowerShell:

```powershell
npm install
$env:DATABASE_URL = Read-Host "Pega la External Database URL de Render Postgres"
npm run migrate
Remove-Item Env:DATABASE_URL
```

La URL externa es para conectarse desde fuera de Render; no la guardes en archivos ni la publiques. Para el servicio desplegado, conserva la URL interna en su variable de entorno.

## Desarrollo local

```sh
npm install
npm run migrate
npm start
```

El servidor usa `PORT` si está definido y, de lo contrario, el puerto `3000`.

## Endpoints

- `GET /healthz` devuelve `{"ok":true}`.
- `POST /api/exercises` recibe `{"text":"..."}`, valida que el texto no esté vacío ni supere 256 KiB, reemplaza el ejercicio activo y responde HTTP 201 con `{"id":"...","expiresAt":"..."}`.
- `GET /api/exercises/:id` devuelve el ejercicio solicitado por ID, o HTTP 404 si no existe/fue reemplazado y HTTP 410 si caducó.

No existe una ruta pública de ejercicio vigente, último o aleatorio. Generator y Radar Sim son los únicos orígenes CORS permitidos: `https://generator-4b8k.onrender.com` y `https://radar-sim.onrender.com`; se admiten preflight `OPTIONS`.

Si el POST falla, revisa los logs del Web Service. La API registra el código SQLSTATE de PostgreSQL, el mensaje y el detalle, sin imprimir la URL de conexión.

Errores PostgreSQL típicos si el esquema desplegado no coincide con el código:

- `42703` (`column "slot" ... does not exist`): falta aplicar la migración que añade `slot`.
- `42P10` (`there is no unique or exclusion constraint matching the ON CONFLICT specification`): existe `slot`, pero falta el índice UNIQUE compatible.
