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

export type RunResult =
  | {
      readonly kind: 'exited';
      readonly code: number | null;
      readonly signal: NodeJS.Signals | null;
      readonly stdout: string;
      readonly stderr: string;
    }
  | { readonly kind: 'timeout' }
  | { readonly kind: 'aborted' }
  | { readonly kind: 'too-much-output' }
  | { readonly kind: 'spawn-error'; readonly message: string };

export interface RunOptions {
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
  readonly maxOutputBytes?: number;
  readonly env?: NodeJS.ProcessEnv;
}

export interface ProcessRunner {
  run(file: string, args: readonly string[], opts: RunOptions): Promise<RunResult>;
  killAll(): Promise<void>;
  liveCount(): number;
}
