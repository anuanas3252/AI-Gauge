import { redact } from '../core/redact';
import type { Clock, LogFields, Logger, LogLevel } from './ports';

const priorities: Readonly<Record<LogLevel, number>> = {
  off: -1,
  error: 0,
  info: 1,
  debug: 2,
};

export function createLogger(
  sink: (line: string) => void,
  opts: { level: LogLevel; clock: Clock },
): Logger {
  let currentLevel = opts.level;

  function write(level: Exclude<LogLevel, 'off'>, msg: string, fields?: LogFields): void {
    if (currentLevel === 'off' || priorities[level] > priorities[currentLevel]) {
      return;
    }

    const formattedFields: string[] = [];
    for (const [key, value] of Object.entries(fields ?? {})) {
      if (value !== undefined) {
        formattedFields.push(`${key}=${String(value)}`);
      }
    }

    const suffix = formattedFields.length > 0 ? ` ${formattedFields.join(' ')}` : '';
    const line = `${opts.clock.now().toISOString()} [${level}] ${msg}${suffix}`;
    sink(redact(line));
  }

  return {
    error: (msg, fields) => {
      write('error', msg, fields);
    },
    info: (msg, fields) => {
      write('info', msg, fields);
    },
    debug: (msg, fields) => {
      write('debug', msg, fields);
    },
    setLevel: (level) => {
      currentLevel = level;
    },
  };
}
