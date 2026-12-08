const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');
const { Server } = require('socket.io');

const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const swaggerSpec = require('./config/swagger');
const { sanitizeInput } = require('./middleware/sanitize');
const { ApiError, notFound, errorHandler } = require('./middleware/errorHandler');
const { authenticateSession } = require('./middleware/auth');
const { initSocket } = require('./services/socketService');
const { checkAiHealth } = require('./services/aiClient');
const { startScheduledJobs, stopScheduledJobs } = require('./jobs/scheduler');
const apiRoutes = require('./routes');

const app = express();
const server = http.createServer(app);

const allowedOrigins = env.corsOrigin
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// Socket.IO with localhost CORS
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    credentials: true,
  },
});

io.use(async (socket, next) => {
  try {
    const user = await authenticateSession(socket.handshake.auth?.token);
    if (!user?.isActive) return next(new Error('Unauthorized'));
    socket.data.user = user;
    return next();
  } catch {
    return next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  const { _id, clusterId, role } = socket.data.user;
  socket.join('user:' + _id);
  if (clusterId) socket.join('cluster:' + clusterId);
  socket.join('role:' + role);
});

initSocket(io);

// Security middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.nodeEnv === 'production' ? 300 : 2000,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

if (env.isVercel) {
  app.use('/api', async (_req, _res, next) => {
    try {
      if (!process.env.MONGO_URI && !process.env.MONGODB_URI) {
        throw new Error('MongoDB connection string is not configured');
      }
      if (!env.jwtSecret) throw new Error('A strong production JWT_SECRET is required');
      await connectDB();
      next();
    } catch {
      next(new ApiError(503, 'Backend database or runtime configuration is unavailable'));
    }
  });
}

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitizeInput);

if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

// Serve uploaded inspection images
app.use('/uploads', express.static(env.uploadDir));

// Swagger API Documentation
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Mount all REST APIs
app.use('/api', apiRoutes);

// Error handlers
app.use(notFound);
app.use(errorHandler);

let isShuttingDown = false;

const gracefulShutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[GramaForge Backend] Received ${signal}. Closing services gracefully...`);
  stopScheduledJobs();
  io.close();
  server.close(async () => {
    await disconnectDB();
    console.log('[GramaForge Backend] Shutdown complete.');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
};

const startServer = async () => {
  if (!env.jwtSecret) throw new Error('Set a strong JWT_SECRET before starting the backend.');
  await connectDB();

  const aiStatus = await checkAiHealth();
  if (aiStatus.authenticated) {
    console.log(`[AI Microservice] Connected at ${env.aiServiceUrl}`);
  } else {
    console.warn(
      `[AI Microservice] Unavailable at ${env.aiServiceUrl} (${aiStatus.authError || aiStatus.error || 'authentication unverified'}). Core ERP remains operational with safe fallback responses.`
    );
  }

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(env.port, '0.0.0.0', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  startScheduledJobs();
  console.log(`[GramaForge Backend] Running on http://localhost:${env.port}`);
  console.log(`[Swagger Docs] http://localhost:${env.port}/api/docs`);

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
};

const isGramaForgeRunning = async () => {
  try {
    const response = await fetch('http://127.0.0.1:' + env.port + '/api/health', {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const health = await response.json();
    return health.service === 'gramaforge-backend' && health.status === 'healthy';
  } catch {
    return false;
  }
};

if (require.main === module) {
  startServer().catch(async (err) => {
    if (err.code === 'EADDRINUSE') {
      if (await isGramaForgeRunning()) {
        console.log('[GramaForge Backend] Already running on http://localhost:' + env.port);
      } else {
        console.error('[Startup Failed] Port ' + env.port + ' is in use. Stop the other listener or configure a different PORT.');
        process.exitCode = 1;
      }
    } else {
      console.error('[Startup Failed]', err.message);
      process.exitCode = 1;
    }

    process.exit(process.exitCode || 0);
  });
}

module.exports = Object.assign(app, { app, server, io, startServer });
