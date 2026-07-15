import pino from 'pino';

export interface LoggerOptions {
  /** pino level; caller supplies it (e.g. from its own config). Default 'info'. */
  level?: string;
}

/**
 * Structured JSON logger. Redacts common secret fields by default so tokens
 * and passwords never leak into logs. Config is passed in — no process.env here.
 */
export function createLogger(service: string, options: LoggerOptions = {}) {
  return pino({
    name: service,
    level: options.level ?? 'info',
    redact: {
      paths: [
        'password',
        'access_token',
        'refresh_token',
        'authorization',
        '*.password',
        '*.access_token',
        '*.refresh_token',
        'req.headers.authorization',
      ],
      censor: '[REDACTED]',
    },
    formatters: {
      level: (label) => ({ level: label }),
    },
  });
}

export type Logger = ReturnType<typeof createLogger>;
