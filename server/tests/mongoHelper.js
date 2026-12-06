import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import mongoose from 'mongoose';

const DEFAULT_MONGOD_PATH = 'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe';

let mongodProc = null;
let tempDbDir = null;

function waitForPort(port, proc, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    let logs = '';
    let settled = false;

    const cleanup = () => {
      settled = true;
    };

    const onLog = (chunk) => {
      logs += chunk.toString();
    };
    proc.stdout.on('data', onLog);
    proc.stderr.on('data', onLog);

    proc.on('error', (err) => {
      if (!settled) {
        cleanup();
        reject(new Error(`Failed to spawn mongod: ${err.message}`));
      }
    });

    proc.on('exit', (code) => {
      if (!settled) {
        cleanup();
        reject(new Error(`mongod exited early with code ${code}: ${logs.slice(-500)}`));
      }
    });

    const probe = () => {
      if (settled) return;
      if (Date.now() - start > timeoutMs) {
        cleanup();
        reject(new Error(`Timed out waiting for mongod on port ${port}: ${logs.slice(-500)}`));
        return;
      }

      const socket = net.createConnection({ host: '127.0.0.1', port });
      socket.once('connect', () => {
        socket.destroy();
        if (!settled) {
          cleanup();
          resolve();
        }
      });
      socket.once('error', () => {
        socket.destroy();
        setTimeout(probe, 250);
      });
    };

    setTimeout(probe, 250);
  });
}

export async function setupTestMongo() {
  process.env.NODE_ENV = 'test';

  if (process.env.TEST_MONGODB_URI) {
    await mongoose.connect(process.env.TEST_MONGODB_URI);
    return;
  }

  const port = 27099;
  tempDbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fixnear-mongo-'));

  mongodProc = spawn(
    DEFAULT_MONGOD_PATH,
    ['--dbpath', tempDbDir, '--port', String(port), '--bind_ip', '127.0.0.1'],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  await waitForPort(port, mongodProc);
  await mongoose.connect(`mongodb://127.0.0.1:${port}/fixnear_test`);
}

export async function teardownTestMongo() {
  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  } finally {
    if (mongodProc) {
      mongodProc.kill();
      mongodProc = null;
    }
    if (tempDbDir && fs.existsSync(tempDbDir)) {
      try {
        fs.rmSync(tempDbDir, { recursive: true, force: true });
      } catch {
        // Ignore locked file cleanup delay on Windows
      }
      tempDbDir = null;
    }
  }
}
