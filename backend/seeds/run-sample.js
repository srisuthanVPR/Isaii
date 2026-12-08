const fs = require('node:fs/promises');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const host = '127.0.0.1';
const mongoPort = 27128;
const apiPort = 5055;
const webPort = 5174;
const root = path.resolve(__dirname, '../..');
const dbPath = path.join(root, '.demo-data');
const mongoUri = `mongodb://${host}:${mongoPort}/gramaforge_sample`;
const children = [];
let api;
let disconnectDB;
let stopping = false;

function start(command, args, options) {
  const child = spawn(command, args, { stdio: 'inherit', windowsHide: true, ...options });
  const exited = new Promise((resolve) => {
    child.once('error', (error) => resolve(error));
    child.once('exit', (code) => resolve(new Error(`${command} exited (${code})`)));
  });
  children.push({ child, exited });
  return exited;
}

function listening(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const finish = (connected) => { socket.destroy(); resolve(connected); };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(400, () => finish(false));
  });
}

async function stop() {
  if (stopping) return;
  stopping = true;
  try {
    if (api) await api.io.close();
    if (disconnectDB) await disconnectDB();
  } finally {
    for (const { child, exited } of [...children].reverse()) {
      if (child.pid && child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
    }
  }
}

async function main() {
  if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV === 'production') {
    throw new Error('The sample workspace can only run in a local development shell.');
  }
  const occupied = await Promise.all([mongoPort, apiPort, webPort].map(listening));
  if (occupied.some(Boolean)) throw new Error(`Free local ports ${mongoPort}, ${apiPort} and ${webPort} before starting the sample workspace.`);

  await fs.mkdir(dbPath, { recursive: true });
  const resolvedPath = await fs.realpath(dbPath);
  if (path.relative(root, resolvedPath) !== '.demo-data') {
    throw new Error('Sample database directory must be inside the project.');
  }
  Object.assign(process.env, {
    NODE_ENV: 'development',
    MONGO_URI: mongoUri,
    MONGODB_URI: mongoUri,
    JWT_SECRET: randomBytes(32).toString('hex'),
    AI_SERVICE_URL: 'http://127.0.0.1:8000',
    AI_SERVICE_API_KEY: process.env.DEMO_AI_SERVICE_API_KEY || '',
    CLIENT_URL: `http://${host}:${webPort}`,
    UPLOAD_DIR: path.join(dbPath, 'uploads'),
  });
  const mongoExit = start(process.env.MONGOD_PATH || 'mongod', [
    '--bind_ip', host, '--port', String(mongoPort), '--dbpath', dbPath, '--logpath', path.join(dbPath, 'mongo.log'),
  ]);
  const ready = await Promise.race([
    mongoExit,
    (async () => {
      for (let i = 0; i < 100; i += 1) {
        if (stopping) return new Error('Sample startup interrupted.');
        if (await listening(mongoPort)) return true;
        await delay(100);
      }
      return new Error('Sample MongoDB did not start.');
    })(),
  ]);
  if (ready !== true) throw ready;

  const db = require('../config/db');
  disconnectDB = db.disconnectDB;
  const connection = await db.connectDB(mongoUri);
  if (connection.name !== 'gramaforge_sample') throw new Error('Unexpected sample database name.');
  const collections = await connection.db.listCollections({}, { nameOnly: true }).toArray();
  const populated = await Promise.all(collections.map(({ name }) => connection.db.collection(name).findOne({}, { projection: { _id: 1 } })));
  if (populated.every((record) => !record)) await require('./seedData').seedAll({ clearExisting: false });

  api = require('../server');
  await new Promise((resolve, reject) => {
    api.server.once('error', reject);
    api.server.listen(apiPort, host, resolve);
  });
  const frontend = path.join(root, 'frontend');
  const vite = path.join(path.dirname(require.resolve('vite/package.json', { paths: [frontend] })), 'bin/vite.js');
  const frontendExit = start(process.execPath, [vite, '--host', host, '--port', String(webPort), '--strictPort'], {
    cwd: frontend,
    env: { ...process.env, VITE_API_URL: `http://${host}:${apiPort}/api`, VITE_SOCKET_URL: `http://${host}:${apiPort}`, VITE_SAMPLE_WORKSPACE: '1' },
  });
  console.log(`[Sample workspace] http://${host}:${webPort} uses the dedicated gramaforge_sample database.`);
  const exit = await Promise.race([mongoExit, frontendExit]);
  if (!stopping) throw exit;
}

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void stop(); });
main().catch((error) => {
  if (!stopping) {
    console.error('[Sample workspace]', error.message);
    process.exitCode = 1;
  }
}).finally(stop);
