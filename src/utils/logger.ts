/**
 * 日志模块
 * 支持多种日志级别和输出格式
 */

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  QUIET = 4,
}

export interface LoggerOptions {
  level?: LogLevel;
  prefix?: string;
  showTimestamp?: boolean;
  showLevel?: boolean;
}

const LEVEL_NAMES: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: 'DEBUG',
  [LogLevel.INFO]: 'INFO',
  [LogLevel.WARN]: 'WARN',
  [LogLevel.ERROR]: 'ERROR',
  [LogLevel.QUIET]: 'QUIET',
};

class Logger {
  private level: LogLevel;
  private prefix: string;
  private showTimestamp: boolean;
  private showLevel: boolean;

  constructor(options: LoggerOptions = {}) {
    this.level = options.level ?? LogLevel.INFO;
    this.prefix = options.prefix ?? '';
    this.showTimestamp = options.showTimestamp ?? true;
    this.showLevel = options.showLevel ?? true;
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  getLevel(): LogLevel {
    return this.level;
  }

  private formatMessage(level: LogLevel, message: string): string {
    const parts: string[] = [];

    if (this.showTimestamp) {
      const now = new Date();
      const timestamp = now.toISOString();
      parts.push(`[${timestamp}]`);
    }

    if (this.showLevel) {
      parts.push(`[${LEVEL_NAMES[level]}]`);
    }

    if (this.prefix) {
      parts.push(`[${this.prefix}]`);
    }

    parts.push(message);
    return parts.join(' ');
  }

  debug(message: string, ...args: any[]): void {
    if (this.level <= LogLevel.DEBUG) {
      console.log(this.formatMessage(LogLevel.DEBUG, message), ...args);
    }
  }

  info(message: string, ...args: any[]): void {
    if (this.level <= LogLevel.INFO) {
      console.log(this.formatMessage(LogLevel.INFO, message), ...args);
    }
  }

  warn(message: string, ...args: any[]): void {
    if (this.level <= LogLevel.WARN) {
      console.warn(this.formatMessage(LogLevel.WARN, message), ...args);
    }
  }

  error(message: string, ...args: any[]): void {
    if (this.level <= LogLevel.ERROR) {
      console.error(this.formatMessage(LogLevel.ERROR, message), ...args);
    }
  }

  success(message: string, ...args: any[]): void {
    if (this.level <= LogLevel.INFO) {
      console.log(this.formatMessage(LogLevel.INFO, `\x1b[32m${message}\x1b[0m`), ...args);
    }
  }

  verbose(message: string, ...args: any[]): void {
    if (this.level <= LogLevel.DEBUG) {
      console.log(this.formatMessage(LogLevel.DEBUG, message), ...args);
    }
  }
}

// 全局日志器实例
let globalLogger: Logger = new Logger();

export function setGlobalLogger(logger: Logger): void {
  globalLogger = logger;
}

export function getGlobalLogger(): Logger {
  return globalLogger;
}

export function createLogger(options?: LoggerOptions): Logger {
  return new Logger(options);
}

export function setLogLevel(level: LogLevel): void {
  globalLogger.setLevel(level);
}

export function parseLogLevel(levelStr: string): LogLevel {
  const upper = levelStr.toUpperCase();
  switch (upper) {
    case 'DEBUG':
      return LogLevel.DEBUG;
    case 'INFO':
      return LogLevel.INFO;
    case 'WARN':
      return LogLevel.WARN;
    case 'ERROR':
      return LogLevel.ERROR;
    case 'QUIET':
    case 'NONE':
      return LogLevel.QUIET;
    default:
      return LogLevel.INFO;
  }
}

// 便捷方法
export const logger = {
  debug: (msg: string, ...args: any[]) => globalLogger.debug(msg, ...args),
  info: (msg: string, ...args: any[]) => globalLogger.info(msg, ...args),
  warn: (msg: string, ...args: any[]) => globalLogger.warn(msg, ...args),
  error: (msg: string, ...args: any[]) => globalLogger.error(msg, ...args),
  success: (msg: string, ...args: any[]) => globalLogger.success(msg, ...args),
  verbose: (msg: string, ...args: any[]) => globalLogger.verbose(msg, ...args),
  setLevel: (level: LogLevel) => globalLogger.setLevel(level),
  getLevel: () => globalLogger.getLevel(),
};

export { Logger };
