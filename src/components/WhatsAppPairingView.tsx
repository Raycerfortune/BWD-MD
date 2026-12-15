import React, { useEffect, useState } from 'react';
import {
  QrCode,
  KeyRound,
  Unplug,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, getAuthHeaders } from '../lib/firebase.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface WhatsAppStatus {
  cloudApiConfigured: boolean;
  bridgeConfigured: boolean;
  bridgeUrlMasked: string;
  missingEnv: string[];
}

const COUNTRY_CODES = [
  { code: '+254', label: 'Kenya (+254)' },
  { code: '+255', label: 'Tanzania (+255)' },
  { code: '+256', label: 'Uganda (+256)' },
  { code: '+250', label: 'Rwanda (+250)' },
  { code: '+234', label: 'Nigeria (+234)' },
  { code: '+27', label: 'South Africa (+27)' },
  { code: '+233', label: 'Ghana (+233)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+1', label: 'USA/CA (+1)' },
  { code: '+91', label: 'India (+91)' },
  { code: '+971', label: 'UAE (+971)' },
];

export const WhatsAppPairingView: React.FC = () => {
  const { user, firebaseUser, openLoginMenu } = useAuth();
  const [option, setOption] = useState<'code' | 'qr'>('code');
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [countryCode, setCountryCode] = useState('+254');
  const [nationalNumber, setNationalNumber] = useState('');
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrSecondsLeft, setQrSecondsLeft] = useState<number>(0);
  const [connectionState, setConnectionState] = useState<string>('Disconnected');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    const loadStatus = async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/whatsapp/status', { headers });
        if (res.ok) {
          setStatus((await res.json()) as WhatsAppStatus);
        }
      } catch {
        // ignore
      }
    };
    void loadStatus();
  }, [user]);

  useEffect(() => {
    if (qrSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setQrSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [qrSecondsLeft]);

  const handleRequestPairingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openLoginMenu('new_user');
      return;
    }
    const cleanDigits = nationalNumber.replace(/\D/g, '').replace(/^0+/, '');
    const fullNumber = `${countryCode}${cleanDigits}`;
    setErrorMsg('');
    setPairingCode(null);
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/whatsapp/pairing-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ phoneNumber: fullNumber }),
      });
      const data = (await res.json()) as {
        pairingCode?: string;
        status?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate pairing code.');
      }
      setPairingCode(data.pairingCode || null);
      setConnectionState(data.status || 'Awaiting confirmation');
      if (firebaseUser) {
        await setDoc(doc(db, 'whatsapp_linked_users', user.uid), {
          uid: user.uid,
          phoneNumber: fullNumber,
          linkedMethod: 'pairing_code',
          isLinked: true,
          linkedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Pairing request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleFetchQr = async () => {
    if (!user) {
      openLoginMenu('new_user');
      return;
    }
    setErrorMsg('');
    setQrDataUrl(null);
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/whatsapp/qr', { headers });
      const data = (await res.json()) as {
        qrDataUrl?: string;
        status?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate QR code.');
      }
      setQrDataUrl(data.qrDataUrl || null);
      setQrSecondsLeft(data.qrDataUrl ? 60 : 0);
      setConnectionState(data.status || 'Scan QR in WhatsApp');
      if (firebaseUser) {
        await setDoc(doc(db, 'whatsapp_linked_users', user.uid), {
          uid: user.uid,
          phoneNumber: `${countryCode}${nationalNumber.replace(/\D/g, '') || 'qr-session'}`,
          linkedMethod: 'qr_code',
          isLinked: true,
          linkedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'QR generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const headers = await getAuthHeaders();
      await fetch('/api/whatsapp/disconnect', { method: 'POST', headers });
      if (firebaseUser) {
        await deleteDoc(doc(db, 'whatsapp_linked_users', user.uid)).catch(() => undefined);
      }
      setPairingCode(null);
      setQrDataUrl(null);
      setQrSecondsLeft(0);
      setConnectionState('Disconnected');
    } finally {
      setLoading(false);
    }
  };

  const stepActive = pairingCode || qrDataUrl ? 2 : user ? 1 : 0;

  return (
    <div className="space-y-8 pb-12">
      <section className="rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-mono tracking-wider text-[#00F0FF]">
              BWD-XMD WHATSAPP PAIRING · OFFICIAL NUMBER: 0768832979
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
              Authorized WhatsApp Session Linking
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Link your WhatsApp session via Pairing Code or QR Code to unlock bot commands. Unlinked users are automatically blocked from commanding BWD-XMD V2.0 (Developer: GEORGE BUSH · 0768832979).
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-slate-400">Status:</span>
            <span className="text-xs font-semibold text-[#00F0FF]">{connectionState}</span>
          </div>
        </div>

        {/* Real Integration Status Banner */}
        {status && !status.bridgeConfigured && !status.cloudApiConfigured && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/30 flex items-start gap-3 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
            <div className="space-y-1">
              <p className="font-semibold">WhatsApp Pairing Bridge Not Yet Configured</p>
              <p className="text-amber-100/80">
                To issue live pairing codes or QR handshakes, configure{' '}
                <span className="font-mono">{status.missingEnv.join(', ')}</span> in server Secrets and verify in the Developer & API Centre. BWD-XMD never generates simulated pairing codes.
              </p>
            </div>
          </div>
        )}

        {/* Visual Progress Stepper */}
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          {[
            { step: '1. Sign In & Bridge Check', done: stepActive >= 1 },
            { step: '2. Generate Pairing Code / QR', done: stepActive >= 2 },
            { step: '3. Confirm Linked Device in WhatsApp', done: connectionState.toLowerCase().includes('connected') },
          ].map((item) => (
            <div
              key={item.step}
              className={`p-3 rounded-xl border flex items-center gap-2 ${
                item.done
                  ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
                  : 'bg-[#040711] border-white/10 text-slate-400'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{item.step}</span>
            </div>
          ))}
        </div>

        {/* Option Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#040711] border border-[#00F0FF]/20 w-fit">
          <button
            type="button"
            onClick={() => setOption('code')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              option === 'code'
                ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            Option A: Pairing Code
          </button>
          <button
            type="button"
            onClick={() => setOption('qr')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              option === 'qr'
                ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <QrCode className="w-4 h-4" />
            Option B: QR Code
          </button>
        </div>

        {!user ? (
          <div className="p-6 rounded-xl bg-[#060913] border border-white/10 space-y-3">
            <p className="text-sm text-slate-300">
              Sign in with your account to access authorized WhatsApp session pairing.
            </p>
            <button
              type="button"
              onClick={() => openLoginMenu('new_user')}
              className="px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 cursor-pointer"
            >
              Open Login Menu
            </button>
          </div>
        ) : option === 'code' ? (
          <div className="grid lg:grid-cols-12 gap-6">
            <form
              onSubmit={(e) => void handleRequestPairingCode(e)}
              className="lg:col-span-6 p-6 rounded-xl bg-[#060913] border border-white/10 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Country Code & Phone Number
                </label>
                <div className="grid grid-cols-12 gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="col-span-5 min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B1222] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    value={nationalNumber}
                    onChange={(e) => setNationalNumber(e.target.value)}
                    placeholder="768832979"
                    className="col-span-7 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#090F22] border border-[#00F0FF]/20 font-mono text-sm text-white focus:outline-none focus:border-[#00F0FF]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Requesting...' : 'Generate Pairing Code'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300 hover:text-rose-300 cursor-pointer"
                >
                  <Unplug className="w-4 h-4" />
                  Revoke Session
                </button>
              </div>
            </form>

            <div className="lg:col-span-6 p-6 rounded-xl bg-[#060913] border border-white/10 space-y-4">
              <h2 className="font-display text-base font-semibold text-white">Pairing Instructions</h2>
              {pairingCode ? (
                <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-400/35 text-center space-y-2">
                  <p className="text-xs text-cyan-300">Active Pairing Code</p>
                  <p className="font-mono text-2xl font-bold tracking-[0.25em] text-white tabular-nums">
                    {pairingCode}
                  </p>
                </div>
              ) : (
                <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
                  <li>Open WhatsApp on your mobile phone.</li>
                  <li>Go to <strong>Settings &rarr; Linked Devices &rarr; Link a Device</strong>.</li>
                  <li>Tap <strong>Link with phone number instead</strong> and enter the server-issued pairing code.</li>
                </ol>
              )}
              {errorMsg && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">
                  {errorMsg}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 p-6 rounded-xl bg-[#060913] border border-white/10 flex flex-col items-center justify-center gap-4 min-h-[280px]">
              {qrDataUrl ? (
                <div className="space-y-2 text-center">
                  <img
                    src={qrDataUrl}
                    alt="WhatsApp Pairing QR Code"
                    className="w-56 h-56 rounded-xl border border-cyan-400/30 bg-white p-2 mx-auto"
                  />
                  <p className="inline-flex items-center gap-1.5 font-mono text-xs text-cyan-300 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {qrSecondsLeft > 0 ? `QR expires in ${qrSecondsLeft}s` : 'QR expired — click Refresh'}
                  </p>
                </div>
              ) : (
                <div className="text-center space-y-3">
                  <QrCode className="w-12 h-12 text-cyan-400 mx-auto" />
                  <p className="text-xs text-slate-400 max-w-xs">
                    Request a live QR handshake from your authorized WhatsApp bridge.
                  </p>
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void handleFetchQr()}
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  {loading ? 'Loading QR...' : 'Request QR Code'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300 hover:text-rose-300 cursor-pointer"
                >
                  <Unplug className="w-4 h-4" />
                  Disconnect
                </button>
              </div>
              {errorMsg && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3 w-full">
                  {errorMsg}
                </p>
              )}
            </div>

            <div className="lg:col-span-6 p-6 rounded-xl bg-[#060913] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-cyan-300 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                Session Security Guarantees
              </div>
              <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc list-inside">
                <li>QR session tokens are never exposed publicly or logged in browser storage.</li>
                <li>Only authenticated BWD-XMD users may request a bridge handshake.</li>
                <li>Revoking a session sends an immediate disconnect request to the server bridge.</li>
              </ul>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
