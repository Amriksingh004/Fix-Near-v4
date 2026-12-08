import http from 'http';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { startSLAScheduler } from './jobs/slaScheduler.js';
import { initSocketServer } from './sockets/socketServer.js';

async function startServer() {
  await connectDB();

  const app = createApp();
  const httpServer = http.createServer(app);

  initSocketServer(httpServer);
  startSLAScheduler();

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`FixNear server running on http://0.0.0.0:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FixNear server:', err);
  process.exit(1);
});
