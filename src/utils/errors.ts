/**
 * 自定义错误类
 * 提供应用程序特定的错误类型
 */

export class AppError extends Error {
  public readonly code: string;
  public readonly details?: any;
  public readonly statusCode: number;

  constructor(
    message: string,
    code: string = 'APP_ERROR',
    statusCode: number = 1,
    details?: any
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class FileError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 'FILE_ERROR', 1, details);
  }
}

export class ParseError extends AppError {
  public readonly file?: string;
  public readonly line?: number;

  constructor(message: string, file?: string, line?: number, details?: any) {
    super(message, 'PARSE_ERROR', 1, details);
    this.file = file;
    this.line = line;
  }
}

export class ValidationError extends AppError {
  public readonly field?: string;

  constructor(message: string, field?: string, details?: any) {
    super(message, 'VALIDATION_ERROR', 1, details);
    this.field = field;
  }
}

export class DataError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 'DATA_ERROR', 1, details);
  }
}

export class AnalysisError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 'ANALYSIS_ERROR', 1, details);
  }
}

export class ConfigError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 'CONFIG_ERROR', 1, details);
  }
}

export class ReportError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 'REPORT_ERROR', 1, details);
  }
}

/**
 * 格式化错误消息用于 CLI 输出
 */
export function formatErrorMessage(error: Error): string {
  if (error instanceof AppError) {
    const parts: string[] = [];
    parts.push(`\x1b[31m错误 [${error.code}]\x1b[0m`);
    parts.push(error.message);

    if (error instanceof ParseError && error.file) {
      parts.push(`\n  文件: ${error.file}`);
      if (error.line) {
        parts.push(`\n  行号: ${error.line}`);
      }
    }

    if (error instanceof ValidationError && error.field) {
      parts.push(`\n  字段: ${error.field}`);
    }

    if (error.details) {
      parts.push(`\n  详情: ${JSON.stringify(error.details)}`);
    }

    return parts.join('');
  }

  // 标准 Error 对象
  return `\x1b[31m错误\x1b[0m: ${error.message}`;
}

/**
 * 检查是否是致命错误（不应该被捕获）
 */
export function isFatalError(error: Error): boolean {
  if (error instanceof AppError) {
    // AppError 是已知的业务错误，不算致命
    return false;
  }

  // 原型链上包含某些类型错误时认为是致命的
  const fatalTypes = ['SyntaxError', 'ReferenceError', 'TypeError', 'RangeError'];
  if (fatalTypes.includes(error.name)) {
    return true;
  }

  return false;
}
