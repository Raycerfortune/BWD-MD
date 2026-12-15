export interface LinkedBotSession {
  uid: string;
  phoneNumber: string;
  linkedMethod: 'pairing_code' | 'qr_code' | 'web_session';
  isLinked: boolean;
  linkedAt: string;
  updatedAt: string;
}

// Server-side in-memory linked users store (paired with Firestore /whatsapp_linked_users)
const linkedByUid = new Map<string, LinkedBotSession>();
const linkedByPhone = new Map<string, LinkedBotSession>();

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export function linkBotSession(params: {
  uid: string;
  phoneNumber?: string;
  linkedMethod?: LinkedBotSession['linkedMethod'];
}): LinkedBotSession {
  const now = new Date().toISOString();
  const phoneClean = normalizePhone(params.phoneNumber || '') || `web-${params.uid.slice(0, 8)}`;
  const existing = linkedByUid.get(params.uid);
  const record: LinkedBotSession = {
    uid: params.uid,
    phoneNumber: phoneClean,
    linkedMethod: params.linkedMethod || 'web_session',
    isLinked: true,
    linkedAt: existing?.linkedAt || now,
    updatedAt: now,
  };
  linkedByUid.set(params.uid, record);
  if (phoneClean) {
    linkedByPhone.set(phoneClean, record);
  }
  return record;
}

export function unlinkBotSession(uid: string, phoneNumber?: string): boolean {
  const existing = linkedByUid.get(uid);
  if (existing?.phoneNumber) {
    linkedByPhone.delete(existing.phoneNumber);
  }
  if (phoneNumber) {
    linkedByPhone.delete(normalizePhone(phoneNumber));
  }
  return linkedByUid.delete(uid);
}

export function getBotLinkStatus(uid?: string, phoneNumber?: string): LinkedBotSession | null {
  if (uid) {
    const byUid = linkedByUid.get(uid);
    if (byUid?.isLinked) return byUid;
  }
  if (phoneNumber) {
    const byPhone = linkedByPhone.get(normalizePhone(phoneNumber));
    if (byPhone?.isLinked) return byPhone;
  }
  return null;
}

export function isBotSenderLinked(uid?: string, phoneNumber?: string): boolean {
  return Boolean(getBotLinkStatus(uid, phoneNumber));
}
