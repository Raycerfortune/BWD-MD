import crypto from 'node:crypto';

export type MpesaPlanType =
  | 'one_time_pass'
  | 'monthly_subscription'
  | 'basic'
  | 'tv_premium'
  | 'all_access';

export interface MpesaTransactionState {
  checkoutRequestId: string;
  merchantRequestId: string;
  uid: string;
  phoneMasked: string;
  amountKes: number;
  planType: MpesaPlanType;
  status: 'PENDING' | 'VERIFIED' | 'FAILED';
  mpesaReceipt?: string;
  providerMessage: string;
  createdAt: string;
  updatedAt: string;
}

const transactionLedger = new Map<string, MpesaTransactionState>();
const userActivePass = new Map<string, { planType: string; receipt: string; activatedAt: string }>();

export function getMpesaConfigStatus() {
  const required: Array<[string, string | undefined]> = [
    ['MPESA_CONSUMER_KEY', process.env.MPESA_CONSUMER_KEY],
    ['MPESA_CONSUMER_SECRET', process.env.MPESA_CONSUMER_SECRET],
    ['MPESA_SHORTCODE', process.env.MPESA_SHORTCODE],
    ['MPESA_PASSKEY', process.env.MPESA_PASSKEY],
  ];
  const missingKeys = required.filter(([, val]) => !val || val.trim() === '').map(([key]) => key);
  const env = process.env.MPESA_ENV === 'production' ? 'production' : 'sandbox';
  const baseUrl =
    env === 'production'
      ? 'https://api.safaricom.co.ke'
      : 'https://sandbox.safaricom.co.ke';

  return {
    configured: missingKeys.length === 0,
    env,
    baseUrl,
    callbackUrl:
      process.env.MPESA_CALLBACK_URL ||
      (process.env.APP_URL ? `${process.env.APP_URL.replace(/\/$/, '')}/api/mpesa/callback` : ''),
    missingKeys,
  };
}

export function normalizeKenyanPhone(input: string): string {
  const digits = input.replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (/^254(7|1)\d{8}$/.test(digits)) return digits;
  if (/^0(7|1)\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^(7|1)\d{8}$/.test(digits)) return `254${digits}`;
  throw new Error('Enter a valid Kenyan Safaricom/M-Pesa phone number (e.g. 0768832979 or 254768832979).');
}

export function maskPhone(normalized: string): string {
  if (normalized.length < 9) return '254***';
  return `${normalized.slice(0, 5)}***${normalized.slice(-3)}`;
}

function getDarajaTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    now.getUTCFullYear().toString() +
    pad(now.getUTCMonth() + 1) +
    pad(now.getUTCDate()) +
    pad(now.getUTCHours()) +
    pad(now.getUTCMinutes()) +
    pad(now.getUTCSeconds())
  );
}

async function getDarajaAccessToken(baseUrl: string): Promise<string> {
  const key = process.env.MPESA_CONSUMER_KEY!;
  const secret = process.env.MPESA_CONSUMER_SECRET!;
  const basic = Buffer.from(`${key}:${secret}`).toString('base64');

  const response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    method: 'GET',
    headers: {
      Authorization: `Basic ${basic}`,
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Daraja OAuth failed (${response.status}): ${body.slice(0, 180)}`);
  }

  const data = (await response.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Daraja OAuth did not return an access token.');
  }
  return data.access_token;
}

export async function initiateDarajaStkPush(params: {
  uid: string;
  phoneInput: string;
  amountKes: number;
  planType: MpesaPlanType;
}) {
  const cfg = getMpesaConfigStatus();
  if (!cfg.configured) {
    const err = new Error(
      `M-Pesa Daraja credentials are not yet configured (${cfg.missingKeys.join(', ')}).`,
    ) as Error & { statusCode?: number; missingKeys?: string[] };
    err.statusCode = 503;
    err.missingKeys = cfg.missingKeys;
    throw err;
  }

  if (!cfg.callbackUrl) {
    const err = new Error(
      'MPESA_CALLBACK_URL or APP_URL must be configured so Daraja can deliver payment verification callbacks.',
    ) as Error & { statusCode?: number; missingKeys?: string[] };
    err.statusCode = 503;
    err.missingKeys = ['MPESA_CALLBACK_URL'];
    throw err;
  }

  const normalizedPhone = normalizeKenyanPhone(params.phoneInput);
  const amount = Math.round(params.amountKes);
  if (!Number.isFinite(amount) || amount < 1 || amount > 500000) {
    throw new Error('Amount must be between KSh 1 and KSh 500,000.');
  }

  const shortcode = process.env.MPESA_SHORTCODE!;
  const passkey = process.env.MPESA_PASSKEY!;
  const timestamp = getDarajaTimestamp();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
  const accessToken = await getDarajaAccessToken(cfg.baseUrl);

  const accountRef = `BWD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const payload = {
    BusinessShortCode: shortcode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: 'CustomerPayBillOnline',
    Amount: amount,
    PartyA: normalizedPhone,
    PartyB: shortcode,
    PhoneNumber: normalizedPhone,
    CallBackURL: cfg.callbackUrl,
    AccountReference: accountRef,
    TransactionDesc: 'BWD-XMD Access Pass',
  };

  const stkRes = await fetch(`${cfg.baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  const stkData = (await stkRes.json()) as {
    MerchantRequestID?: string;
    CheckoutRequestID?: string;
    ResponseCode?: string;
    ResponseDescription?: string;
    CustomerMessage?: string;
    errorMessage?: string;
  };

  if (!stkRes.ok || stkData.ResponseCode !== '0' || !stkData.CheckoutRequestID) {
    throw new Error(
      stkData.errorMessage ||
        stkData.ResponseDescription ||
        `M-Pesa STK Push rejected (${stkRes.status}).`,
    );
  }

  const nowIso = new Date().toISOString();
  const tx: MpesaTransactionState = {
    checkoutRequestId: stkData.CheckoutRequestID,
    merchantRequestId: stkData.MerchantRequestID || accountRef,
    uid: params.uid,
    phoneMasked: maskPhone(normalizedPhone),
    amountKes: amount,
    planType: params.planType,
    status: 'PENDING',
    providerMessage: stkData.CustomerMessage || 'STK Push sent. Enter your M-Pesa PIN on your phone.',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  transactionLedger.set(tx.checkoutRequestId, tx);
  return tx;
}

export function processDarajaCallback(body: unknown) {
  const payload = body as {
    Body?: {
      stkCallback?: {
        MerchantRequestID?: string;
        CheckoutRequestID?: string;
        ResultCode?: number;
        ResultDesc?: string;
        CallbackMetadata?: {
          Item?: Array<{ Name: string; Value?: string | number }>;
        };
      };
    };
  };

  const cb = payload?.Body?.stkCallback;
  if (!cb || !cb.CheckoutRequestID) {
    return { accepted: false, reason: 'Missing CheckoutRequestID' };
  }

  const existing = transactionLedger.get(cb.CheckoutRequestID);
  if (!existing) {
    return { accepted: false, reason: 'Unknown CheckoutRequestID' };
  }

  // Idempotent duplicate protection
  if (existing.status === 'VERIFIED') {
    return { accepted: true, duplicate: true, transaction: existing };
  }

  const nowIso = new Date().toISOString();
  if (cb.ResultCode === 0) {
    const items = cb.CallbackMetadata?.Item ?? [];
    const receiptItem = items.find((i) => i.Name === 'MpesaReceiptNumber');
    const receipt = receiptItem?.Value ? String(receiptItem.Value) : `MPESA-${Date.now()}`;
    existing.status = 'VERIFIED';
    existing.mpesaReceipt = receipt;
    existing.providerMessage = cb.ResultDesc || 'Payment verified via Safaricom Daraja callback.';
    existing.updatedAt = nowIso;
    transactionLedger.set(existing.checkoutRequestId, existing);
    userActivePass.set(existing.uid, {
      planType: existing.planType,
      receipt,
      activatedAt: nowIso,
    });
  } else {
    existing.status = 'FAILED';
    existing.providerMessage = cb.ResultDesc || 'Transaction was cancelled or failed.';
    existing.updatedAt = nowIso;
    transactionLedger.set(existing.checkoutRequestId, existing);
  }

  return { accepted: true, transaction: existing };
}

export async function queryDarajaTransactionStatus(checkoutRequestId: string, uid: string) {
  const tx = transactionLedger.get(checkoutRequestId);
  if (!tx) {
    return null;
  }
  if (tx.uid !== uid) {
    throw new Error('Forbidden transaction access.');
  }

  if (tx.status !== 'PENDING') {
    return tx;
  }

  const cfg = getMpesaConfigStatus();
  if (!cfg.configured) {
    return tx;
  }

  try {
    const accessToken = await getDarajaAccessToken(cfg.baseUrl);
    const shortcode = process.env.MPESA_SHORTCODE!;
    const passkey = process.env.MPESA_PASSKEY!;
    const timestamp = getDarajaTimestamp();
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

    const queryRes = await fetch(`${cfg.baseUrl}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (queryRes.ok) {
      const data = (await queryRes.json()) as {
        ResultCode?: string | number;
        ResultDesc?: string;
      };
      if (String(data.ResultCode) === '0') {
        tx.status = 'VERIFIED';
        tx.mpesaReceipt = tx.mpesaReceipt || `DARAJA-${checkoutRequestId.slice(-8).toUpperCase()}`;
        tx.providerMessage = data.ResultDesc || 'Verified via Daraja STK Query.';
        tx.updatedAt = new Date().toISOString();
        userActivePass.set(tx.uid, {
          planType: tx.planType,
          receipt: tx.mpesaReceipt,
          activatedAt: tx.updatedAt,
        });
      } else if (data.ResultCode !== undefined && String(data.ResultCode) !== '4999') {
        tx.status = 'FAILED';
        tx.providerMessage = data.ResultDesc || 'Payment failed or cancelled.';
        tx.updatedAt = new Date().toISOString();
      }
      transactionLedger.set(checkoutRequestId, tx);
    }
  } catch {
    // Keep PENDING if Daraja query times out while awaiting callback
  }

  return tx;
}

export function getServerVerifiedPass(uid: string) {
  return userActivePass.get(uid) || null;
}
