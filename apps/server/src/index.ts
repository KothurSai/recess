import { buildApp } from './app.js';
import { loadConfig } from './config.js';

const cfg = loadConfig();
const built = await buildApp(cfg);
await built.app.listen({ port: cfg.PORT, host: cfg.HOST });

let closing = false;
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    if (closing) return;
    closing = true;
    built.app.log.info(`${sig} received – saving live rooms and shutting down`);
    await built.close().catch((e) => console.error(e));
    process.exit(0);
  });
}
