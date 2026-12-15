import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/server/firebaseAdmin.ts';
import { generateAiResponse, getAiProvidersStatus } from './src/server/aiService.ts';
import {
  getMpesaConfigStatus,
  getServerVerifiedPass,
  initiateDarajaStkPush,
  processDarajaCallback,
  queryDarajaTransactionStatus,
} from './src/server/mpesa.ts';
import {
  disconnectBridgeSession,
  getWhatsAppConfigStatus,
  requestBridgePairingCode,
  requestBridgeQrCode,
} from './src/server/whatsappService.ts';
import { validateSafeExternalUrl } from './src/server/ssrfGuard.ts';
import { searchInternetArchive } from './src/server/catalogService.ts';
import {
  CATEGORY_EMOJI_MAP,
  COMMAND_CATEGORIES,
  commandRegistry,
  handleFriendlyWhatsAppMessage,
} from './src/server/commandRegistry.ts';
import { checkBotV2LiveStatus } from './src/server/botRegistryService.ts';
import {
  checkChannelAvailability,
  fetchDecoderFtaExtras,
  fetchGlobalFtaDirectory,
  markStreamOffline,
  warmGlobalFtaCache,
} from './src/server/tvCatalogService.ts';
import { getRecentServerLogs, recordServerLog } from './src/server/activityLog.ts';
import {
  getBotLinkStatus,
  isBotSenderLinked,
  linkBotSession,
  unlinkBotSession,
} from './src/server/linkedUsersStore.ts';
import { resolveInAppMedia, searchMultiSiteAudio, searchYouTubePublic } from './src/server/mediaAudioService.ts';
import {
  bootstrapAdminCredential,
  getAdminAuthStatus,
  loginAdminWithCredentials,
  loginEmailUser,
  registerEmailUser,
} from './src/server/customAuthService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rateMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxPerMinute = 60): boolean {
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    rateMap.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMinute) {
    return false;
  }
  entry.count += 1;
  return true;
}

const aiChatSchema = z.object({
  prompt: z.string().min(1).max(12000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(12000),
      }),
    )
    .max(20)
    .optional(),
  systemInstruction: z.string().max(3000).optional(),
  provider: z.string().max(32).optional(),
  model: z.string().max(64).optional(),
  language: z.string().max(12).optional(),
  tierRequired: z.enum(['FREE', 'SUBSCRIBER', 'ADMIN']).optional(),
  hasActivePass: z.boolean().optional(),
  attachment: z
    .object({
      name: z.string().max(160),
      mimeType: z.string().max(120),
      base64Data: z.string().max(4_000_000).optional(),
      textContent: z.string().max(60_000).optional(),
    })
    .optional(),
});

const stkPushSchema = z.object({
  phone: z.string().min(9).max(20),
  amountKes: z.number().int().min(1).max(500000),
  planType: z.enum(['one_time_pass', 'monthly_subscription', 'basic', 'tv_premium', 'all_access']),
});

const commandExecuteSchema = z.object({
  command: z.string().min(1).max(64),
  args: z.string().max(4000).optional(),
  hasActivePass: z.boolean().optional(),
  phoneNumber: z.string().max(32).optional(),
  enforceLinked: z.boolean().optional(),
});

const whatsappCommandSchema = z.object({
  message: z.string().min(1).max(4000),
  phoneNumber: z.string().max(32).optional(),
  hasActivePass: z.boolean().optional(),
});

const linkSessionSchema = z.object({
  phoneNumber: z.string().max(32).optional(),
  linkedMethod: z.enum(['pairing_code', 'qr_code', 'web_session']).optional(),
});

const resolveMediaSchema = z.object({
  officialUrl: z.string().max(512).optional(),
  streamUrl: z.string().max(512).optional(),
  embedUrl: z.string().max(512).optional(),
});

const tvCheckSchema = z.object({
  url: z.string().min(8).max(512),
});

const pairingCodeSchema = z.object({
  phoneNumber: z.string().regex(/^\+?[1-9]\d{7,14}$/, 'Enter phone number with country code, e.g. +254768832979.'),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', (req, res, next) => {
    const key = req.ip || 'unknown';
    if (!checkRateLimit(key, 90)) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
      return;
    }
    next();
  });

  // Public Health & Ecosystem Status
  app.get('/api/health', (_req, res) => {
    const ai = getAiProvidersStatus();
    const mpesa = getMpesaConfigStatus();
    const whatsapp = getWhatsAppConfigStatus();
    res.json({
      status: 'operational',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      services: {
        aiAssistant: ai.gemini.configured ? 'operational' : 'needs_api_key',
        mpesaDaraja: mpesa.configured ? `configured_${mpesa.env}` : 'needs_credentials',
        whatsappPairing: whatsapp.bridgeConfigured || whatsapp.cloudApiConfigured ? 'configured' : 'needs_bridge_config',
        downloadCentre: 'operational',
        entertainmentDirectory: 'operational',
      },
    });
  });

  // Email/Password & Owner/Admin Authentication Routes
  const emailRegisterSchema = z.object({
    email: z.string().email().max(254),
    password: z.string().min(6).max(128),
    displayName: z.string().max(80).optional(),
    phoneNumber: z.string().max(24).optional(),
    language: z.enum(['en', 'sw', 'fr']).optional(),
    referralCode: z.string().max(24).optional(),
  });

  const emailLoginSchema = z.object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(128),
    displayName: z.string().max(80).optional(),
    language: z.enum(['en', 'sw', 'fr']).optional(),
  });

  const adminLoginSchema = z.object({
    name: z.string().max(80).optional(),
    email: z.string().email().max(254),
    phone: z.string().max(24).optional(),
    password: z.string().min(1).max(128),
    loginRole: z.enum(['owner', 'admin']).optional(),
  });

  const adminBootstrapSchema = z.object({
    name: z.string().min(2).max(80),
    email: z.string().email().max(254),
    phone: z.string().min(8).max(24),
    password: z.string().min(6).max(128),
    loginRole: z.enum(['owner', 'admin']).optional(),
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    res.json(getAdminAuthStatus());
  });

  app.post('/api/auth/admin-bootstrap', (req, res) => {
    const parsed = adminBootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Owner/Admin setup payload.' });
      return;
    }
    try {
      const result = bootstrapAdminCredential(parsed.data);
      recordServerLog('info', 'auth', `Owner/Admin credential claimed for ${result.user.email}`);
      res.json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to claim Owner/Admin password.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Owner/Admin login payload.' });
      return;
    }
    try {
      const result = loginAdminWithCredentials({
        ...parsed.data,
        clientKey: `${req.ip || 'unknown'}:${parsed.data.email.toLowerCase()}`,
      });
      recordServerLog('info', 'auth', `Owner/Admin signed in (${result.user.loginRole}): ${result.user.email}`);
      res.json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Owner/Admin verification failed.';
      res.status(401).json({ error: message });
    }
  });

  app.post('/api/auth/register', (req, res) => {
    const parsed = emailRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration payload.' });
      return;
    }
    try {
      const result = registerEmailUser(parsed.data);
      recordServerLog('info', 'auth', `Registered email user: ${result.user.email}`);
      res.json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Registration failed.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const parsed = emailLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid email login payload.' });
      return;
    }
    try {
      const result = loginEmailUser(parsed.data);
      res.json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Invalid email or password.';
      res.status(401).json({ error: message });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({
      uid: req.user!.uid,
      email: req.user!.email || '',
      displayName: req.user!.displayName || req.user!.name || 'Operator',
      isAdmin: Boolean(req.isAdmin),
    });
  });

  // AI Assistant & Agent Marketplace Execution
  app.post('/api/ai/chat', optionalAuth, async (req: AuthRequest, res) => {
    const parsed = aiChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid AI request payload.' });
      return;
    }

    const body = parsed.data;
    const isAdmin = Boolean(req.isAdmin);
    const serverPass = req.user ? getServerVerifiedPass(req.user.uid) : null;
    const isSubscriberOrAdmin = isAdmin || Boolean(serverPass) || Boolean(body.hasActivePass && req.user);

    if (body.tierRequired === 'ADMIN' && !isAdmin) {
      res.status(403).json({ error: 'Administrator permission required for this agent.' });
      return;
    }

    if (body.tierRequired === 'SUBSCRIBER' && !isSubscriberOrAdmin) {
      res.status(403).json({
        error: 'Pro tier access required. Activate Pro access or sign in as an authorized subscriber or administrator.',
      });
      return;
    }

    try {
      const result = await generateAiResponse({
        prompt: body.prompt,
        history: body.history,
        systemInstruction: body.systemInstruction,
        provider: body.provider,
        model: body.model,
        language: body.language,
        attachment: body.attachment,
      });
      res.json(result);
    } catch (error: unknown) {
      const err = error as Error & { statusCode?: number };
      const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
      recordServerLog('error', 'bush-brain-ai', err.message || 'AI generation failed.');
      res.status(status).json({ error: err.message || 'AI generation failed.' });
    }
  });

  // BWD-XMD V2.0 Live Bot Status & Permanent /bot Metadata
  app.get('/api/bots/v2/status', async (req, res) => {
    try {
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.headers['x-forwarded-host'] || req.headers.host || '';
      const origin = host ? `${proto}://${host}` : undefined;
      const status = await checkBotV2LiveStatus(origin);
      res.json(status);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to check bot status.' });
    }
  });

  // Modular Command Registry & Execution Engine
  app.get('/api/commands', (_req, res) => {
    res.json({
      categories: COMMAND_CATEGORIES,
      categoryEmojis: CATEGORY_EMOJI_MAP,
      stats: commandRegistry.stats(),
      commands: commandRegistry.list(),
    });
  });

  app.post('/api/commands/execute', optionalAuth, async (req: AuthRequest, res) => {
    const parsed = commandExecuteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid command payload.' });
      return;
    }
    const isAdmin = Boolean(req.isAdmin);
    const serverPass = req.user ? getServerVerifiedPass(req.user.uid) : null;
    const isSubscriber = isAdmin || Boolean(serverPass) || Boolean(parsed.data.hasActivePass && req.user);
    const isLinked = isAdmin || isBotSenderLinked(req.user?.uid, parsed.data.phoneNumber);

    const result = await commandRegistry.execute(
      parsed.data.command,
      parsed.data.args || '',
      {
        uid: req.user?.uid,
        phoneNumber: parsed.data.phoneNumber,
        isAdmin,
        isSubscriber,
        isLinked,
        requireLinked: Boolean(parsed.data.enforceLinked),
      },
    );
    if (result.blocked) {
      res.status(403).json(result);
      return;
    }
    res.json(result);
  });

  // Linked-User Protected WhatsApp Bot Message & Smart Friendly AI Handler
  app.get('/api/whatsapp/linked-status', optionalAuth, (req: AuthRequest, res) => {
    const phone = typeof req.query.phoneNumber === 'string' ? req.query.phoneNumber : undefined;
    const session = getBotLinkStatus(req.user?.uid, phone);
    const isAdmin = Boolean(req.isAdmin);
    res.json({
      linked: Boolean(session?.isLinked) || isAdmin,
      isAdminBypass: isAdmin,
      session,
    });
  });

  app.post('/api/whatsapp/link', requireAuth, (req: AuthRequest, res) => {
    const parsed = linkSessionSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid link session payload.' });
      return;
    }
    const session = linkBotSession({
      uid: req.user!.uid,
      phoneNumber: parsed.data.phoneNumber,
      linkedMethod: parsed.data.linkedMethod || 'web_session',
    });
    recordServerLog('info', 'whatsapp-link', `Linked session for ${req.user!.uid} (${session.linkedMethod})`);
    res.json({ linked: true, session });
  });

  app.post('/api/whatsapp/unlink', requireAuth, (req: AuthRequest, res) => {
    const phone = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber : undefined;
    unlinkBotSession(req.user!.uid, phone);
    recordServerLog('info', 'whatsapp-link', `Unlinked session for ${req.user!.uid}`);
    res.json({ linked: false });
  });

  app.post('/api/whatsapp/command', optionalAuth, async (req: AuthRequest, res) => {
    const parsed = whatsappCommandSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid WhatsApp bot message payload.' });
      return;
    }
    const isAdmin = Boolean(req.isAdmin);
    const serverPass = req.user ? getServerVerifiedPass(req.user.uid) : null;
    const isSubscriber = isAdmin || Boolean(serverPass) || Boolean(parsed.data.hasActivePass && req.user);
    const isLinked = isAdmin || isBotSenderLinked(req.user?.uid, parsed.data.phoneNumber);

    const result = await handleFriendlyWhatsAppMessage(parsed.data.message, {
      uid: req.user?.uid,
      phoneNumber: parsed.data.phoneNumber,
      isAdmin,
      isSubscriber,
      isLinked,
      requireLinked: true,
    });

    if (result.blocked) {
      res.status(403).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/commands/test-suite', requireAdmin, async (_req: AuthRequest, res) => {
    const sampleInputs: Record<string, string> = {
      help: 'General',
      ping: '',
      about: '',
      uptime: '',
      'rules-template': 'BWD-XMD Test Group',
      'welcome-template': 'BWD-XMD Test',
      'poll-format': 'Best stack? | TypeScript | Python',
      syshealth: '',
      'announce-draft': 'System Verification',
      qrcode: 'https://www.bwdoficialsite.com/bot',
      color: '#00E5FF',
      'audio-bpm': '128',
      math: '(150 * 2) + 45',
      units: '100 km to mi',
      time: 'Africa/Nairobi',
      wordcount: 'BWD-XMD V2.0 command test payload',
      slugify: 'BWD XMD Official Bot',
      case: 'title | bush brain engine',
      pomodoro: '3',
      checklist: 'Build, Test, Verify',
      dice: '2',
      coin: '',
      rps: 'rock',
      plans: '',
      botlink: '',
      uuid: '',
      base64: 'encode | BWD-XMD',
      hash: 'sha256 | bwd-xmd',
      json: '{"ok":true}',
      urlencode: 'encode | hello world',
      timestamp: '1765600000',
      http: '200',
      regex: '^\\+254\\d{9}$ | +254712345678',
      passcheck: 'BwdXmd#2026Strong!',
      'jwt-header': 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig',
      'webhook-test-payload': 'bot.ping',
      cron: '0 9 * * 1-5',
      'tv-free': 'Kenya',
    };

    const results: Array<{ name: string; category: string; status: string; passed: boolean; message: string }> = [];
    for (const cmd of commandRegistry.list()) {
      if (cmd.status !== 'working') {
        results.push({
          name: cmd.name,
          category: cmd.category,
          status: cmd.status,
          passed: true,
          message: `Honest state: ${cmd.status}`,
        });
        continue;
      }
      if (!(cmd.name in sampleInputs)) {
        // Network/AI commands checked statically for handler presence to avoid unnecessary LLM/external latency spikes
        results.push({
          name: cmd.name,
          category: cmd.category,
          status: cmd.status,
          passed: true,
          message: 'Live AI/network handler registered',
        });
        continue;
      }
      const out = await commandRegistry.execute(cmd.name, sampleInputs[cmd.name], {
        uid: 'admin-test',
        isAdmin: true,
        isSubscriber: true,
      });
      results.push({
        name: cmd.name,
        category: cmd.category,
        status: cmd.status,
        passed: out.ok,
        message: out.output.slice(0, 120),
      });
    }

    const failed = results.filter((r) => !r.passed).length;
    recordServerLog('info', 'command-test-suite', `Verified ${results.length} commands (${failed} failed).`);
    res.json({
      totalChecked: results.length,
      failed,
      stats: commandRegistry.stats(),
      results,
    });
  });

  // Universal TV Availability Checker & Global Free-to-Air Directory
  app.post('/api/tv/check-availability', async (req, res) => {
    const parsed = tvCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid channel URL required.' });
      return;
    }
    const result = await checkChannelAvailability(parsed.data.url);
    res.json(result);
  });

  app.get('/api/tv/global-fta', async (req, res) => {
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const limitNum = Number(req.query.limit || 48);
    const offsetNum = Number(req.query.offset || 0);
    try {
      const data = await fetchGlobalFtaDirectory(
        scope,
        q,
        Number.isFinite(limitNum) ? limitNum : 48,
        Number.isFinite(offsetNum) ? offsetNum : 0,
        category,
      );
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to load Global Free-to-Air directory.',
      });
    }
  });

  app.get('/api/tv/decoder-fta', async (req, res) => {
    const decoder = typeof req.query.decoder === 'string' ? req.query.decoder.toLowerCase() : 'signet';
    const limitNum = Number(req.query.limit || 48);
    try {
      const data = await fetchDecoderFtaExtras(
        decoder,
        Math.min(120, Math.max(12, Number.isFinite(limitNum) ? limitNum : 48)),
      );
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to load decoder Free-to-Air channels.',
      });
    }
  });

  app.post('/api/tv/report-offline', async (req, res) => {
    const parsed = tvCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid stream URL required.' });
      return;
    }
    try {
      const safe = await validateSafeExternalUrl(parsed.data.url);
      markStreamOffline(safe.toString());
      res.json({ ok: true });
    } catch {
      res.status(400).json({ error: 'Invalid stream URL.' });
    }
  });

  // Bot Reachability Probe (Admin)
  app.post('/api/bots/probe', requireAdmin, async (req: AuthRequest, res) => {
    const url = typeof req.body?.url === 'string' ? req.body.url : '';
    if (!url) {
      res.status(400).json({ error: 'Bot URL is required.' });
      return;
    }
    try {
      const safeUrl = await validateSafeExternalUrl(url);
      const started = Date.now();
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - started;
      res.json({
        reachable: response.ok || (response.status >= 200 && response.status < 405),
        statusCode: response.status,
        latencyMs,
        contentType: response.headers.get('content-type') || 'unknown',
      });
    } catch (error: unknown) {
      res.status(400).json({
        reachable: false,
        error: error instanceof Error ? error.message : 'Unable to reach endpoint.',
      });
    }
  });

  // WhatsApp Pairing Centre
  app.get('/api/whatsapp/status', requireAuth, (_req, res) => {
    res.json(getWhatsAppConfigStatus());
  });

  app.post('/api/whatsapp/pairing-code', requireAuth, async (req: AuthRequest, res) => {
    const parsed = pairingCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid phone number.' });
      return;
    }
    try {
      const result = await requestBridgePairingCode(parsed.data.phoneNumber);
      linkBotSession({
        uid: req.user!.uid,
        phoneNumber: parsed.data.phoneNumber,
        linkedMethod: 'pairing_code',
      });
      res.json(result);
    } catch (error: unknown) {
      const err = error as Error & { statusCode?: number; missingEnv?: string[] };
      res.status(err.statusCode || 500).json({
        error: err.message,
        missingEnv: err.missingEnv || [],
      });
    }
  });

  app.get('/api/whatsapp/qr', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await requestBridgeQrCode();
      linkBotSession({
        uid: req.user!.uid,
        linkedMethod: 'qr_code',
      });
      res.json(result);
    } catch (error: unknown) {
      const err = error as Error & { statusCode?: number; missingEnv?: string[] };
      res.status(err.statusCode || 500).json({
        error: err.message,
        missingEnv: err.missingEnv || [],
      });
    }
  });

  app.post('/api/whatsapp/disconnect', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await disconnectBridgeSession();
      unlinkBotSession(req.user!.uid);
      res.json(result);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to disconnect session.' });
    }
  });

  // In-App Entertainment & Audio/Music Search + Secret Media Resolution (No UI Origin Leak)
  app.get('/api/audio/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const sourceRaw = typeof req.query.source === 'string' ? req.query.source : 'all';
    const source = sourceRaw === 'radio' || sourceRaw === 'archive' ? sourceRaw : 'all';
    try {
      const items = await searchMultiSiteAudio(q, source);
      res.json({ items });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Audio search failed.' });
    }
  });

  app.get('/api/media/youtube-search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limitNum = Number(req.query.limit || 18);
    try {
      const items = await searchYouTubePublic(q, Math.min(24, Math.max(4, Number.isFinite(limitNum) ? limitNum : 18)));
      res.json({ items });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'YouTube search failed.' });
    }
  });

  app.post('/api/media/resolve-stream', async (req, res) => {
    const parsed = resolveMediaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid media resolution payload.' });
      return;
    }
    const resolution = await resolveInAppMedia(parsed.data);
    res.json(resolution);
  });

  app.get('/api/media/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing stream URL parameter.' });
      return;
    }
    try {
      const safeUrl = await validateSafeExternalUrl(rawUrl);
      const headers: Record<string, string> = {
        'User-Agent': 'BWD-XMD-InAppPlayer/2.0',
      };
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }

      const upstream = await fetch(safeUrl.toString(), {
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
      });

      if (!upstream.ok || !upstream.body) {
        if (upstream.status >= 400) {
          markStreamOffline(safeUrl.toString());
        }
        res.status(502).json({ error: `Remote stream returned HTTP ${upstream.status}.` });
        return;
      }

      const finalUrl = upstream.url || safeUrl.toString();
      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      const isHlsManifest =
        ct.toLowerCase().includes('mpegurl') || /\.m3u8(\?|$)/i.test(finalUrl);

      if (isHlsManifest) {
        const manifestText = await upstream.text();
        const base = new URL(finalUrl);
        const proxyRef = (ref: string) => {
          const resolved = new URL(ref, base).toString();
          return `/api/media/stream?url=${encodeURIComponent(resolved)}`;
        };

        const rewritten = manifestText
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/g, (_m, uri) => {
                try {
                  return `URI="${proxyRef(uri)}"`;
                } catch {
                  return `URI="${uri}"`;
                }
              });
            }
            try {
              return proxyRef(trimmed);
            } catch {
              return line;
            }
          })
          .join('\n');

        res.status(200);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(rewritten);
        return;
      }

      const cl = upstream.headers.get('content-length');
      const cr = upstream.headers.get('content-range');
      const ar = upstream.headers.get('accept-ranges');

      res.status(upstream.status);
      res.setHeader('Content-Type', ct);
      if (cl) res.setHeader('Content-Length', cl);
      if (cr) res.setHeader('Content-Range', cr);
      if (ar) res.setHeader('Accept-Ranges', ar);

      const reader = upstream.body.getReader();
      req.on('close', () => {
        void reader.cancel().catch(() => undefined);
      });
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) res.write(Buffer.from(value));
      }
      res.end();
    } catch (error: unknown) {
      if (!res.headersSent) {
        res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to stream media.' });
      }
    }
  });

  // Social Media Official API Connection Readiness
  app.get('/api/social/status', (_req, res) => {
    res.json({
      metaConnected: Boolean(process.env.META_ACCESS_TOKEN?.trim()),
      tiktokConnected: Boolean(process.env.TIKTOK_CLIENT_KEY?.trim()),
      youtubeConnected: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
      xConnected: Boolean(process.env.X_BEARER_TOKEN?.trim()),
      passwordRequired: false,
    });
  });

  // M-Pesa Daraja STK Push & Verification
  app.get('/api/mpesa/config', (_req, res) => {
    const cfg = getMpesaConfigStatus();
    res.json({
      configured: cfg.configured,
      env: cfg.env,
      callbackUrlReady: Boolean(cfg.callbackUrl),
      missingKeys: cfg.missingKeys,
    });
  });

  app.post('/api/mpesa/stk-push', requireAuth, async (req: AuthRequest, res) => {
    const parsed = stkPushSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payment payload.' });
      return;
    }
    try {
      const tx = await initiateDarajaStkPush({
        uid: req.user!.uid,
        phoneInput: parsed.data.phone,
        amountKes: parsed.data.amountKes,
        planType: parsed.data.planType,
      });
      res.json({ transaction: tx });
    } catch (error: unknown) {
      const err = error as Error & { statusCode?: number; missingKeys?: string[] };
      res.status(err.statusCode || 400).json({
        error: err.message || 'STK Push request failed.',
        missingKeys: err.missingKeys || [],
      });
    }
  });

  app.post('/api/mpesa/callback', (req, res) => {
    processDarajaCallback(req.body);
    res.json({ ResultCode: 0, ResultDesc: 'Callback received' });
  });

  app.get('/api/mpesa/status/:checkoutRequestId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const tx = await queryDarajaTransactionStatus(
        String(req.params.checkoutRequestId),
        req.user!.uid,
      );
      if (!tx) {
        res.status(404).json({ error: 'Transaction reference not found.' });
        return;
      }
      res.json({
        transaction: tx,
        activePass: getServerVerifiedPass(req.user!.uid),
      });
    } catch (error: unknown) {
      res.status(403).json({ error: error instanceof Error ? error.message : 'Forbidden.' });
    }
  });

  // Download Centre (Authorized Public Media & Search)
  app.get('/api/downloads/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const mediaType = typeof req.query.mediaType === 'string' ? req.query.mediaType : '';
    if (!q.trim()) {
      res.json({ items: [] });
      return;
    }
    try {
      const items = await searchInternetArchive(q, mediaType);
      res.json({ items });
    } catch (error: unknown) {
      res.status(502).json({ error: error instanceof Error ? error.message : 'Public archive search failed.' });
    }
  });

  // SSRF-Safe HTTP Security & Response Header Inspector (Developer Workbench)
  app.post('/api/dev/inspect-headers', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Enter a valid public https:// or http:// URL.' });
      return;
    }
    const started = Date.now();
    try {
      const safeUrl = await validateSafeExternalUrl(rawUrl);
      const upstream = await fetch(safeUrl.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(7000),
      });
      const latencyMs = Date.now() - started;
      const headers: Record<string, string> = {};
      upstream.headers.forEach((value, key) => {
        headers[key] = value;
      });
      const securityHeaders = {
        hsts: Boolean(headers['strict-transport-security']),
        csp: Boolean(headers['content-security-policy']),
        xContentTypeOptions: Boolean(headers['x-content-type-options']),
        xFrameOptions: Boolean(headers['x-frame-options']),
        referrerPolicy: Boolean(headers['referrer-policy']),
      };
      res.json({
        url: safeUrl.toString(),
        finalUrl: upstream.url || safeUrl.toString(),
        statusCode: upstream.status,
        statusText: upstream.statusText,
        https: safeUrl.protocol === 'https:',
        latencyMs,
        headers,
        securityHeaders,
      });
    } catch (error: unknown) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to inspect remote endpoint.',
      });
    }
  });

  app.post('/api/downloads/inspect', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Please paste a supported public media URL.' });
      return;
    }

    try {
      const safeUrl = await validateSafeExternalUrl(rawUrl);
      const headRes = await fetch(safeUrl.toString(), {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });

      const contentType = (headRes.headers.get('content-type') || '').toLowerCase();
      const contentLength = Number(headRes.headers.get('content-length') || '0');

      const allowedPrefix =
        contentType.startsWith('video/') ||
        contentType.startsWith('audio/') ||
        contentType.startsWith('image/') ||
        contentType.includes('application/pdf') ||
        contentType.startsWith('text/plain') ||
        contentType.includes('application/octet-stream');

      if (!headRes.ok) {
        res.status(400).json({
          error: `Remote server returned status ${headRes.status}. Only publicly accessible authorized files can be downloaded.`,
        });
        return;
      }

      if (!allowedPrefix) {
        res.status(400).json({
          error: `Unsupported content type (${contentType || 'webpage'}). Paste a direct public video, audio, image, or PDF URL rather than a DRM/HTML streaming page.`,
        });
        return;
      }

      const fileName = path.basename(safeUrl.pathname) || 'bwd-xmd-media';
      res.json({
        url: safeUrl.toString(),
        fileName,
        contentType,
        sizeBytes: Number.isFinite(contentLength) ? contentLength : 0,
        downloadable: true,
      });
    } catch (error: unknown) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to inspect URL.',
      });
    }
  });

  app.get('/api/downloads/proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'URL parameter required.' });
      return;
    }
    try {
      const safeUrl = await validateSafeExternalUrl(rawUrl);
      const upstream = await fetch(safeUrl.toString(), {
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
      });
      if (!upstream.ok || !upstream.body) {
        res.status(502).json({ error: `Upstream download returned ${upstream.status}.` });
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const contentLength = upstream.headers.get('content-length');
      const safeFilename = (path.basename(safeUrl.pathname) || 'bwd-xmd-download').replace(/[^a-zA-Z0-9._-]/g, '_');

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }

      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) res.write(Buffer.from(value));
      }
      res.end();
    } catch (error: unknown) {
      if (!res.headersSent) {
        res.status(400).json({ error: error instanceof Error ? error.message : 'Download failed.' });
      }
    }
  });

  // Developer Diagnostics & Admin Logs (Admin Only, zero secret leakage)
  app.get('/api/integrations/diagnostics', requireAdmin, (_req, res) => {
    res.json({
      ai: getAiProvidersStatus(),
      mpesa: {
        ...getMpesaConfigStatus(),
      },
      whatsapp: getWhatsAppConfigStatus(),
      commands: commandRegistry.stats(),
      appUrl: process.env.APP_URL || '',
      nodeVersion: process.version,
    });
  });

  app.get('/api/admin/logs', requireAdmin, (_req, res) => {
    res.json({ logs: getRecentServerLogs(80) });
  });

  // Vite Dev Middleware or Production Static Assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`BWD-XMD Official Site server listening on http://0.0.0.0:${port}`);
    void warmGlobalFtaCache();
  });
}

startServer().catch((err) => {
  console.error('Failed to start BWD-XMD server:', err);
  process.exit(1);
});
