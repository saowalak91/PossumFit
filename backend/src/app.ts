import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { env } from './config/env';
import { generalApiLimiter } from './middleware/rateLimit';
import authRoutes from './routes/auth.routes';
import profileRoutes from './routes/profile.routes';
import foodsRoutes from './routes/foods.routes';
import diaryRoutes from './routes/diary.routes';
import weightRoutes from './routes/weight.routes';
import reportsRoutes from './routes/reports.routes';
import settingsRoutes from './routes/settings.routes';
import aiRoutes from './routes/ai.routes';
import cycleRoutes from './routes/cycle.routes';
import exerciseRoutes from './routes/exercise.routes';

export function createApp() {
  const app = express();
  // Render and Vercel sit behind one proxy hop; trust it so rate limits key on the
  // client's IP from X-Forwarded-For instead of the proxy's.
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  // Auth uses a Bearer token header (no cookies), so credentialed CORS is not needed.
  // CORS_ORIGIN='*' allows any origin; otherwise it is a comma-separated allowlist.
  const corsOrigins = env.CORS_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: corsOrigins.includes('*') ? '*' : corsOrigins,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', generalApiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'possumfit-backend' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/foods', foodsRoutes);
  app.use('/api/diary', diaryRoutes);
  app.use('/api/weight', weightRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/cycle', cycleRoutes);
  app.use('/api/exercise', exerciseRoutes);

  // Serve built React frontend in single-service production deployment
  const frontendDist = [
    path.resolve(process.cwd(), '../frontend/dist'),
    path.resolve(__dirname, '../../frontend/dist'),
  ].find((p) => fs.existsSync(path.join(p, 'index.html')));

  if (frontendDist) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use(
    (
      err: Error & { status?: number; statusCode?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      // Upload errors (size limit, too many files, etc.)
      if (err instanceof multer.MulterError) {
        const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'ไฟล์รูปภาพมีขนาดใหญ่เกิน 10MB'
            : `อัปโหลดไฟล์ไม่สำเร็จ (${err.code})`;
        res.status(status).json({ error: message });
        return;
      }

      // Client errors raised by middleware (body-parser, upload file filter, ...) are safe to echo
      const status = err.status ?? err.statusCode;
      if (status && status >= 400 && status < 500) {
        res.status(status).json({ error: err.message || 'คำขอไม่ถูกต้อง' });
        return;
      }

      // Anything else is an internal error: log it, but never leak details to the client
      console.error('Unhandled error:', err);
      res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
    }
  );

  return app;
}
