import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { validateSafeExternalUrl } from './ssrfGuard.ts';
import { searchInternetArchive } from './catalogService.ts';
import { generateAiResponse } from './aiService.ts';
import { getWhatsAppConfigStatus } from './whatsappService.ts';
import { getMpesaConfigStatus } from './mpesa.ts';
import { recordServerLog } from './activityLog.ts';
import { buildExpandedCommands } from './commandExpansion.ts';

export const COMMAND_CATEGORIES = [
  'General',
  'AI',
  'Downloads',
  'Media',
  'Group Management',
  'Administration',
  'Stickers',
  'Images',
  'Video',
  'Audio',
  'Search',
  'Utilities',
  'Productivity',
  'Games',
  'Information',
  'Developer Tools',
  'Security',
  'Automation',
  'Education',
  'Entertainment',
] as const;

export type CommandCategory = (typeof COMMAND_CATEGORIES)[number];

export const CATEGORY_EMOJI_MAP: Record<CommandCategory, string> = {
  General: '⚡',
  AI: '🧠',
  Downloads: '📥',
  Media: '🎬',
  'Group Management': '👥',
  Administration: '🛡️',
  Stickers: '🎭',
  Images: '🖼️',
  Video: '📹',
  Audio: '🎵',
  Search: '🔍',
  Utilities: '🧰',
  Productivity: '📋',
  Games: '🎮',
  Information: 'ℹ️',
  'Developer Tools': '💻',
  Security: '🔒',
  Automation: '⚙️',
  Education: '🎓',
  Entertainment: '📺',
};

export type CommandStatus = 'working' | 'requires_config' | 'in_development' | 'unsupported' | 'blocked_unlinked';
export type CommandPermission = 'public' | 'subscribers' | 'admin';

export interface CommandExecutionContext {
  uid?: string;
  phoneNumber?: string;
  isAdmin: boolean;
  isSubscriber: boolean;
  isLinked?: boolean;
  requireLinked?: boolean;
}

export interface CommandResult {
  ok: boolean;
  blocked?: boolean;
  command: string;
  status: CommandStatus;
  output: string;
  data?: Record<string, unknown>;
}

export interface BotCommandDefinition {
  id: string;
  name: string;
  emoji: string;
  aliases: string[];
  category: CommandCategory;
  description: string;
  usage: string;
  example: string;
  permission: CommandPermission;
  status: CommandStatus;
  requiresEnv?: string[];
  handler?: (args: string, ctx: CommandExecutionContext) => Promise<CommandResult>;
}

const HTTP_STATUS_MAP: Record<number, string> = {
  200: 'OK — Request succeeded',
  201: 'Created — Resource created',
  204: 'No Content — Success with empty body',
  301: 'Moved Permanently — Canonical redirect',
  302: 'Found — Temporary redirect',
  400: 'Bad Request — Invalid payload or syntax',
  401: 'Unauthorized — Missing or invalid authentication',
  403: 'Forbidden — Authenticated but lacks permission',
  404: 'Not Found — Resource does not exist',
  409: 'Conflict — State conflict or duplicate resource',
  429: 'Too Many Requests — Rate limit exceeded',
  500: 'Internal Server Error — Unexpected server failure',
  502: 'Bad Gateway — Upstream provider error',
  503: 'Service Unavailable — Missing config or temporary downtime',
};

// Safe recursive-descent math evaluator (numbers, + - * / % ^ ( ))
function safeEvaluateMath(expr: string): number {
  const cleaned = expr.replace(/\s+/g, '');
  if (!/^[0-9+\-*/%^().]+$/.test(cleaned) || cleaned.length > 100) {
    throw new Error('Only numbers and +, -, *, /, %, ^, ( ) are supported.');
  }
  let pos = 0;

  function parseExpr(): number {
    let val = parseTerm();
    while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
      const op = cleaned[pos++];
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (pos < cleaned.length && (cleaned[pos] === '*' || cleaned[pos] === '/' || cleaned[pos] === '%')) {
      const op = cleaned[pos++];
      const right = parsePower();
      if ((op === '/' || op === '%') && right === 0) {
        throw new Error('Division by zero is not allowed.');
      }
      val = op === '*' ? val * right : op === '/' ? val / right : val % right;
    }
    return val;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (pos < cleaned.length && cleaned[pos] === '^') {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (cleaned[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    if (cleaned[pos] === '+') {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (cleaned[pos] === '(') {
      pos++;
      const inner = parseExpr();
      if (cleaned[pos] !== ')') throw new Error('Mismatched parentheses.');
      pos++;
      return inner;
    }
    const start = pos;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) {
      pos++;
    }
    if (start === pos) throw new Error('Unexpected character in expression.');
    const num = Number(cleaned.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number.');
    return num;
  }

  const result = parseExpr();
  if (pos !== cleaned.length) {
    throw new Error('Invalid expression syntax.');
  }
  return result;
}

function analyzePasswordStrength(candidate: string): { score: number; label: string; notes: string[] } {
  const notes: string[] = [];
  let score = 0;
  if (candidate.length >= 12) score += 2;
  else if (candidate.length >= 8) score += 1;
  else notes.push('Use at least 12 characters');
  if (/[a-z]/.test(candidate)) score += 1;
  else notes.push('Add lowercase letters');
  if (/[A-Z]/.test(candidate)) score += 1;
  else notes.push('Add uppercase letters');
  if (/\d/.test(candidate)) score += 1;
  else notes.push('Add digits');
  if (/[^a-zA-Z0-9]/.test(candidate)) score += 1;
  else notes.push('Add symbols');

  const label = score >= 6 ? 'Strong' : score >= 4 ? 'Moderate' : 'Weak';
  return { score, label, notes };
}

class CommandRegistry {
  private readonly commands = new Map<string, BotCommandDefinition>();
  private readonly aliasMap = new Map<string, string>();

  register(def: BotCommandDefinition) {
    const normalized = def.name.toLowerCase();
    this.commands.set(normalized, def);
    this.aliasMap.set(normalized, normalized);
    for (const alias of def.aliases) {
      this.aliasMap.set(alias.toLowerCase(), normalized);
    }
  }

  registerMany(defs: BotCommandDefinition[]) {
    for (const d of defs) this.register(d);
  }

  list(): Omit<BotCommandDefinition, 'handler'>[] {
    return Array.from(this.commands.values()).map(({ handler: _h, ...meta }) => meta);
  }

  get(nameOrAlias: string): BotCommandDefinition | undefined {
    const clean = nameOrAlias.trim().replace(/^[./!]/, '').toLowerCase();
    const key = this.aliasMap.get(clean);
    return key ? this.commands.get(key) : undefined;
  }

  stats() {
    const all = Array.from(this.commands.values());
    const byCategory: Record<string, { total: number; working: number; requiresConfig: number }> = {};
    for (const cat of COMMAND_CATEGORIES) {
      byCategory[cat] = { total: 0, working: 0, requiresConfig: 0 };
    }
    let working = 0;
    let requiresConfig = 0;
    let inDevelopment = 0;
    let unsupported = 0;

    for (const cmd of all) {
      if (cmd.status === 'working') working += 1;
      else if (cmd.status === 'requires_config') requiresConfig += 1;
      else if (cmd.status === 'in_development') inDevelopment += 1;
      else unsupported += 1;

      if (!byCategory[cmd.category]) {
        byCategory[cmd.category] = { total: 0, working: 0, requiresConfig: 0 };
      }
      byCategory[cmd.category].total += 1;
      if (cmd.status === 'working') byCategory[cmd.category].working += 1;
      if (cmd.status === 'requires_config') byCategory[cmd.category].requiresConfig += 1;
    }

    return {
      totalRegistered: all.length,
      workingCount: working,
      requiresConfigCount: requiresConfig,
      inDevelopmentCount: inDevelopment,
      unsupportedCount: unsupported,
      categoriesCount: COMMAND_CATEGORIES.length,
      total: all.length,
      working,
      requiresConfig,
      categories: COMMAND_CATEGORIES.length,
      byCategory,
    };
  }

  async execute(rawCommand: string, args: string, ctx: CommandExecutionContext): Promise<CommandResult> {
    const cleanCmd = rawCommand.trim().replace(/^[./!]/, '');
    if (ctx.requireLinked && !ctx.isAdmin && !ctx.isLinked) {
      recordServerLog('warn', 'whatsapp-gate', `Blocked unlinked user command .${cleanCmd}`);
      return {
        ok: false,
        blocked: true,
        command: cleanCmd,
        status: 'blocked_unlinked',
        output: 'Access Blocked: Only users linked to BWD-XMD V2.0 can command the WhatsApp bot. Please link your device or session first.',
      };
    }

    const def = this.get(rawCommand);
    if (!def) {
      return {
        ok: false,
        command: cleanCmd,
        status: 'unsupported',
        output: `Unknown command ".${cleanCmd}". Run .help to list available commands.`,
      };
    }

    if (def.permission === 'admin' && !ctx.isAdmin) {
      return {
        ok: false,
        command: def.name,
        status: def.status,
        output: `Permission denied: .${def.name} requires administrator access.`,
      };
    }

    if (def.permission === 'subscribers' && !ctx.isSubscriber && !ctx.isAdmin) {
      return {
        ok: false,
        command: def.name,
        status: def.status,
        output: `Subscriber pass required for .${def.name}. Unlock access or activate your 3-day free trial.`,
      };
    }

    if (def.status !== 'working' || !def.handler) {
      const envHint = def.requiresEnv?.length
        ? ` Required configuration: ${def.requiresEnv.join(', ')}.`
        : '';
      return {
        ok: false,
        command: def.name,
        status: def.status,
        output: `Command .${def.name} is marked "${def.status.replace(/_/g, ' ')}".${envHint}`,
      };
    }

    try {
      const res = await def.handler(args.trim(), ctx);
      recordServerLog('info', 'command-engine', `Executed .${def.name} (${res.ok ? 'ok' : 'error'})`);
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Command execution failed.';
      recordServerLog('error', 'command-engine', `.${def.name} failed: ${msg}`);
      return {
        ok: false,
        command: def.name,
        status: def.status,
        output: msg,
      };
    }
  }
}

export const commandRegistry = new CommandRegistry();

// Register real working commands across all 20 categories
commandRegistry.registerMany([
  // 1. General
  {
    id: 'cmd-help',
    name: 'help',
    emoji: '📖',
    aliases: ['menu', 'commands', 'list'],
    category: 'General',
    description: 'Lists BWD-XMD V2.0 command categories and total active handlers.',
    usage: '.help [category]',
    example: '.help AI',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const s = commandRegistry.stats();
      if (args) {
        const matches = commandRegistry
          .list()
          .filter((c) => c.category.toLowerCase() === args.toLowerCase());
        if (matches.length === 0) {
          return { ok: false, command: 'help', status: 'working', output: `No category named "${args}".` };
        }
        return {
          ok: true,
          command: 'help',
          status: 'working',
          output: `${args} (${matches.length} commands):\n` + matches.map((m) => `.${m.name} — ${m.description}`).join('\n'),
        };
      }
      return {
        ok: true,
        command: 'help',
        status: 'working',
        output: `BWD-XMD V2.0 Command Registry: ${s.workingCount} live commands across ${s.categoriesCount} categories (${s.totalRegistered} total registered). Use .help <category> to filter.`,
        data: s,
      };
    },
  },
  {
    id: 'cmd-ping',
    name: 'ping',
    emoji: '🏓',
    aliases: ['latency', 'alive'],
    category: 'General',
    description: 'Checks server responsiveness and uptime.',
    usage: '.ping',
    example: '.ping',
    permission: 'public',
    status: 'working',
    handler: async () => ({
      ok: true,
      command: 'ping',
      status: 'working',
      output: `BWD-XMD V2.0 server online · Uptime ${Math.round(process.uptime())}s · Timestamp ${new Date().toISOString()}`,
    }),
  },
  {
    id: 'cmd-about',
    name: 'about',
    emoji: 'ℹ️',
    aliases: ['owner', 'info-bot'],
    category: 'General',
    description: 'Displays official BWD-XMD V2.0 ownership and ecosystem links.',
    usage: '.about',
    example: '.about',
    permission: 'public',
    status: 'working',
    handler: async () => ({
      ok: true,
      command: 'about',
      status: 'working',
      output:
        'BWD-XMD V2.0 · Developer: GEORGE BUSH · WhatsApp: 0768832979 (+254768832979) · Gmail: bushgeorge477@gmail.com · Public bot route: /bot.',
    }),
  },
  {
    id: 'cmd-uptime',
    name: 'uptime',
    emoji: '⏱️',
    aliases: ['runtime'],
    category: 'General',
    description: 'Reports exact Node.js backend uptime in hours, minutes, and seconds.',
    usage: '.uptime',
    example: '.uptime',
    permission: 'public',
    status: 'working',
    handler: async () => {
      const sec = Math.floor(process.uptime());
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      return {
        ok: true,
        command: 'uptime',
        status: 'working',
        output: `System uptime: ${h}h ${m}m ${s}s`,
      };
    },
  },

  // 2. AI (BUSH BRAIN)
  {
    id: 'cmd-ai',
    name: 'ai',
    emoji: '🤖',
    aliases: ['bushbrain', 'ask'],
    category: 'AI',
    description: 'Queries BUSH BRAIN AI for reasoning, Q&A, and problem solving.',
    usage: '.ai <prompt>',
    example: '.ai Explain REST vs GraphQL briefly',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .ai <prompt>');
      const res = await generateAiResponse({
        prompt: args,
        systemInstruction: 'You are BUSH BRAIN inside BWD-XMD V2.0. Answer concisely and accurately.',
      });
      return { ok: true, command: 'ai', status: 'working', output: res.text, data: { model: res.model } };
    },
  },
  {
    id: 'cmd-coder',
    name: 'coder',
    emoji: '💻',
    aliases: ['code', 'devai'],
    category: 'AI',
    description: 'Delegates a coding or debugging task to BUSH BRAIN CODER.',
    usage: '.coder <task>',
    example: '.coder Write a TypeScript email validator function',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .coder <coding task>');
      const res = await generateAiResponse({
        prompt: args,
        systemInstruction: 'You are BUSH BRAIN CODER. Provide clean, production-grade, secure code and concise explanation.',
      });
      return { ok: true, command: 'coder', status: 'working', output: res.text };
    },
  },
  {
    id: 'cmd-research',
    name: 'research',
    emoji: '🔬',
    aliases: ['brief'],
    category: 'AI',
    description: 'Runs structured research synthesis via BUSH BRAIN RESEARCH.',
    usage: '.research <topic>',
    example: '.research M-Pesa Daraja webhook security best practices',
    permission: 'subscribers',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .research <topic>');
      const res = await generateAiResponse({
        prompt: args,
        systemInstruction: 'You are BUSH BRAIN RESEARCH. Provide structured research with key findings and caveats.',
      });
      return { ok: true, command: 'research', status: 'working', output: res.text };
    },
  },
  {
    id: 'cmd-summarize',
    name: 'summarize',
    emoji: '📝',
    aliases: ['tldr'],
    category: 'AI',
    description: 'Summarizes long passages into concise bullet points via BUSH BRAIN.',
    usage: '.summarize <text>',
    example: '.summarize Artificial intelligence systems require clear guardrails...',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .summarize <text>');
      const res = await generateAiResponse({
        prompt: `Summarize clearly in 3-5 concise bullets:\n\n${args}`,
      });
      return { ok: true, command: 'summarize', status: 'working', output: res.text };
    },
  },
  {
    id: 'cmd-translate',
    name: 'translate',
    emoji: '🌐',
    aliases: ['tr'],
    category: 'AI',
    description: 'Translates text into a target language (e.g. Swahili, French, English).',
    usage: '.translate <target_language> | <text>',
    example: '.translate Swahili | Welcome to our digital ecosystem',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const [lang, ...rest] = args.split('|');
      const text = rest.join('|').trim();
      if (!lang || !text) throw new Error('Usage: .translate <language> | <text>');
      const res = await generateAiResponse({
        prompt: `Translate the following text into ${lang.trim()} accurately, outputting only the translation and a brief note if needed:\n\n${text}`,
      });
      return { ok: true, command: 'translate', status: 'working', output: res.text };
    },
  },

  // 3. Downloads & 4. Media & 11. Search
  {
    id: 'cmd-archive-search',
    name: 'archive',
    emoji: '📦',
    aliases: ['dlsearch', 'mediasearch'],
    category: 'Downloads',
    description: 'Searches public-domain video, audio, and book items on Internet Archive.',
    usage: '.archive <query>',
    example: '.archive NASA Apollo documentary',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .archive <search query>');
      const items = await searchInternetArchive(args);
      if (items.length === 0) {
        return { ok: true, command: 'archive', status: 'working', output: `No public-domain results for "${args}".` };
      }
      return {
        ok: true,
        command: 'archive',
        status: 'working',
        output: items
          .slice(0, 5)
          .map((i, idx) => `${idx + 1}. ${i.title} (${i.mediaType}) — ${i.archiveUrl}`)
          .join('\n'),
        data: { count: items.length, items: items.slice(0, 5) },
      };
    },
  },
  {
    id: 'cmd-inspect-media',
    name: 'inspect',
    emoji: '🔎',
    aliases: ['fileinfo', 'head'],
    category: 'Media',
    description: 'Inspects a direct public media URL headers, content-type, and file size safely.',
    usage: '.inspect <https_url>',
    example: '.inspect https://archive.org/download/night_of_the_living_dead/night_of_the_living_dead_512kb.mp4',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .inspect <https_url>');
      const safeUrl = await validateSafeExternalUrl(args);
      const res = await fetch(safeUrl.toString(), { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(7000) });
      const ct = res.headers.get('content-type') || 'unknown';
      const cl = res.headers.get('content-length') || 'unknown';
      return {
        ok: res.ok,
        command: 'inspect',
        status: 'working',
        output: `HTTP ${res.status} · Content-Type: ${ct} · Content-Length: ${cl} bytes`,
      };
    },
  },
  {
    id: 'cmd-yt-bridge',
    name: 'ytmp4',
    emoji: '⬇️',
    aliases: ['ytmp3', 'tiktok', 'igdl'],
    category: 'Downloads',
    description: 'Third-party social platform download adapter (requires external bridge & rights authorization).',
    usage: '.ytmp4 <url>',
    example: '.ytmp4 https://...',
    permission: 'subscribers',
    status: 'requires_config',
    requiresEnv: ['WHATSAPP_BRIDGE_URL'],
  },

  // 5. Group Management & 6. Administration
  {
    id: 'cmd-group-rules',
    name: 'rules-template',
    emoji: '📜',
    aliases: ['grouprules'],
    category: 'Group Management',
    description: 'Generates clean WhatsApp community guidelines template for group admins.',
    usage: '.rules-template <group_name>',
    example: '.rules-template BWD-XMD Builders',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const name = args || 'BWD-XMD Community';
      return {
        ok: true,
        command: 'rules-template',
        status: 'working',
        output: `*${name} Guidelines*\n1. Keep discussions respectful and on-topic.\n2. No spam, unauthorized links, or scams.\n3. Use .help to see permitted bot commands.`,
      };
    },
  },
  {
    id: 'cmd-welcome-template',
    name: 'welcome-template',
    emoji: '👋',
    aliases: ['greet'],
    category: 'Group Management',
    description: 'Creates a formatted WhatsApp group welcome message.',
    usage: '.welcome-template <group_name>',
    example: '.welcome-template Tech Hub',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const name = args || 'BWD-XMD Hub';
      return {
        ok: true,
        command: 'welcome-template',
        status: 'working',
        output: `Welcome to *${name}* powered by BWD-XMD V2.0! Type .help for available commands.`,
      };
    },
  },
  {
    id: 'cmd-poll-template',
    name: 'poll-format',
    emoji: '📊',
    aliases: ['poll'],
    category: 'Group Management',
    description: 'Formats a structured poll payload for WhatsApp group voting.',
    usage: '.poll-format Question | Option A | Option B',
    example: '.poll-format Next meetup day? | Friday | Saturday',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const parts = args.split('|').map((s) => s.trim()).filter(Boolean);
      if (parts.length < 3) throw new Error('Usage: .poll-format Question | Option 1 | Option 2');
      const [q, ...opts] = parts;
      return {
        ok: true,
        command: 'poll-format',
        status: 'working',
        output: `Poll: ${q}\n` + opts.map((o, i) => `${i + 1}. ${o}`).join('\n'),
      };
    },
  },
  {
    id: 'cmd-group-moderation-bridge',
    name: 'kick',
    emoji: '👢',
    aliases: ['promote', 'demote', 'tagall', 'antilink'],
    category: 'Group Management',
    description: 'Live WhatsApp group moderation actions (requires connected WhatsApp Bridge socket).',
    usage: '.kick <@user>',
    example: '.kick @member',
    permission: 'admin',
    status: 'requires_config',
    requiresEnv: ['WHATSAPP_BRIDGE_URL'],
  },
  {
    id: 'cmd-admin-health',
    name: 'syshealth',
    emoji: '🩺',
    aliases: ['diagnostics'],
    category: 'Administration',
    description: 'Reports real-time WhatsApp, M-Pesa, and BUSH BRAIN configuration status.',
    usage: '.syshealth',
    example: '.syshealth',
    permission: 'admin',
    status: 'working',
    handler: async () => {
      const wa = getWhatsAppConfigStatus();
      const mpesa = getMpesaConfigStatus();
      return {
        ok: true,
        command: 'syshealth',
        status: 'working',
        output: `WhatsApp Bridge: ${wa.bridgeConfigured ? 'Configured' : 'Unconfigured'} | Cloud API: ${wa.cloudApiConfigured ? 'Configured' : 'Unconfigured'} | M-Pesa (${mpesa.env}): ${mpesa.configured ? 'Configured' : 'Unconfigured'} | Gemini: ${process.env.GEMINI_API_KEY ? 'Configured' : 'Missing'}`,
      };
    },
  },
  {
    id: 'cmd-broadcast-template',
    name: 'announce-draft',
    emoji: '📢',
    aliases: ['broadcast'],
    category: 'Administration',
    description: 'Formats an official BWD-XMD platform announcement header.',
    usage: '.announce-draft <headline>',
    example: '.announce-draft Scheduled Upgrade Complete',
    permission: 'admin',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .announce-draft <headline>');
      return {
        ok: true,
        command: 'announce-draft',
        status: 'working',
        output: `[BWD-XMD OFFICIAL NOTICE]\n${args}\nIssued: ${new Date().toISOString().slice(0, 10)} · Powered by Bush`,
      };
    },
  },

  // 7. Stickers, 8. Images, 9. Video, 10. Audio
  {
    id: 'cmd-qr-generate',
    name: 'qrcode',
    emoji: '📱',
    aliases: ['qr'],
    category: 'Images',
    description: 'Generates a real QR code PNG Data URL for any text or URL.',
    usage: '.qrcode <text_or_url>',
    example: '.qrcode https://www.bwdoficialsite.com/bot',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .qrcode <text or url>');
      const dataUrl = await QRCode.toDataURL(args.slice(0, 500), { width: 220, margin: 1 });
      return {
        ok: true,
        command: 'qrcode',
        status: 'working',
        output: `Generated QR code for "${args.slice(0, 60)}" (PNG data URL ready, ${dataUrl.length} chars).`,
        data: { qrDataUrl: dataUrl },
      };
    },
  },
  {
    id: 'cmd-svg-badge',
    name: 'color',
    emoji: '🎨',
    aliases: ['hex', 'palette'],
    category: 'Images',
    description: 'Validates a hex color and returns RGB / HSL values.',
    usage: '.color <#hex>',
    example: '.color #00E5FF',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const m = args.trim().match(/^#?([0-9a-fA-F]{6})$/);
      if (!m) throw new Error('Provide a 6-digit hex color such as #00E5FF.');
      const hex = m[1].toUpperCase();
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return {
        ok: true,
        command: 'color',
        status: 'working',
        output: `#${hex} -> rgb(${r}, ${g}, ${b})`,
      };
    },
  },
  {
    id: 'cmd-sticker-bridge',
    name: 'sticker',
    emoji: '🎭',
    aliases: ['s', 'toimg'],
    category: 'Stickers',
    description: 'Converts WhatsApp media into WebP stickers via WhatsApp Bridge media worker.',
    usage: '.sticker (reply to image/video in WhatsApp)',
    example: '.sticker',
    permission: 'public',
    status: 'requires_config',
    requiresEnv: ['WHATSAPP_BRIDGE_URL'],
  },
  {
    id: 'cmd-video-probe',
    name: 'video-check',
    emoji: '📹',
    aliases: ['streamcheck'],
    category: 'Video',
    description: 'Checks if a direct MP4/WebM/HLS URL responds live and reports MIME type.',
    usage: '.video-check <https_url>',
    example: '.video-check https://archive.org/download/night_of_the_living_dead/night_of_the_living_dead_512kb.mp4',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .video-check <url>');
      const safe = await validateSafeExternalUrl(args);
      const res = await fetch(safe.toString(), { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(7000) });
      const ct = res.headers.get('content-type') || '';
      return {
        ok: res.ok,
        command: 'video-check',
        status: 'working',
        output: `Stream status: HTTP ${res.status} · Content-Type: ${ct || 'unknown'}`,
      };
    },
  },
  {
    id: 'cmd-audio-bpm',
    name: 'audio-bpm',
    emoji: '🎵',
    aliases: ['tempo', 'ms-per-beat'],
    category: 'Audio',
    description: 'Calculates milliseconds per beat and bar durations for a given BPM.',
    usage: '.audio-bpm <bpm>',
    example: '.audio-bpm 120',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const bpm = Number(args);
      if (!Number.isFinite(bpm) || bpm < 20 || bpm > 400) throw new Error('Provide a BPM between 20 and 400.');
      const quarterMs = (60000 / bpm).toFixed(2);
      const eighthMs = (30000 / bpm).toFixed(2);
      const barMs = (240000 / bpm).toFixed(2);
      return {
        ok: true,
        command: 'audio-bpm',
        status: 'working',
        output: `${bpm} BPM · 1/4 note: ${quarterMs}ms · 1/8 note: ${eighthMs}ms · 4/4 bar: ${barMs}ms`,
      };
    },
  },

  // 11. Search
  {
    id: 'cmd-wiki-brief',
    name: 'define',
    emoji: '🔍',
    aliases: ['explain', 'lookup'],
    category: 'Search',
    description: 'Generates a clear factual definition or technical summary using BUSH BRAIN.',
    usage: '.define <term>',
    example: '.define Zero Trust Architecture',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .define <term>');
      const res = await generateAiResponse({
        prompt: `Provide a concise, factual definition and practical example for: ${args}`,
      });
      return { ok: true, command: 'define', status: 'working', output: res.text };
    },
  },

  // 12. Utilities
  {
    id: 'cmd-math',
    name: 'math',
    emoji: '🧮',
    aliases: ['calc', 'eval'],
    category: 'Utilities',
    description: 'Safely evaluates mathematical expressions without arbitrary code execution.',
    usage: '.math <expression>',
    example: '.math (150 * 4) + (2500 / 5)',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .math <expression>');
      const value = safeEvaluateMath(args);
      return { ok: true, command: 'math', status: 'working', output: `${args} = ${value}` };
    },
  },
  {
    id: 'cmd-units',
    name: 'units',
    emoji: '📏',
    aliases: ['convert'],
    category: 'Utilities',
    description: 'Converts common units (km<->mi, kg<->lb, c<->f).',
    usage: '.units <value> <from> to <to>',
    example: '.units 100 km to mi',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const m = args.trim().match(/^(-?\d+(?:\.\d+)?)\s*([a-zA-Z]+)\s+to\s+([a-zA-Z]+)$/i);
      if (!m) throw new Error('Usage: .units <value> <km|mi|kg|lb|c|f> to <unit>');
      const val = Number(m[1]);
      const from = m[2].toLowerCase();
      const to = m[3].toLowerCase();
      let out: number;
      if (from === 'km' && to === 'mi') out = val * 0.621371;
      else if (from === 'mi' && to === 'km') out = val / 0.621371;
      else if (from === 'kg' && to === 'lb') out = val * 2.20462;
      else if (from === 'lb' && to === 'kg') out = val / 2.20462;
      else if (from === 'c' && to === 'f') out = (val * 9) / 5 + 32;
      else if (from === 'f' && to === 'c') out = ((val - 32) * 5) / 9;
      else throw new Error(`Unsupported conversion: ${from} -> ${to}`);
      return { ok: true, command: 'units', status: 'working', output: `${val} ${from} = ${out.toFixed(3)} ${to}` };
    },
  },
  {
    id: 'cmd-timezone',
    name: 'time',
    emoji: '🕒',
    aliases: ['tz', 'clock'],
    category: 'Utilities',
    description: 'Displays current UTC and East Africa Time (EAT / Nairobi).',
    usage: '.time [IANA_timezone]',
    example: '.time Africa/Nairobi',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const tz = args || 'Africa/Nairobi';
      const formatted = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        dateStyle: 'medium',
        timeStyle: 'long',
      }).format(new Date());
      return { ok: true, command: 'time', status: 'working', output: `${tz}: ${formatted}` };
    },
  },
  {
    id: 'cmd-wordcount',
    name: 'wordcount',
    emoji: '🔢',
    aliases: ['wc', 'count'],
    category: 'Utilities',
    description: 'Counts characters, words, lines, and estimated reading time.',
    usage: '.wordcount <text>',
    example: '.wordcount BWD-XMD ecosystem connects AI, bots, and live TV.',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .wordcount <text>');
      const words = args.trim().split(/\s+/).filter(Boolean).length;
      const chars = args.length;
      const readSec = Math.max(1, Math.ceil((words / 200) * 60));
      return { ok: true, command: 'wordcount', status: 'working', output: `Words: ${words} · Characters: ${chars} · Est. read: ${readSec}s` };
    },
  },
  {
    id: 'cmd-slugify',
    name: 'slugify',
    emoji: '🔗',
    aliases: ['slug'],
    category: 'Utilities',
    description: 'Converts text into a clean URL-safe slug.',
    usage: '.slugify <text>',
    example: '.slugify BWD-XMD Official Bot V2.0',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .slugify <text>');
      const slug = args.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      return { ok: true, command: 'slugify', status: 'working', output: slug };
    },
  },
  {
    id: 'cmd-case',
    name: 'case',
    emoji: '🔠',
    aliases: ['upper', 'lower'],
    category: 'Utilities',
    description: 'Transforms text casing (upper, lower, title).',
    usage: '.case <upper|lower|title> | <text>',
    example: '.case title | bwd-xmd bush brain',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const [mode, ...rest] = args.split('|');
      const text = rest.join('|').trim();
      if (!mode || !text) throw new Error('Usage: .case <upper|lower|title> | <text>');
      const m = mode.trim().toLowerCase();
      const out =
        m === 'upper'
          ? text.toUpperCase()
          : m === 'lower'
            ? text.toLowerCase()
            : text.replace(/\b\w/g, (ch) => ch.toUpperCase());
      return { ok: true, command: 'case', status: 'working', output: out };
    },
  },

  // 13. Productivity
  {
    id: 'cmd-pomodoro',
    name: 'pomodoro',
    emoji: '🍅',
    aliases: ['focus-plan'],
    category: 'Productivity',
    description: 'Generates a structured 25/5 focus sprint timetable.',
    usage: '.pomodoro <sessions>',
    example: '.pomodoro 4',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const count = Math.min(8, Math.max(1, Number(args) || 4));
      const lines = Array.from({ length: count }, (_, i) => `Session ${i + 1}: 25m deep work + ${i === count - 1 ? '15m long break' : '5m break'}`);
      return { ok: true, command: 'pomodoro', status: 'working', output: lines.join('\n') };
    },
  },
  {
    id: 'cmd-todo-template',
    name: 'checklist',
    emoji: '✅',
    aliases: ['sprint'],
    category: 'Productivity',
    description: 'Creates a prioritized task checklist from comma-separated items.',
    usage: '.checklist item1, item2, item3',
    example: '.checklist Deploy rules, Verify bots, Test TV player',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const items = args.split(',').map((s) => s.trim()).filter(Boolean);
      if (items.length === 0) throw new Error('Usage: .checklist item1, item2, item3');
      return {
        ok: true,
        command: 'checklist',
        status: 'working',
        output: items.map((item, i) => `[ ] ${i + 1}. ${item}`).join('\n'),
      };
    },
  },

  // 14. Games
  {
    id: 'cmd-dice',
    name: 'dice',
    emoji: '🎲',
    aliases: ['roll'],
    category: 'Games',
    description: 'Rolls 1 to 6 fair cryptographic dice.',
    usage: '.dice [count]',
    example: '.dice 2',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const n = Math.min(6, Math.max(1, Number(args) || 1));
      const rolls = Array.from({ length: n }, () => crypto.randomInt(1, 7));
      return {
        ok: true,
        command: 'dice',
        status: 'working',
        output: `Rolled ${n}d6: [${rolls.join(', ')}] (Total: ${rolls.reduce((a, b) => a + b, 0)})`,
      };
    },
  },
  {
    id: 'cmd-flip',
    name: 'coin',
    emoji: '🪙',
    aliases: ['flip'],
    category: 'Games',
    description: 'Flips a fair cryptographic coin.',
    usage: '.coin',
    example: '.coin',
    permission: 'public',
    status: 'working',
    handler: async () => ({
      ok: true,
      command: 'coin',
      status: 'working',
      output: crypto.randomInt(0, 2) === 0 ? 'Heads' : 'Tails',
    }),
  },
  {
    id: 'cmd-rps',
    name: 'rps',
    emoji: '✊',
    aliases: ['roshambo'],
    category: 'Games',
    description: 'Plays Rock-Paper-Scissors against BWD-XMD V2.0.',
    usage: '.rps <rock|paper|scissors>',
    example: '.rps rock',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const choice = args.trim().toLowerCase();
      const opts = ['rock', 'paper', 'scissors'] as const;
      if (!opts.includes(choice as (typeof opts)[number])) {
        throw new Error('Choose rock, paper, or scissors.');
      }
      const bot = opts[crypto.randomInt(0, 3)];
      const win =
        (choice === 'rock' && bot === 'scissors') ||
        (choice === 'paper' && bot === 'rock') ||
        (choice === 'scissors' && bot === 'paper');
      const outcome = choice === bot ? 'Draw' : win ? 'You Win' : 'BWD-XMD Wins';
      return { ok: true, command: 'rps', status: 'working', output: `You: ${choice} vs Bot: ${bot} -> ${outcome}` };
    },
  },
  {
    id: 'cmd-trivia',
    name: 'trivia',
    emoji: '❓',
    aliases: ['riddle'],
    category: 'Games',
    description: 'Generates a tech & general knowledge trivia question with answer.',
    usage: '.trivia [topic]',
    example: '.trivia African geography',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const topic = args || 'Technology and World Geography';
      const res = await generateAiResponse({
        prompt: `Create one crisp multiple-choice trivia question on "${topic}" with 4 options (A-D) and reveal the correct answer at the bottom.`,
      });
      return { ok: true, command: 'trivia', status: 'working', output: res.text };
    },
  },

  // 15. Information
  {
    id: 'cmd-plans',
    name: 'plans',
    emoji: '💎',
    aliases: ['pricing', 'mpesa'],
    category: 'Information',
    description: 'Shows current BWD-XMD access tiers and M-Pesa gateway readiness.',
    usage: '.plans',
    example: '.plans',
    permission: 'public',
    status: 'working',
    handler: async () => {
      const cfg = getMpesaConfigStatus();
      return {
        ok: true,
        command: 'plans',
        status: 'working',
        output: `Access Tiers: BASIC (Public Free Ecosystem) · PRO (Subscriber Tools & TV Directories) · PREMIUM (Admin & Owner Exclusive). M-Pesa Daraja (${cfg.env}): ${cfg.configured ? 'Configured' : 'Needs credentials'}.`,
      };
    },
  },
  {
    id: 'cmd-botlink',
    name: 'botlink',
    emoji: '🔗',
    aliases: ['url', 'publiclink'],
    category: 'Information',
    description: 'Returns the permanent BWD-XMD V2.0 public bot route (/bot).',
    usage: '.botlink',
    example: '.botlink',
    permission: 'public',
    status: 'working',
    handler: async () => {
      const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
      const liveBotUrl = appUrl ? `${appUrl}/bot` : '/bot';
      return {
        ok: true,
        command: 'botlink',
        status: 'working',
        output: `Permanent BWD-XMD V2.0 Public Link: ${liveBotUrl} (Preferred custom domain path: https://www.bwdoficialsite.com/bot)`,
      };
    },
  },

  // 16. Developer Tools
  {
    id: 'cmd-uuid',
    name: 'uuid',
    emoji: '🆔',
    aliases: ['guid'],
    category: 'Developer Tools',
    description: 'Generates a cryptographically random UUID v4.',
    usage: '.uuid',
    example: '.uuid',
    permission: 'public',
    status: 'working',
    handler: async () => ({
      ok: true,
      command: 'uuid',
      status: 'working',
      output: crypto.randomUUID(),
    }),
  },
  {
    id: 'cmd-base64',
    name: 'base64',
    emoji: '🔤',
    aliases: ['b64'],
    category: 'Developer Tools',
    description: 'Encodes or decodes Base64 UTF-8 strings.',
    usage: '.base64 <encode|decode> | <text>',
    example: '.base64 encode | BWD-XMD V2.0',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const [op, ...rest] = args.split('|');
      const payload = rest.join('|').trim();
      if (!op || !payload) throw new Error('Usage: .base64 <encode|decode> | <text>');
      if (op.trim().toLowerCase() === 'decode') {
        return { ok: true, command: 'base64', status: 'working', output: Buffer.from(payload, 'base64').toString('utf8') };
      }
      return { ok: true, command: 'base64', status: 'working', output: Buffer.from(payload, 'utf8').toString('base64') };
    },
  },
  {
    id: 'cmd-hash',
    name: 'hash',
    emoji: '#️⃣',
    aliases: ['sha256', 'sha512'],
    category: 'Developer Tools',
    description: 'Computes SHA-256 or SHA-512 cryptographic digest.',
    usage: '.hash <sha256|sha512> | <text>',
    example: '.hash sha256 | bwd-xmd',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const [algoRaw, ...rest] = args.split('|');
      const text = rest.join('|').trim();
      const algo = algoRaw?.trim().toLowerCase() === 'sha512' ? 'sha512' : 'sha256';
      const target = text || args.trim();
      if (!target) throw new Error('Usage: .hash sha256 | <text>');
      return {
        ok: true,
        command: 'hash',
        status: 'working',
        output: `${algo.toUpperCase()}: ${crypto.createHash(algo).update(target).digest('hex')}`,
      };
    },
  },
  {
    id: 'cmd-json',
    name: 'json',
    emoji: '🧾',
    aliases: ['prettyjson', 'validatejson'],
    category: 'Developer Tools',
    description: 'Validates and pretty-prints JSON payloads.',
    usage: '.json <json_string>',
    example: '.json {"bot":"BWD-XMD V2.0","status":"ready"}',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .json <json_string>');
      const parsed = JSON.parse(args);
      return { ok: true, command: 'json', status: 'working', output: JSON.stringify(parsed, null, 2) };
    },
  },
  {
    id: 'cmd-urlencode',
    name: 'urlencode',
    emoji: '🌐',
    aliases: ['urldecode'],
    category: 'Developer Tools',
    description: 'Encodes or decodes URI components.',
    usage: '.urlencode <encode|decode> | <text>',
    example: '.urlencode encode | hello world & bots',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const [mode, ...rest] = args.split('|');
      const val = rest.join('|').trim();
      if (!mode || !val) throw new Error('Usage: .urlencode <encode|decode> | <text>');
      const out = mode.trim().toLowerCase() === 'decode' ? decodeURIComponent(val) : encodeURIComponent(val);
      return { ok: true, command: 'urlencode', status: 'working', output: out };
    },
  },
  {
    id: 'cmd-timestamp',
    name: 'timestamp',
    emoji: '⏳',
    aliases: ['epoch', 'unix'],
    category: 'Developer Tools',
    description: 'Converts between Unix epoch seconds/ms and ISO-8601 UTC timestamps.',
    usage: '.timestamp [epoch_or_iso]',
    example: '.timestamp 1765600000',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) {
        const now = Date.now();
        return {
          ok: true,
          command: 'timestamp',
          status: 'working',
          output: `Unix (s): ${Math.floor(now / 1000)} · Unix (ms): ${now} · ISO: ${new Date(now).toISOString()}`,
        };
      }
      const num = Number(args);
      const date = Number.isFinite(num)
        ? new Date(args.length <= 10 ? num * 1000 : num)
        : new Date(args);
      if (Number.isNaN(date.getTime())) throw new Error('Invalid epoch or ISO date string.');
      return {
        ok: true,
        command: 'timestamp',
        status: 'working',
        output: `ISO: ${date.toISOString()} · Unix (s): ${Math.floor(date.getTime() / 1000)}`,
      };
    },
  },
  {
    id: 'cmd-http-status',
    name: 'http',
    emoji: '📡',
    aliases: ['statuscode'],
    category: 'Developer Tools',
    description: 'Explains standard HTTP status codes.',
    usage: '.http <code>',
    example: '.http 429',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const code = Number(args);
      const desc = HTTP_STATUS_MAP[code];
      if (!desc) throw new Error('Unknown or unsupported HTTP status code. Try 200, 400, 401, 403, 404, 429, 500, 503.');
      return { ok: true, command: 'http', status: 'working', output: `${code} ${desc}` };
    },
  },
  {
    id: 'cmd-regex',
    name: 'regex',
    emoji: '🧩',
    aliases: ['retest'],
    category: 'Developer Tools',
    description: 'Tests a JavaScript regular expression against sample text safely.',
    usage: '.regex <pattern> | <text>',
    example: '.regex ^\\+254\\d{9}$ | +254768832979',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const [pattern, ...rest] = args.split('|');
      const text = rest.join('|').trim();
      if (!pattern || !text) throw new Error('Usage: .regex <pattern> | <text>');
      if (pattern.length > 120) throw new Error('Pattern too long (max 120 chars).');
      const re = new RegExp(pattern.trim());
      const match = re.exec(text.slice(0, 500));
      return {
        ok: true,
        command: 'regex',
        status: 'working',
        output: match ? `Matched: "${match[0]}" at index ${match.index}` : 'No match found.',
      };
    },
  },

  // 17. Security
  {
    id: 'cmd-passcheck',
    name: 'passcheck',
    emoji: '🔐',
    aliases: ['password', 'strength'],
    category: 'Security',
    description: 'Evaluates password entropy rules without storing the input.',
    usage: '.passcheck <sample_password>',
    example: '.passcheck BwdXmd#2026Secure!',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .passcheck <sample>');
      const res = analyzePasswordStrength(args);
      return {
        ok: true,
        command: 'passcheck',
        status: 'working',
        output: `Strength: ${res.label} (${res.score}/6)${res.notes.length ? ' · Suggestions: ' + res.notes.join(', ') : ' · Meets recommended complexity.'}`,
      };
    },
  },
  {
    id: 'cmd-urlcheck',
    name: 'urlcheck',
    emoji: '🛡️',
    aliases: ['safelink'],
    category: 'Security',
    description: 'Runs SSRF and scheme safety validation on a URL.',
    usage: '.urlcheck <url>',
    example: '.urlcheck https://www.kbc.co.ke/tv/',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .urlcheck <url>');
      const parsed = await validateSafeExternalUrl(args);
      return {
        ok: true,
        command: 'urlcheck',
        status: 'working',
        output: `Safe public endpoint verified: ${parsed.origin}${parsed.pathname} (HTTPS/HTTP public IP resolved).`,
      };
    },
  },
  {
    id: 'cmd-jwt-inspect',
    name: 'jwt-header',
    emoji: '🪪',
    aliases: ['jwt'],
    category: 'Security',
    description: 'Safely decodes an unverified JWT header & payload structure for inspection.',
    usage: '.jwt-header <token>',
    example: '.jwt-header eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const parts = args.trim().split('.');
      if (parts.length !== 3) throw new Error('Provide a 3-segment JWT token.');
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      return {
        ok: true,
        command: 'jwt-header',
        status: 'working',
        output: `Header: ${JSON.stringify(header)}\nPayload: ${JSON.stringify(payload)}\n(Signature not verified here — server middleware verifies signatures).`,
      };
    },
  },

  // 18. Automation
  {
    id: 'cmd-webhook-format',
    name: 'webhook-test-payload',
    emoji: '🪝',
    aliases: ['webhook'],
    category: 'Automation',
    description: 'Generates a clean WhatsApp V2.0 webhook JSON event payload sample.',
    usage: '.webhook-test-payload <event_name>',
    example: '.webhook-test-payload message.received',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const evt = args || 'message.received';
      const payload = {
        bot: 'BWD-XMD V2.0',
        event: evt,
        timestamp: new Date().toISOString(),
        data: { sender: '254768832979', command: '.help' },
      };
      return { ok: true, command: 'webhook-test-payload', status: 'working', output: JSON.stringify(payload, null, 2) };
    },
  },
  {
    id: 'cmd-cron-explain',
    name: 'cron',
    emoji: '⏰',
    aliases: ['schedule'],
    category: 'Automation',
    description: 'Explains a 5-field cron expression using BUSH BRAIN.',
    usage: '.cron <min hour dom mon dow>',
    example: '.cron 0 9 * * 1-5',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .cron <5-field expression>');
      const fields = args.trim().split(/\s+/);
      if (fields.length !== 5) throw new Error('Provide 5 space-separated cron fields, e.g. "0 9 * * 1-5".');
      return {
        ok: true,
        command: 'cron',
        status: 'working',
        output: `Minute: ${fields[0]} · Hour: ${fields[1]} · Day of Month: ${fields[2]} · Month: ${fields[3]} · Day of Week: ${fields[4]}`,
      };
    },
  },

  // 19. Education
  {
    id: 'cmd-study-plan',
    name: 'studyplan',
    emoji: '🎓',
    aliases: ['tutor', 'quiz'],
    category: 'Education',
    description: 'Creates a focused study guide or math explanation with BUSH BRAIN EDUCATION.',
    usage: '.studyplan <subject_and_goal>',
    example: '.studyplan Calculus derivatives in 5 days',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .studyplan <topic>');
      const res = await generateAiResponse({
        prompt: `Create a structured, step-by-step study plan and 2 practice check questions for: ${args}`,
        systemInstruction: 'You are BUSH BRAIN EDUCATION. Teach clearly step-by-step.',
      });
      return { ok: true, command: 'studyplan', status: 'working', output: res.text };
    },
  },
  {
    id: 'cmd-swahili',
    name: 'swahili',
    emoji: '🇰🇪',
    aliases: ['sw'],
    category: 'Education',
    description: 'Provides essential Kiswahili phrase translation & pronunciation guide.',
    usage: '.swahili <phrase>',
    example: '.swahili Good morning, how is work?',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      if (!args) throw new Error('Usage: .swahili <english_phrase>');
      const res = await generateAiResponse({
        prompt: `Translate to natural Kenyan Kiswahili and provide a short pronunciation tip: ${args}`,
      });
      return { ok: true, command: 'swahili', status: 'working', output: res.text };
    },
  },

  // 20. Entertainment
  {
    id: 'cmd-tv-free',
    name: 'tv-free',
    emoji: '📺',
    aliases: ['channels', 'livetv'],
    category: 'Entertainment',
    description: 'Lists featured free worldwide channels available inside BWD-XMD Universal TV.',
    usage: '.tv-free [region]',
    example: '.tv-free Kenya',
    permission: 'public',
    status: 'working',
    handler: async (args) => {
      const region = args ? ` (Filter: ${args})` : '';
      return {
        ok: true,
        command: 'tv-free',
        status: 'working',
        output: `BWD-XMD Universal TV Ad-Free Global FTA${region}: K24 Kenya, Inooro TV, Kameme TV, Akili Kids!, Al Jazeera English, France 24, DW English, Sky News Extra, Bloomberg TV, Euronews, NHK World, NASA+, Red Bull TV, beIN SPORTS XTRA, CBS Sports HQ, Pluto TV Cinema, and 1,000+ worldwide FTA live streams in-app.`,
      };
    },
  },
]);

// Register 525+ categorized emoji-indexed commands across all 20 categories
commandRegistry.registerMany(buildExpandedCommands());

export async function handleFriendlyWhatsAppMessage(
  rawMessage: string,
  ctx: CommandExecutionContext,
): Promise<CommandResult> {
  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return {
      ok: false,
      command: 'chat',
      status: 'unsupported',
      output: 'Send a .command or ask any friendly answerable question.',
    };
  }

  // Block unlinked users on all WhatsApp bot interactions (commands & AI chat)
  if (!ctx.isAdmin && !ctx.isLinked) {
    recordServerLog('warn', 'whatsapp-gate', 'Blocked unlinked user message to WhatsApp bot.');
    return {
      ok: false,
      blocked: true,
      command: trimmed.startsWith('.') ? trimmed.slice(1).split(/\s+/)[0] : 'chat',
      status: 'blocked_unlinked',
      output:
        '⛔ Access Blocked: You are not linked to BWD-XMD V2.0 yet. Please link your WhatsApp device or session in the Pairing / Command Hub before commanding the bot.',
    };
  }

  if (trimmed.startsWith('.')) {
    const spaceIdx = trimmed.indexOf(' ');
    const cmdName = (spaceIdx === -1 ? trimmed.slice(1) : trimmed.slice(1, spaceIdx)).trim();
    const cmdArgs = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();
    return commandRegistry.execute(cmdName, cmdArgs, { ...ctx, requireLinked: true });
  }

  try {
    const aiRes = await generateAiResponse({
      prompt: trimmed,
      systemInstruction:
        'You are the smart, friendly, reliable BWD-XMD V2.0 WhatsApp Assistant by Developer GEORGE BUSH (WhatsApp: 0768832979, Gmail: bushgeorge477@gmail.com). ' +
        'Respond warmly and concisely. ONLY answer questions that are genuinely answerable using reliable general knowledge, math, language, coding, or BWD-XMD platform facts. ' +
        'If a question asks for unknowable information (such as private personal data, secret credentials, guaranteed future events, lottery numbers, or impossible actions), politely and honestly explain that it cannot be reliably answered without guessing or inventing facts. ' +
        'Remind users they can also run over 550 dot-prefix commands like .help, .ping, .ownerinfo, .math, or .qrcode.',
    });
    return {
      ok: true,
      command: 'chat',
      status: 'working',
      output: aiRes.text,
      data: { model: aiRes.model, friendly: true },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Assistant temporarily unavailable.';
    return {
      ok: false,
      command: 'chat',
      status: 'requires_config',
      output: `😊 Hi there! I'm BWD-XMD Bot powered by Bush. Natural-language AI replies need the server Gemini key configured (${msg}), while all deterministic .commands (like .ping, .math, .time, .qrcode) work right away!`,
    };
  }
}

