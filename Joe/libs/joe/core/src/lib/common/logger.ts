/**
 * Console logger (plan-003 C8).
 */

/**
 * Logging level:
 * - `off`: nothing is written,
 * - `error`: errors only,
 * - `info`: errors, info, log, action, header and groups,
 * - `debug`: everything, debug traces included.
 */
export type LogLevel = 'off' | 'error' | 'info' | 'debug';

/** Output used by a {@link Logger}: the `console` by default. */
export type LogSink = {
  log(...data: unknown[]): void;
  error(...data: unknown[]): void;
  group(...label: unknown[]): void;
  groupEnd(): void;
};

export type LoggerOptions = {
  /** Default `info`. */
  readonly level?: LogLevel;
  /** Default `console`. */
  readonly sink?: LogSink;
  /** Apply `%c` CSS styles. Default: only when running in a browser (a `document` exists). */
  readonly styled?: boolean;
};

const LEVEL_RANK: Readonly<Record<LogLevel, number>> = { off: 0, error: 1, info: 2, debug: 3 };

const STYLE = {
  blue: 'color: #2a7eff; ',
  green: 'color: green;',
  purpleBold: 'font-weight: bold; color: #b6668e;',
  purple: 'color: #b6668e;',
} as const;

function isBrowser(): boolean {
  return typeof (globalThis as { document?: unknown }).document !== 'undefined';
}

function asText(input: unknown): string {
  return typeof input === 'string' ? input : JSON.stringify(input, null, 2);
}

/**
 * Logger normalising the console output of Joe.
 *
 * @example
 * JoeLogger.level = 'error'; // production
 * JoeLogger.debug(() => expensiveDump()); // computed only at `debug` level
 */
export class Logger {
  /** Indentation added by each {@link indent}. */
  static indentation = '   ';

  /** Current logging level. */
  level: LogLevel;
  readonly #sink: LogSink;
  readonly #styled: boolean;
  #margin = 0;

  constructor(options: LoggerOptions = {}) {
    this.level = options.level ?? 'info';
    this.#sink = options.sink ?? console;
    this.#styled = options.styled ?? isBrowser();
  }

  /** The given level is written. */
  enabled(level: Exclude<LogLevel, 'off'>): boolean {
    return LEVEL_RANK[this.level] >= LEVEL_RANK[level];
  }

  /** Green line: `name -> detail`. */
  action(name: string, detail: unknown): void {
    if (this.enabled('info')) {
      this.#write(STYLE.green, `${name} -> ${asText(detail)}`);
    }
  }

  /** Purple debug line. `input` may be a function, called only when the `debug` level is enabled. */
  debug(input: unknown, indent = false): void {
    if (this.enabled('debug')) {
      const value: unknown = typeof input === 'function' ? (input as () => unknown)() : input;
      this.#indented(indent, () =>
        this.#write(typeof value === 'string' ? STYLE.purpleBold : STYLE.purple, asText(value)),
      );
    }
  }

  /** Blue info line. */
  info(input: unknown, indent = false): void {
    if (this.enabled('info')) {
      this.#indented(indent, () => this.#write(STYLE.blue, asText(input)));
    }
  }

  /** Blue line (same as {@link info}). */
  log(input: unknown, indent = false): void {
    this.info(input, indent);
  }

  /** Error summary, with an optional title. */
  error(err: unknown, title?: string): void {
    if (!this.enabled('error')) {
      return;
    }
    const offset = this.#offset();
    if (title !== undefined) {
      this.#sink.error(`${offset}######################`);
      this.#sink.error(offset + title);
      this.indent();
    }
    const inner = this.#offset();
    if (err instanceof Error) {
      this.#sink.error(inner + err.name);
      this.#sink.error(inner + err.message);
      if (err.stack !== undefined) {
        this.#sink.error(inner + err.stack);
      }
    } else if (err === undefined || err === null) {
      this.#sink.error(`${inner}null error!`);
    } else {
      this.#sink.error(inner + asText(err));
    }
    if (title !== undefined) {
      this.unindent();
    }
  }

  /** Start a console group. */
  group(label: string): void {
    if (this.enabled('info')) {
      this.#sink.group(label);
    }
  }

  /** End a console group. */
  endgroup(): void {
    if (this.enabled('info')) {
      this.#sink.groupEnd();
    }
  }

  /** Write a message in its own group. */
  groupedInfo(section: string, message: string | readonly string[]): void {
    if (this.enabled('info')) {
      this.#sink.group(section);
      this.#write(STYLE.purple, typeof message === 'string' ? message : message.join('\n'), false);
      this.#sink.groupEnd();
    }
  }

  /** Purple message under a dotted line. */
  header(message: string): void {
    if (this.enabled('info')) {
      this.#sink.log(`${this.#offset()}.........................`);
      this.#write(STYLE.purple, message);
    }
  }

  /** Increase the indentation. */
  indent(): void {
    this.#margin++;
  }

  /** Decrease the indentation. */
  unindent(): void {
    this.#margin = Math.max(0, this.#margin - 1);
  }

  /** Reset the indentation. */
  reset(): void {
    this.#margin = 0;
  }

  #offset(): string {
    return ` ${Logger.indentation.repeat(this.#margin)}`;
  }

  #indented(indent: boolean, write: () => void): void {
    if (indent) {
      this.indent();
    }
    write();
    if (indent) {
      this.unindent();
    }
  }

  #write(style: string, text: string, withOffset = true): void {
    const line = withOffset ? this.#offset() + text : text;
    if (this.#styled) {
      this.#sink.log(`%c${line}`, style);
    } else {
      this.#sink.log(line);
    }
  }
}

/** Shared Joe logger. */
export const JoeLogger = new Logger();
