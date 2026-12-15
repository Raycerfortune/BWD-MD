import { validateSafeExternalUrl } from './ssrfGuard.ts';
import { getWhatsAppConfigStatus } from './whatsappService.ts';
import { getAiProvidersStatus } from './aiService.ts';
import { commandRegistry } from './commandRegistry.ts';
import { recordServerLog } from './activityLog.ts';

export interface BotV2LiveStatus {
  id: string;
  name: string;
  online: boolean;
  connectionStatus: 'online' | 'partial_ai_only' | 'offline';
  aiEngineOnline: boolean;
  whatsappBridgeOnline: boolean;
  cloudApiConfigured: boolean;
  reason: string;
  latencyMs: number | null;
  lastCheckedAt: string;
  publicRoute: string;
  preferredPublicUrl: string;
  livePublicUrl: string;
  supportedFeatures: string[];
  commandSummary: ReturnType<typeof commandRegistry.stats>;
  missingEnv: string[];
}

export async function checkBotV2LiveStatus(requestOrigin?: string): Promise<BotV2LiveStatus> {
  const wa = getWhatsAppConfigStatus();
  const ai = getAiProvidersStatus();
  const cmdStats = commandRegistry.stats();
  const checkedAt = new Date().toISOString();

  let bridgeOnline = false;
  let latencyMs: number | null = null;
  let bridgeNote = '';

  const bridgeUrl = process.env.WHATSAPP_BRIDGE_URL?.trim();
  if (bridgeUrl) {
    try {
      const safe = await validateSafeExternalUrl(bridgeUrl);
      const started = Date.now();
      const resp = await fetch(new URL('/health', safe.origin).toString(), {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      latencyMs = Date.now() - started;
      bridgeOnline = resp.ok;
      bridgeNote = resp.ok
        ? `WhatsApp bridge responded HTTP ${resp.status} in ${latencyMs}ms.`
        : `WhatsApp bridge returned HTTP ${resp.status}.`;
    } catch (err) {
      bridgeOnline = false;
      bridgeNote = err instanceof Error ? err.message : 'WhatsApp bridge health probe failed.';
      recordServerLog('warn', 'bot-v2-health', bridgeNote);
    }
  }

  // Never fake online: WhatsApp socket/cloud API must actually be healthy or configured
  const online = bridgeOnline || wa.cloudApiConfigured;
  const connectionStatus: BotV2LiveStatus['connectionStatus'] = online
    ? 'online'
    : ai.gemini.configured
      ? 'partial_ai_only'
      : 'offline';

  let reason = '';
  if (bridgeOnline) {
    reason = bridgeNote;
  } else if (wa.cloudApiConfigured) {
    reason = 'WhatsApp Business Cloud API credentials configured.';
  } else if (bridgeUrl) {
    reason = bridgeNote || 'WhatsApp bridge configured but did not respond healthy.';
  } else {
    reason =
      'WhatsApp Bridge is offline until WHATSAPP_BRIDGE_URL (or Cloud API credentials) are set in server Secrets. BUSH BRAIN command simulation & web tools remain active.';
  }

  const origin = (requestOrigin || process.env.APP_URL || '').replace(/\/$/, '');

  return {
    id: 'bwd-xmd-v2',
    name: 'BWD-XMD V2.0',
    online,
    connectionStatus,
    aiEngineOnline: ai.gemini.configured,
    whatsappBridgeOnline: bridgeOnline,
    cloudApiConfigured: wa.cloudApiConfigured,
    reason,
    latencyMs,
    lastCheckedAt: checkedAt,
    publicRoute: '/bot',
    preferredPublicUrl: 'https://www.bwdoficialsite.com/bot',
    livePublicUrl: origin ? `${origin}/bot` : '/bot',
    supportedFeatures: [
      'BUSH BRAIN AI Command Execution',
      '20-Category Modular Command Registry',
      'WhatsApp Pairing Code & QR Session Handshake',
      'Public-Domain Media Search & Safe URL Inspection',
      'M-Pesa Access Tier Verification',
      'Admin Real-Time Webhook & Endpoint Monitoring',
    ],
    commandSummary: cmdStats,
    missingEnv: wa.missingEnv,
  };
}
