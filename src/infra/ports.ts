export interface Clock {
  now(): Date;
}

export type LogLevel = 'off' | 'error' | 'info' | 'debug';
export type LogFields = Readonly<Record<string, string | number | boolean | undefined>>;

export interface Logger {
  error(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  debug(msg: string, fields?: LogFields): void;
  setLevel(level: LogLevel): void;
}

export interface FileReader {
  readText(path: string, opts?: { signal?: AbortSignal; maxBytes?: number }): Promise<string>;
  exists(path: string): Promise<boolean>;
  isExecutable(path: string): Promise<boolean>;
}
