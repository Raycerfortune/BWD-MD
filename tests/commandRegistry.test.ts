import assert from 'node:assert/strict';
import {
  COMMAND_CATEGORIES,
  commandRegistry,
  handleFriendlyWhatsAppMessage,
} from '../src/server/commandRegistry.ts';

async function runCommandRegistryTests() {
  const stats = commandRegistry.stats();
  console.log('Command Registry Stats:', {
    totalRegistered: stats.totalRegistered,
    workingCount: stats.workingCount,
    requiresConfigCount: stats.requiresConfigCount,
    categoriesCount: stats.categoriesCount,
  });

  assert.equal(COMMAND_CATEGORIES.length, 20, 'Must contain all 20 requested categories');
  assert.ok(
    stats.totalRegistered >= 550,
    `Expected >= 550 registered commands (500+ new), got ${stats.totalRegistered}`,
  );

  // Verify every command has a categorized emoji
  const allCommands = commandRegistry.list();
  for (const cmd of allCommands) {
    assert.ok(cmd.emoji && cmd.emoji.trim().length > 0, `Command .${cmd.name} missing emoji`);
  }

  const deterministicCases: Array<[string, string, (out: string) => boolean]> = [
    ['help', 'Utilities', (o) => o.includes('.math')],
    ['ping', '', (o) => o.includes('BWD-XMD V2.0')],
    ['about', '', (o) => o.includes('GEORGE BUSH') && o.includes('0768832979') && o.includes('bushgeorge477@gmail.com')],
    ['ownerinfo', '', (o) => o.includes('GEORGE BUSH') && o.includes('0768832979') && o.includes('bushgeorge477@gmail.com')],
    ['uptime', '', (o) => o.includes('System uptime:')],
    ['rules-template', 'Builders', (o) => o.includes('Builders Guidelines')],
    ['welcome-template', 'Hub', (o) => o.includes('Welcome to *Hub*')],
    ['poll-format', 'Color? | Cyan | Blue', (o) => o.includes('1. Cyan')],
    ['syshealth', '', (o) => o.includes('WhatsApp Bridge:')],
    ['announce-draft', 'Maintenance', (o) => o.includes('BWD-XMD OFFICIAL NOTICE')],
    ['qrcode', 'https://bwdxmd.co.ke/bot', (o) => o.includes('Generated QR code')],
    ['color', '#00E5FF', (o) => o.includes('rgb(0, 229, 255)')],
    ['audio-bpm', '120', (o) => o.includes('500.00ms')],
    ['math', '(10 + 5) * 4 / 2', (o) => o.endsWith('= 30')],
    ['units', '100 km to mi', (o) => o.includes('62.137 mi')],
    ['time', 'Africa/Nairobi', (o) => o.includes('Africa/Nairobi:')],
    ['wordcount', 'BWD XMD Ecosystem', (o) => o.includes('Words: 3')],
    ['slugify', 'BWD XMD Official Bot!', (o) => o === 'bwd-xmd-official-bot'],
    ['case', 'upper | bush brain', (o) => o === 'BUSH BRAIN'],
    ['pomodoro', '2', (o) => o.includes('Session 2:')],
    ['checklist', 'One, Two', (o) => o.includes('[ ] 2. Two')],
    ['dice', '2', (o) => o.includes('Rolled 2d6:')],
    ['coin', '', (o) => o === 'Heads' || o === 'Tails'],
    ['rps', 'rock', (o) => o.includes('You: rock vs Bot:')],
    ['plans', '', (o) => o.includes('BASIC') && o.includes('PREMIUM (Admin & Owner Exclusive)')],
    ['botlink', '', (o) => o.includes('/bot')],
    ['uuid', '', (o) => /^[0-9a-f-]{36}$/.test(o)],
    ['base64', 'encode | BWD-XMD', (o) => o === 'QldELVhNRA=='],
    ['hash', 'sha256 | bwd', (o) => o.startsWith('SHA256: ')],
    ['json', '{"v":2}', (o) => o.includes('"v": 2')],
    ['urlencode', 'encode | a b', (o) => o === 'a%20b'],
    ['timestamp', '1765600000', (o) => o.includes('ISO:')],
    ['http', '200', (o) => o.includes('OK')],
    ['regex', '^\\+254\\d{9}$ | +254768832979', (o) => o.includes('Matched:')],
    ['passcheck', 'Strong#Pass2026!', (o) => o.includes('Strong')],
    ['jwt-header', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig', (o) => o.includes('HS256')],
    ['webhook-test-payload', 'ping', (o) => o.includes('BWD-XMD V2.0')],
    ['cron', '0 9 * * 1-5', (o) => o.includes('Minute: 0')],
    ['tv-free', 'Kenya', (o) => o.includes('K24 Kenya') && o.includes('Al Jazeera English')],
    ['percent', '25 200', (o) => o.includes('50.00')],
    ['aspect', '1920x1080', (o) => o.includes('16:9')],
    ['coin-3', '', (o) => o.includes('wins')],
    ['utc-now', '', (o) => o.includes('T') && o.endsWith('Z')],
  ];

  for (const [cmd, args, check] of deterministicCases) {
    const res = await commandRegistry.execute(cmd, args, {
      uid: 'test',
      isAdmin: true,
      isSubscriber: true,
      isLinked: true,
      requireLinked: true,
    });
    assert.equal(res.ok, true, `Command .${cmd} failed: ${res.output}`);
    assert.equal(check(res.output), true, `Unexpected output for .${cmd}: ${res.output}`);
  }

  // Permission enforcement check
  const deniedAdmin = await commandRegistry.execute('syshealth', '', {
    uid: 'u1',
    isAdmin: false,
    isSubscriber: false,
    isLinked: true,
    requireLinked: true,
  });
  assert.equal(deniedAdmin.ok, false, 'Admin command must reject non-admin callers');

  // Linked-user enforcement check (unlinked user must be blocked)
  const blockedUnlinked = await handleFriendlyWhatsAppMessage('.ping', {
    uid: 'unlinked-1',
    isAdmin: false,
    isSubscriber: false,
    isLinked: false,
    requireLinked: true,
  });
  assert.equal(blockedUnlinked.ok, false);
  assert.equal(blockedUnlinked.blocked, true);
  assert.equal(blockedUnlinked.status, 'blocked_unlinked');

  // Linked user executes .math cleanly through friendly WhatsApp handler
  const linkedExec = await handleFriendlyWhatsAppMessage('.math 20 + 22', {
    uid: 'linked-1',
    isAdmin: false,
    isSubscriber: false,
    isLinked: true,
    requireLinked: true,
  });
  assert.equal(linkedExec.ok, true);
  assert.ok(linkedExec.output.includes('42'));

  // Honest requires_config status check
  const bridgeCmd = await commandRegistry.execute('sticker', '', {
    uid: 'u1',
    isAdmin: false,
    isSubscriber: true,
    isLinked: true,
    requireLinked: true,
  });
  assert.equal(bridgeCmd.ok, false);
  assert.equal(bridgeCmd.status, 'requires_config');

  console.log(
    `PASS: Verified ${stats.totalRegistered} commands, emoji coverage, linked-user blocking, RBAC enforcement, and ${deterministicCases.length} deterministic handlers.`,
  );
}

runCommandRegistryTests().catch((err) => {
  console.error('Command Registry Test Failed:', err);
  process.exit(1);
});
