export interface ServerLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
}

const MAX_LOGS = 120;
const logBuffer: ServerLogEntry[] = [];

export function recordServerLog(
  level: ServerLogEntry['level'],
  source: string,
  message: string,
) {
  const entry: ServerLogEntry = {
    id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    level,
    source,
    message: message.slice(0, 320),
  };
  logBuffer.unshift(entry);
  if (logBuffer.length > MAX_LOGS) {
    logBuffer.length = MAX_LOGS;
  }
}

export function getRecentServerLogs(limit = 50): ServerLogEntry[] {
  return logBuffer.slice(0, Math.min(limit, MAX_LOGS));
}
