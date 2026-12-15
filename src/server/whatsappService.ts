import QRCode from 'qrcode';
import { validateSafeExternalUrl } from './ssrfGuard.ts';

export function getWhatsAppConfigStatus() {
  const cloudToken = Boolean(process.env.WHATSAPP_CLOUD_API_TOKEN);
  const phoneId = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID);
  const bridgeUrl = process.env.WHATSAPP_BRIDGE_URL?.trim() || '';

  return {
    cloudApiConfigured: cloudToken && phoneId,
    bridgeConfigured: Boolean(bridgeUrl),
    bridgeUrlMasked: bridgeUrl ? new URL(bridgeUrl).origin : '',
    missingEnv: [
      ...(!bridgeUrl ? ['WHATSAPP_BRIDGE_URL'] : []),
      ...(!cloudToken ? ['WHATSAPP_CLOUD_API_TOKEN'] : []),
      ...(!phoneId ? ['WHATSAPP_PHONE_NUMBER_ID'] : []),
    ],
  };
}

export async function requestBridgePairingCode(phoneNumber: string) {
  const bridgeUrl = process.env.WHATSAPP_BRIDGE_URL?.trim();
  if (!bridgeUrl) {
    const err = new Error(
      'WhatsApp Pairing Bridge is not configured. Set WHATSAPP_BRIDGE_URL (or WHATSAPP_CLOUD_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID) in server Secrets.',
    ) as Error & { statusCode?: number; missingEnv?: string[] };
    err.statusCode = 503;
    err.missingEnv = ['WHATSAPP_BRIDGE_URL'];
    throw err;
  }

  const parsed = await validateSafeExternalUrl(bridgeUrl);
  const target = new URL('/pairing-code', parsed.origin).toString();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.WHATSAPP_CLOUD_API_TOKEN) {
    headers.Authorization = `Bearer ${process.env.WHATSAPP_CLOUD_API_TOKEN}`;
  }

  const resp = await fetch(target, {
    method: 'POST',
    headers,
    body: JSON.stringify({ phoneNumber }),
    signal: AbortSignal.timeout(12000),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`WhatsApp bridge returned ${resp.status}: ${txt.slice(0, 160)}`);
  }

  return (await resp.json()) as {
    pairingCode: string;
    status: string;
    expiresInSeconds?: number;
  };
}

export async function requestBridgeQrCode() {
  const bridgeUrl = process.env.WHATSAPP_BRIDGE_URL?.trim();
  if (!bridgeUrl) {
    const err = new Error(
      'WhatsApp QR Pairing Bridge is not configured. Set WHATSAPP_BRIDGE_URL in server Secrets to connect an authorized WhatsApp bridge.',
    ) as Error & { statusCode?: number; missingEnv?: string[] };
    err.statusCode = 503;
    err.missingEnv = ['WHATSAPP_BRIDGE_URL'];
    throw err;
  }

  const parsed = await validateSafeExternalUrl(bridgeUrl);
  const target = new URL('/qr', parsed.origin).toString();
  const headers: Record<string, string> = {};
  if (process.env.WHATSAPP_CLOUD_API_TOKEN) {
    headers.Authorization = `Bearer ${process.env.WHATSAPP_CLOUD_API_TOKEN}`;
  }

  const resp = await fetch(target, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(12000),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`WhatsApp bridge returned ${resp.status}: ${txt.slice(0, 160)}`);
  }

  const data = (await resp.json()) as { qrString?: string; status?: string };
  if (!data.qrString) {
    throw new Error('Bridge did not return a QR payload.');
  }

  const qrDataUrl = await QRCode.toDataURL(data.qrString, {
    margin: 2,
    width: 280,
    color: { dark: '#060913', light: '#FFFFFF' },
  });

  return {
    qrDataUrl,
    status: data.status || 'awaiting_scan',
  };
}

export async function disconnectBridgeSession() {
  const bridgeUrl = process.env.WHATSAPP_BRIDGE_URL?.trim();
  if (!bridgeUrl) {
    return { disconnected: true, note: 'No active remote bridge configured.' };
  }
  const parsed = await validateSafeExternalUrl(bridgeUrl);
  const target = new URL('/disconnect', parsed.origin).toString();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.WHATSAPP_CLOUD_API_TOKEN) {
    headers.Authorization = `Bearer ${process.env.WHATSAPP_CLOUD_API_TOKEN}`;
  }
  const resp = await fetch(target, {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(8000),
  });
  return { disconnected: resp.ok };
}
