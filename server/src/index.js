import { createServer } from 'node:http';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { errorHandler, notFound } from './middleware/error.js';
import { initRealtime } from './realtime.js';
import authRouter from './routes/auth.js';
import usersRouter from './routes/users.js';
import projectsRouter from './routes/projects.js';
import notificationsRouter from './routes/notifications.js';

const app = express();

app.use(helmet());
app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/notifications', notificationsRouter);
app.use(notFound);
app.use(errorHandler);

const httpServer = createServer(app);
initRealtime(httpServer);

httpServer.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} is already in use. Stop the other process or change PORT in server/.env.`);
    process.exit(1);
  }
  throw error;
});

httpServer.listen(config.port, () => {
  console.log(`API and WebSockets listening on http://localhost:${config.port}`);
});
