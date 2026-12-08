import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { getDb } from './server/db/database.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { hrmsRouter } from './server/routes/hrmsRoutes.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const isDev =
  process.env.NODE_ENV === 'development' ||
  process.env.npm_lifecycle_event === 'dev';
const isProduction =
  !isDev &&
  (process.env.NODE_ENV === 'production' ||
    fs.existsSync(path.resolve(__dirname, 'dist', 'index.html')));
const PORT = isDev ? 3000 : Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '25mb' }));

// Baseline HTTP security headers (iframe-compatible: intentionally omits X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
  next();
});

// Lightweight sliding-window rate limiter for AI query abuse protection
const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkAiRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = aiRateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    aiRateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 60) return false;
  bucket.count += 1;
  return true;
}

// Initialize relational SQL database schema & canonical baseline once at startup
getDb();

// Health Check API
app.get('/api/health', (_req: Request, res: Response) => {
  const db = getDb();
  const branchCount = (db.prepare(`SELECT COUNT(*) as c FROM branches WHERE status = 'Active'`).get() as { c: number }).c;
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users WHERE is_active = 1').get() as { c: number }).c;
  res.json({
    status: 'healthy',
    system: 'ZKC INDIA ENTERPRISE HRMS',
    version: '3.0.0-ENTERPRISE-FULLSTACK',
    database: 'sqlite-relational',
    activeBranches: branchCount,
    activeUsers: userCount,
    timestamp: new Date().toISOString(),
  });
});

// Company Info API (reads directly from canonical SQL Branch Master)
app.get('/api/company', (_req: Request, res: Response) => {
  const db = getDb();
  const activeBranches = db
    .prepare(`SELECT id, code, name, city, state, status FROM branches WHERE status = 'Active' ORDER BY is_headquarters DESC, name ASC`)
    .all();

  res.json({
    companyName: 'ZKC INDIA PRIVATE LIMITED',
    cin: 'U72900OR2018PTC112345',
    pan: 'AABCZ1234F',
    gstin: '21AABCZ1234F1Z5',
    headquarters: 'Bhubaneswar, Odisha, India',
    branches: activeBranches,
  });
});

// Active Canonical Branches API (reads directly from canonical SQL Branch Master)
app.get('/api/branches', (_req: Request, res: Response) => {
  const db = getDb();
  const activeBranches = db
    .prepare(`SELECT id, code, name, city, state, status FROM branches WHERE status = 'Active' ORDER BY is_headquarters DESC, name ASC`)
    .all();
  res.json({
    count: activeBranches.length,
    branches: activeBranches,
  });
});

// Mount Enterprise Full-Stack Auth & HRMS v1 REST APIs
app.use('/api/v1/auth', authRouter);
app.use('/api/v1', hrmsRouter);

// HR Copilot Query Endpoint
app.post('/api/ai-query', async (req: Request, res: Response) => {
  try {
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    if (!checkAiRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Too many HR Copilot requests. Please wait a minute and try again.' });
    }
    const rawQuery = req.body?.query;
    if (typeof rawQuery !== 'string' || !rawQuery.trim()) {
      return res.status(400).json({ error: 'A non-empty string query is required.' });
    }
    const query = rawQuery.trim();
    if (query.length > 2000) {
      return res.status(400).json({ error: 'Query exceeds maximum allowed length of 2000 characters.' });
    }

    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
      try {
        const { GoogleGenAI } = await import('@google/genai');
        const ai = new GoogleGenAI();
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `You are the executive HR policy copilot for ZKC INDIA ENTERPRISE HRMS. Answer the following HR or policy query clearly and authoritatively according to Indian Labour laws and ZKC India policies:\n\nUser Question: ${query}`,
        });
        return res.json({ answer: response.text });
      } catch (err: unknown) {
        console.warn('Gemini API call failed, falling back to rule-based engine:', err);
      }
    }

    const qLower = query.toLowerCase();
    let answer = '';

    if (qLower.includes('leave') || qLower.includes('casual') || qLower.includes('sick')) {
      answer = 'Under ZKC India Leave Policy (2026 Revision):\n• Casual Leave (CL): 12 days/year.\n• Sick Leave (SL): 10 days/year (medical cert required for >2 days).\n• Earned / Privilege Leave (PL): 18 days/year, accrues 1.5 days/month, encashable up to 30 days.\n• Maternity Leave: 26 weeks paid.\n• Paternity Leave: 10 working days.\nAll leave requests validate available balance and overlapping dates before approval.';
    } else if (qLower.includes('provident') || qLower.includes('pf') || qLower.includes('uan')) {
      answer = 'Statutory PF Guidelines (ZKC India):\n• PF is optional per employee (default: PF Applicable = No, ₹0 Employee PF & ₹0 Employer PF).\n• When PF Applicable = Yes: Employee Contribution 12% and Employer Contribution 12% (8.33% EPS up to the configurable statutory wage ceiling — ₹15,000 legacy or ₹25,000 effective Sept 17, 2026, remainder EPF).\n• Employer PF is tracked separately and never deducted from Employee Net Salary.';
    } else if (qLower.includes('gratuity') || qLower.includes('settlement') || qLower.includes('f&f')) {
      answer = 'Gratuity & Full & Final (F&F) Guidelines:\n• Under the Code on Social Security, 2020 (Payment of Gratuity Act), regular employees qualify after 5 years continuous service (1 year pro-rata for fixed-term employees), with >6 months rounded up.\n• Formula: (15 × Last Drawn Basic+DA × Completed Years) / 26, capped at ₹20,00,000 statutory limit.\n• Full & Final clearance requires all company/IT assets returned and Finance clearance before settlement authorization.';
    } else if (qLower.includes('tool') || qLower.includes('gate pass') || qLower.includes('multimeter') || qLower.includes('lab')) {
      answer = 'Gate Pass & Electrical Tools Lab Protocol:\n• HR and Managers can create and submit Gate Passes; only Super Administrator can approve, reject, or verify return.\n• High-value equipment (Fluke multimeters, Hilti rotary drills, earth ground testers) require return inspection within 48 hours.\n• All testing gear adheres to ISO/IEC 17025 and NABL annual calibration cycles.';
    } else if (qLower.includes('posh') || qLower.includes('grievance') || qLower.includes('harassment')) {
      answer = 'POSH & Workplace Safety:\n• ZKC India maintains a Zero Tolerance policy under the POSH Act, 2013.\n• Complaints can be filed anonymously or directly to the Internal Committee (IC) via the Helpdesk module.\n• Mandatory inquiry resolution within 90 days with guaranteed non-retaliation protection.';
    } else {
      answer = `Thank you for consulting ZKC HR Copilot regarding "${query}". For specific compensation adjustments, branch transfers, or formal approvals, please submit a request through the respective module or reach out to hr-support@zkcindia.com.`;
    }

    return res.json({ answer });
  } catch (error: unknown) {
    console.error('Error processing /api/ai-query:', error);
    return res.status(500).json({ error: 'Unable to process HR policy query at this time.' });
  }
});

// Setup Vite or Static File Serving
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZKC INDIA HRMS Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
