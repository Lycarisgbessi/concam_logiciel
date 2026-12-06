import { createExpressApp } from '../src/server/app.ts';

/**
 * Point d'entrée serverless Vercel : exporte l'application Express
 * sans écouter de port (Vercel encapsule le handler HTTP).
 * Le bundle de production est généré par le buildCommand de vercel.json :
 *   esbuild api/_entry.ts -> api/index.js
 */
const app = createExpressApp();

export default app;
