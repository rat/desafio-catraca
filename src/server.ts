import { buildApp } from './app.ts';
import { config } from './config.ts';
import { migrate, pool } from './db.ts';
import { startGateway } from './features/gateway/gateway.ts';
import { seed } from './seed.ts';

await migrate();
await seed();
const app = await buildApp();
await app.listen({ port: config.port, host: '0.0.0.0' });
const stopGateway = startGateway();
console.log(`Catraca ouvindo na porta ${config.port}`);

async function shutdown() {
  await app.close();
  await stopGateway();
  await pool.end();
  process.exit(0);
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
