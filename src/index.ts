import express from 'express';
import cors from 'cors';
import path from 'path';
import { CONFIG } from './config';
import { webhookRouter } from './routes/webhooks';
import { apiRouter } from './routes/api';

export const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

import { createRateLimiter } from './middlewares/rateLimiter';

// Anti-caching middleware to prevent browser from serving previous projects from cache
app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// Serve interactive web dashboard
app.use(express.static(path.join(__dirname, '../public'), {
  etag: false,
  maxAge: 0
}));

// Apply Rate Limiters
const apiLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 120 });
const webhookLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 240 });

// Mount routes with rate limiters
app.use('/webhooks', webhookLimiter, webhookRouter);
app.use('/api', apiLimiter, apiRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'UP',
    platform: 'FeedChennai - Food Rescue Engine',
    timestamp: new Date().toISOString(),
    city: 'Chennai, Tamil Nadu',
    fssai_safety_window_hours: CONFIG.FSSAI_MAX_LIFESPAN_HOURS,
    matching_radius_km: CONFIG.MATCHING_RADIUS_METERS / 1000
  });
});

if (process.env.NODE_ENV !== 'test') {
  const server = app.listen(CONFIG.PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 FeedChennai Platform Live on http://localhost:${CONFIG.PORT}`);
    console.log(`📡 WhatsApp Webhook URL: http://localhost:${CONFIG.PORT}/webhooks/whatsapp`);
    console.log(`🧪 Webhook Simulator: http://localhost:${CONFIG.PORT}/webhooks/simulator`);
    console.log(`🗺️ Interactive Visual Simulator: http://localhost:${CONFIG.PORT}`);
    console.log(`🛡️ FSSAI 2-3h Safety Engine Active (5km PostGIS Radius)`);
    console.log(`=======================================================`);
  });

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`⚠️ Port ${CONFIG.PORT} is already occupied by another application!`);
      console.error(`💡 Try changing PORT in .env (e.g. PORT=3005 or PORT=4000) or close the other process.`);
    } else {
      console.error('Server error:', err);
    }
  });
}
