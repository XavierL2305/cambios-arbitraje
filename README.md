# Cambios & Arbitraje (COP · Bs · USDT · USD)

Calculadora web (PWA) para evaluar y registrar operaciones de cambio en tiempo real:

- **COP → Bs → USDT**: compara tu costo efectivo contra TRM Colombia, Binance P2P `USDT/COP` o una tasa manual.
- **USDT → Bs → USD efectivo**: calcula la ganancia neta frente a BCV oficial, promedio BCV/Binance o una tasa personalizada.
- **Registro e historial**: carga operaciones ya realizadas, acumulador de volumen movido (`COP`, `Bs`, `USDT`, `USD`), edición en línea, reversión (`Revertir`) y deshacer borrado.
- **Tasas en vivo + editables**: TRM Colombia (`co.dolarapi.com` / respaldo `datos.gov.co`), BCV Venezuela (`ve.dolarapi.com`) y Binance P2P (`p2p.binance.com` / respaldo CriptoYa) cacheadas en Cloudflare Edge (`caches.default`, 60 s).
- **Seguridad y sincronización**: autenticación con Cloudflare Access (Email OTP + verificación criptográfica RS256 en el Worker) y sincronización entre dispositivos con Cloudflare D1.
- **Modo claro y oscuro**, diseño *mobile-first* y botones separados para copiar resumen para cliente o interno.

## Stack

- React 19 + TypeScript + Vite + Tailwind CSS v4
- Cloudflare Workers (`@cloudflare/vite-plugin`), D1 y Cloudflare Access
- Vitest para pruebas unitarias (cálculos financieros, historial y verificación JWT RS256)

## Configuración y despliegue

1. Instala dependencias:
   ```bash
   npm install
   ```

2. Crea tu base de datos D1 en Cloudflare:
   ```bash
   npx wrangler d1 create cambios-arbitraje-db
   ```

3. Configura Cloudflare Access (Zero Trust) para tu dominio `*.workers.dev` con One-Time PIN y una política `Allow` para tu correo.

4. Copia la plantilla de configuración y rellena tus valores:
   ```bash
   cp wrangler.example.jsonc wrangler.jsonc
   ```
   *(Tanto `wrangler.jsonc` como `worker-configuration.d.ts` están ignorados en `.gitignore` para no exponer IDs ni correos en repositorios públicos).*

5. Genera los tipos del Worker y aplica la migración D1:
   ```bash
   npx wrangler types
   npx wrangler d1 migrations apply cambios-arbitraje-db --remote
   ```

6. Ejecuta pruebas, compila y despliega:
   ```bash
   npm test
   npm run build
   npx wrangler deploy
   ```

## Notas

- En Windows PowerShell con `ExecutionPolicy` restringida, usa `npm.cmd` y `npx.cmd`.
- Los cálculos son referenciales; confirma siempre la tasa final en Binance P2P antes de transferir.
