import React, { useMemo, useState } from 'react';
import {
  Terminal,
  Globe,
  KeyRound,
  Hash,
  Code2,
  ShieldCheck,
  AlertTriangle,
  Copy,
  Check,
  RefreshCw,
  ArrowRight,
  Lock,
} from 'lucide-react';
import type { NavSection } from './HomeView.tsx';

interface DevWorkbenchViewProps {
  embedded?: boolean;
  onNavigate?: (section: NavSection) => void;
}

type WorkbenchTab = 'headers' | 'jwt' | 'crypto' | 'regex';

interface HeaderInspectionResult {
  url: string;
  finalUrl: string;
  statusCode: number;
  statusText: string;
  https: boolean;
  latencyMs: number;
  headers: Record<string, string>;
  securityHeaders: {
    hsts: boolean;
    csp: boolean;
    xContentTypeOptions: boolean;
    xFrameOptions: boolean;
    referrerPolicy: boolean;
  };
}

function base64UrlDecodeUtf8(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((segment.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function encodeBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64Utf8(input: string): string {
  const clean = input.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = clean + '==='.slice((clean.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const arr = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const DevWorkbenchView: React.FC<DevWorkbenchViewProps> = ({
  embedded = false,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('headers');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // 1. HTTP Security & Response Header Inspector
  const [targetUrl, setTargetUrl] = useState('https://api.github.com');
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState('');
  const [inspectResult, setInspectResult] = useState<HeaderInspectionResult | null>(null);

  // 2. JWT Decoder
  const [jwtInput, setJwtInput] = useState('');

  // 3. Crypto & Hash Lab
  const [cryptoInput, setCryptoInput] = useState('BWD-XMD V2.0 Official Workspace');
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [hashError, setHashError] = useState('');
  const [b64Decoded, setB64Decoded] = useState('');
  const [randomSecrets, setRandomSecrets] = useState<{ uuid: string; hex32: string; b64Key: string }>({
    uuid: '',
    hex32: '',
    b64Key: '',
  });

  // 4. Regex Tester
  const [regexPattern, setRegexPattern] = useState('\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b');
  const [regexFlags, setRegexFlags] = useState('g');
  const [regexSample, setRegexSample] = useState(
    'Contact developer: bushgeorge477@gmail.com | site: www.bwdoficialsite.com | phone: +254768832979',
  );

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleInspectHeaders = async (e?: React.FormEvent, overrideUrl?: string) => {
    if (e) e.preventDefault();
    const urlToCheck = (overrideUrl ?? targetUrl).trim();
    if (!urlToCheck) return;
    if (overrideUrl) setTargetUrl(overrideUrl);

    setInspecting(true);
    setInspectError('');
    try {
      const res = await fetch('/api/dev/inspect-headers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToCheck }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInspectResult(null);
        setInspectError(data.error || 'Failed to inspect headers.');
        return;
      }
      setInspectResult(data as HeaderInspectionResult);
    } catch (err) {
      setInspectResult(null);
      setInspectError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setInspecting(false);
    }
  };

  const parsedJwt = useMemo(() => {
    const raw = jwtInput.trim();
    if (!raw) return null;
    const parts = raw.split('.');
    if (parts.length < 2 || parts.length > 3) {
      return { error: 'Invalid JWT format. Expected header.payload[.signature] with 2 or 3 dot-separated segments.' };
    }
    try {
      const headerObj = JSON.parse(base64UrlDecodeUtf8(parts[0])) as Record<string, unknown>;
      const payloadObj = JSON.parse(base64UrlDecodeUtf8(parts[1])) as Record<string, unknown>;
      const exp = typeof payloadObj.exp === 'number' ? payloadObj.exp : null;
      const iat = typeof payloadObj.iat === 'number' ? payloadObj.iat : null;
      const nowSec = Math.floor(Date.now() / 1000);
      return {
        headerJson: JSON.stringify(headerObj, null, 2),
        payloadJson: JSON.stringify(payloadObj, null, 2),
        signature: parts[2] || '(none)',
        expIso: exp ? new Date(exp * 1000).toLocaleString() : null,
        iatIso: iat ? new Date(iat * 1000).toLocaleString() : null,
        expired: exp ? exp < nowSec : null,
      };
    } catch {
      return { error: 'Unable to decode Base64Url JSON segments. Verify the token is valid UTF-8 JSON.' };
    }
  }, [jwtInput]);

  const loadSampleJwt = () => {
    const header = encodeBase64Utf8(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const now = Math.floor(Date.now() / 1000);
    const payload = encodeBase64Utf8(
      JSON.stringify({
        sub: 'bwd-dev-session',
        site: 'www.bwdoficialsite.com',
        role: 'DEVELOPER',
        iat: now,
        exp: now + 86400,
      }),
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    setJwtInput(`${header}.${payload}.sample_hmac_signature_segment`);
  };

  const computeCryptoAll = async () => {
    setHashError('');
    try {
      const data = new TextEncoder().encode(cryptoInput);
      const algos = ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'] as const;
      const next: Record<string, string> = {};
      for (const alg of algos) {
        const digest = await crypto.subtle.digest(alg, data);
        next[alg] = toHex(digest);
      }
      next.BASE64 = encodeBase64Utf8(cryptoInput);
      next.HEX = toHex(data);
      next.URL = encodeURIComponent(cryptoInput);
      setHashes(next);
      try {
        setB64Decoded(decodeBase64Utf8(cryptoInput));
      } catch {
        setB64Decoded('(Input is not valid Base64)');
      }
    } catch (err) {
      setHashError(err instanceof Error ? err.message : 'WebCrypto unavailable in this browser context.');
    }
  };

  const generateKeys = () => {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const uuid = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : toHex(bytes.slice(0, 16));
    let bin = '';
    bytes.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    setRandomSecrets({
      uuid,
      hex32: toHex(bytes),
      b64Key: btoa(bin),
    });
  };

  const regexEval = useMemo(() => {
    if (!regexPattern) {
      return { error: '', matches: [] as Array<{ index: number; text: string; groups: string[] }>, segments: [] as Array<{ text: string; match: boolean }> };
    }
    try {
      const safeFlags = regexFlags.includes('g') ? regexFlags : `${regexFlags}g`;
      const re = new RegExp(regexPattern, safeFlags);
      const matches: Array<{ index: number; text: string; groups: string[] }> = [];
      const segments: Array<{ text: string; match: boolean }> = [];
      let lastIdx = 0;
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = re.exec(regexSample)) !== null && guard < 200) {
        guard += 1;
        if (m.index > lastIdx) {
          segments.push({ text: regexSample.slice(lastIdx, m.index), match: false });
        }
        segments.push({ text: m[0], match: true });
        matches.push({
          index: m.index,
          text: m[0],
          groups: m.slice(1).map((g) => g ?? ''),
        });
        lastIdx = m.index + m[0].length;
        if (m[0].length === 0) {
          re.lastIndex += 1;
        }
      }
      if (lastIdx < regexSample.length) {
        segments.push({ text: regexSample.slice(lastIdx), match: false });
      }
      return { error: '', matches, segments };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Invalid regular expression.',
        matches: [],
        segments: [{ text: regexSample, match: false }],
      };
    }
  }, [regexPattern, regexFlags, regexSample]);

  const securityScore = inspectResult
    ? Object.values(inspectResult.securityHeaders).filter(Boolean).length
    : 0;

  return (
    <div className="space-y-6 pb-8">
      {!embedded && (
        <section className="rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-mono tracking-wider text-[#00F0FF]">
              BWD-XMD DEVELOPER &amp; SECURITY WORKBENCH · WWW.BWDOFICIALSITE.COM
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
              Live HTTP Security, JWT, Crypto &amp; Regex Lab
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Inspect live HTTP response headers and security posture, decode JWT claims offline, compute SHA-256/512 digests and keys via WebCrypto, and test regular expressions in real time.
            </p>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('commands')}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 shrink-0 cursor-pointer"
            >
              <Terminal className="w-4 h-4" />
              Open 560+ .Commands Terminal
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </section>
      )}

      {/* Workbench Mode Switcher */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[#040711] border border-[#00F0FF]/20">
        {[
          { id: 'headers' as const, label: 'HTTP Security Inspector', icon: Globe },
          { id: 'jwt' as const, label: 'JWT Token Decoder', icon: KeyRound },
          { id: 'crypto' as const, label: 'Crypto & Hash Lab', icon: Hash },
          { id: 'regex' as const, label: 'Live Regex Engine', icon: Code2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                  : 'text-slate-300 hover:text-white hover:bg-[#090F22]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SSRF-Safe Live HTTP Security & Header Inspector */}
      {activeTab === 'headers' && (
        <section className="rounded-2xl border border-[#00F0FF]/25 bg-[#090F22]/90 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                HTTP Response &amp; Security Header Inspector
              </h2>
              <p className="text-xs text-slate-400">
                Server-probed HEAD request with strict private-network protection. Audits HSTS, CSP, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 shrink-0">
              <Lock className="w-3.5 h-3.5" />
              SSRF-Protected Probe
            </span>
          </div>

          <form onSubmit={(e) => void handleInspectHeaders(e)} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="url"
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://example.com"
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#040711] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-[#00F0FF]"
            />
            <button
              type="submit"
              disabled={inspecting}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${inspecting ? 'animate-spin' : ''}`} />
              {inspecting ? 'Probing...' : 'Inspect Headers'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Quick Targets:</span>
            {['https://api.github.com', 'https://cloudflare.com', 'https://www.google.com', 'https://www.wikipedia.org'].map(
              (preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => void handleInspectHeaders(undefined, preset)}
                  className="px-3 py-1.5 rounded-lg bg-[#040711] border border-white/10 font-mono text-xs text-[#00F0FF] hover:border-[#00F0FF]/50 cursor-pointer"
                >
                  {preset.replace('https://', '')}
                </button>
              ),
            )}
          </div>

          {inspectError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{inspectError}</span>
            </div>
          )}

          {inspectResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#040711] border border-white/10">
                  <p className="text-slate-400">HTTP Status</p>
                  <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                    {inspectResult.statusCode} {inspectResult.statusText}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#040711] border border-white/10">
                  <p className="text-slate-400">Latency</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#00F0FF] tabular-nums">
                    {inspectResult.latencyMs} ms
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#040711] border border-white/10">
                  <p className="text-slate-400">Transport</p>
                  <p
                    className={`mt-1 font-mono text-lg font-bold ${
                      inspectResult.https ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {inspectResult.https ? 'HTTPS / TLS' : 'Plain HTTP'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#040711] border border-white/10">
                  <p className="text-slate-400">Security Score</p>
                  <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                    {securityScore} / 5
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-5 gap-2 text-xs">
                {[
                  { label: 'HSTS', ok: inspectResult.securityHeaders.hsts },
                  { label: 'CSP', ok: inspectResult.securityHeaders.csp },
                  { label: 'X-Content-Type', ok: inspectResult.securityHeaders.xContentTypeOptions },
                  { label: 'X-Frame-Options', ok: inspectResult.securityHeaders.xFrameOptions },
                  { label: 'Referrer-Policy', ok: inspectResult.securityHeaders.referrerPolicy },
                ].map((h) => (
                  <div
                    key={h.label}
                    className={`p-3 rounded-xl border flex items-center justify-between ${
                      h.ok
                        ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
                        : 'bg-[#040711] border-white/10 text-slate-400'
                    }`}
                  >
                    <span className="font-mono font-semibold">{h.label}</span>
                    {h.ok ? <ShieldCheck className="w-4 h-4 text-emerald-400" /> : <span>—</span>}
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-[#040711] border border-white/10 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-300">
                    Raw Response Headers ({Object.keys(inspectResult.headers).length})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('headers-json', JSON.stringify(inspectResult.headers, null, 2))}
                    className="inline-flex items-center gap-1.5 text-[#00F0FF] hover:underline cursor-pointer"
                  >
                    {copiedId === 'headers-json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'headers-json' ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>
                <div className="divide-y divide-white/5 max-h-72 overflow-y-auto text-xs font-mono">
                  {Object.entries(inspectResult.headers)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([k, v]) => (
                      <div key={k} className="px-4 py-2 grid sm:grid-cols-12 gap-2">
                        <span className="sm:col-span-4 text-[#00F0FF] break-all">{k}</span>
                        <span className="sm:col-span-8 text-slate-200 break-all">{v}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Client-Side JWT Token Inspector */}
      {activeTab === 'jwt' && (
        <section className="rounded-2xl border border-[#00F0FF]/25 bg-[#090F22]/90 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">JWT Header &amp; Payload Inspector</h2>
              <p className="text-xs text-slate-400">
                100% client-side UTF-8 Base64Url decoding. Tokens never leave your browser.
              </p>
            </div>
            <button
              type="button"
              onClick={loadSampleJwt}
              className="px-3.5 py-2 rounded-xl bg-[#040711] border border-[#00F0FF]/30 text-xs font-medium text-[#00F0FF] hover:bg-[#00F0FF]/10 cursor-pointer"
            >
              Load Sample Token
            </button>
          </div>

          <textarea
            rows={3}
            value={jwtInput}
            onChange={(e) => setJwtInput(e.target.value)}
            placeholder="Paste any JWT token (eyJhbGciOi...) to inspect header, payload claims, and expiry timestamps..."
            className="w-full px-4 py-3 rounded-xl bg-[#040711] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-[#00F0FF]"
          />

          {parsedJwt && 'error' in parsedJwt && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200">
              {parsedJwt.error}
            </div>
          )}

          {parsedJwt && !('error' in parsedJwt) && (
            <div className="space-y-4">
              {(parsedJwt.iatIso || parsedJwt.expIso) && (
                <div className="flex flex-wrap gap-3 text-xs font-mono">
                  {parsedJwt.iatIso && (
                    <div className="px-3 py-2 rounded-xl bg-[#040711] border border-white/10 text-slate-300">
                      Issued (iat): <span className="text-white">{parsedJwt.iatIso}</span>
                    </div>
                  )}
                  {parsedJwt.expIso && (
                    <div
                      className={`px-3 py-2 rounded-xl border ${
                        parsedJwt.expired
                          ? 'bg-rose-500/10 border-rose-400/35 text-rose-300'
                          : 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300'
                      }`}
                    >
                      Expires (exp): {parsedJwt.expIso} ({parsedJwt.expired ? 'EXPIRED' : 'ACTIVE'})
                    </div>
                  )}
                </div>
              )}

              <div className="grid md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#040711] border border-white/10 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#00F0FF]">HEADER</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('jwt-hdr', parsedJwt.headerJson)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedId === 'jwt-hdr' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="font-mono text-xs text-slate-200 whitespace-pre-wrap break-all">
                    {parsedJwt.headerJson}
                  </pre>
                </div>

                <div className="rounded-xl bg-[#040711] border border-white/10 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#8B5CF6]">PAYLOAD CLAIMS</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('jwt-pay', parsedJwt.payloadJson)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedId === 'jwt-pay' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="font-mono text-xs text-slate-200 whitespace-pre-wrap break-all">
                    {parsedJwt.payloadJson}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: WebCrypto Hash, Encoding & Key Generator */}
      {activeTab === 'crypto' && (
        <section className="rounded-2xl border border-[#00F0FF]/25 bg-[#090F22]/90 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                WebCrypto Hash, Encoding &amp; Secret Key Generator
              </h2>
              <p className="text-xs text-slate-400">
                Hardware-backed browser cryptography via <span className="font-mono">crypto.subtle</span> and <span className="font-mono">crypto.getRandomValues</span>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void computeCryptoAll()}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 cursor-pointer"
              >
                Compute Digests &amp; Encodings
              </button>
              <button
                type="button"
                onClick={generateKeys}
                className="px-4 py-2 rounded-xl bg-[#040711] border border-[#00F0FF]/35 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/10 cursor-pointer"
              >
                Generate 256-Bit Keys
              </button>
            </div>
          </div>

          <textarea
            rows={3}
            value={cryptoInput}
            onChange={(e) => setCryptoInput(e.target.value)}
            placeholder="Enter plaintext or Base64 string..."
            className="w-full px-4 py-3 rounded-xl bg-[#040711] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-[#00F0FF]"
          />

          {hashError && <p className="text-xs text-rose-400">{hashError}</p>}

          {Object.keys(hashes).length > 0 && (
            <div className="grid gap-2.5 text-xs font-mono">
              {[...Object.entries(hashes), ['BASE64_DECODE', b64Decoded]].map(([label, val]) => (
                <div
                  key={label}
                  className="p-3 rounded-xl bg-[#040711] border border-white/10 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[#00F0FF] font-semibold mb-0.5">{label}</p>
                    <p className="text-slate-200 break-all">{val}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(`hash-${label}`, val)}
                    className="p-1.5 rounded-lg bg-white/5 text-slate-300 hover:text-white shrink-0 cursor-pointer"
                  >
                    {copiedId === `hash-${label}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </div>
          )}

          {randomSecrets.uuid && (
            <div className="rounded-xl bg-[#040711] border border-[#8B5CF6]/35 p-4 space-y-2.5 text-xs font-mono">
              <p className="text-[#8B5CF6] font-semibold">CRYPTOGRAPHICALLY RANDOM KEYS</p>
              {[
                { label: 'UUID v4', val: randomSecrets.uuid },
                { label: '256-bit Hex', val: randomSecrets.hex32 },
                { label: '256-bit Base64', val: randomSecrets.b64Key },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-slate-400 mr-2">{item.label}:</span>
                    <span className="text-white break-all">{item.val}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.label, item.val)}
                    className="text-[#00F0FF] hover:underline shrink-0 cursor-pointer"
                  >
                    {copiedId === item.label ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Live Regex Tester */}
      {activeTab === 'regex' && (
        <section className="rounded-2xl border border-[#00F0FF]/25 bg-[#090F22]/90 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Live Regular Expression Engine</h2>
              <p className="text-xs text-slate-400">
                Real-time pattern matching, capture group extraction, and developer security presets.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { label: 'Email', pat: '\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b' },
                { label: 'IPv4', pat: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b' },
                { label: 'Domain/URL', pat: '(?:https?:\\/\\/|www\\.)[A-Za-z0-9.-]+\\.[A-Za-z]{2,}' },
                { label: 'E.164 Phone', pat: '\\+[1-9]\\d{7,14}' },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setRegexPattern(p.pat)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#040711] border border-white/10 text-xs text-[#00F0FF] hover:border-[#00F0FF]/50 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-12 gap-3">
            <input
              value={regexPattern}
              onChange={(e) => setRegexPattern(e.target.value)}
              placeholder="Regular expression pattern..."
              aria-label="Regex pattern"
              className="sm:col-span-9 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#040711] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-[#00F0FF]"
            />
            <input
              value={regexFlags}
              onChange={(e) => setRegexFlags(e.target.value.replace(/[^gimsuyd]/g, ''))}
              placeholder="Flags (gim)"
              aria-label="Regex flags"
              className="sm:col-span-3 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#040711] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-[#00F0FF]"
            />
          </div>

          <textarea
            rows={3}
            value={regexSample}
            onChange={(e) => setRegexSample(e.target.value)}
            placeholder="Sample text to scan..."
            className="w-full px-4 py-3 rounded-xl bg-[#040711] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-[#00F0FF]"
          />

          {regexEval.error ? (
            <p className="text-xs text-rose-400 font-mono">{regexEval.error}</p>
          ) : (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#040711] border border-white/10 font-mono text-xs text-slate-200 leading-relaxed break-all">
                {regexEval.segments.map((seg, idx) =>
                  seg.match ? (
                    <mark
                      key={idx}
                      className="bg-[#00F0FF]/25 text-[#00F0FF] px-1 rounded border border-[#00F0FF]/40"
                    >
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={idx}>{seg.text}</span>
                  ),
                )}
              </div>

              <p className="text-xs font-mono text-slate-400 tabular-nums">
                {regexEval.matches.length} match{regexEval.matches.length === 1 ? '' : 'es'} detected
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
