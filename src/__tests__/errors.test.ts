/**
 * 错误模块测试
 */
import {
  AppError,
  FileError,
  ParseError,
  ValidationError,
  DataError,
  AnalysisError,
  ConfigError,
  ReportError,
  formatErrorMessage,
  isFatalError,
} from '../utils/errors';

describe('Custom Errors', () => {
  describe('AppError', () => {
    it('should create error with default values', () => {
      const error = new AppError('Test error');
      expect(error.message).toBe('Test error');
      expect(error.code).toBe('APP_ERROR');
      expect(error.statusCode).toBe(1);
      expect(error.details).toBeUndefined();
      expect(error.name).toBe('AppError');
    });

    it('should create error with custom code', () => {
      const error = new AppError('Test', 'CUSTOM_CODE');
      expect(error.code).toBe('CUSTOM_CODE');
    });

    it('should create error with custom statusCode', () => {
      const error = new AppError('Test', 'CODE', 2);
      expect(error.statusCode).toBe(2);
    });

    it('should create error with details', () => {
      const details = { extra: 'info' };
      const error = new AppError('Test', 'CODE', 1, details);
      expect(error.details).toEqual(details);
    });
  });

  describe('FileError', () => {
    it('should create file error', () => {
      const error = new FileError('File not found');
      expect(error.message).toBe('File not found');
      expect(error.code).toBe('FILE_ERROR');
      expect(error.statusCode).toBe(1);
    });

    it('should create file error with details', () => {
      const error = new FileError('File error', { path: '/test' });
      expect(error.details).toEqual({ path: '/test' });
    });
  });

  describe('ParseError', () => {
    it('should create parse error with file info', () => {
      const error = new ParseError('Parse failed', '/path/to/file.csv', 10);
      expect(error.message).toBe('Parse failed');
      expect(error.code).toBe('PARSE_ERROR');
      expect(error.file).toBe('/path/to/file.csv');
      expect(error.line).toBe(10);
    });

    it('should create parse error without line number', () => {
      const error = new ParseError('Parse failed', '/path/to/file.csv');
      expect(error.file).toBe('/path/to/file.csv');
      expect(error.line).toBeUndefined();
    });
  });

  describe('ValidationError', () => {
    it('should create validation error with field', () => {
      const error = new ValidationError('Invalid value', 'email');
      expect(error.message).toBe('Invalid value');
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.field).toBe('email');
    });

    it('should create validation error without field', () => {
      const error = new ValidationError('Invalid value');
      expect(error.field).toBeUndefined();
    });
  });

  describe('DataError', () => {
    it('should create data error', () => {
      const error = new DataError('Data integrity violation');
      expect(error.message).toBe('Data integrity violation');
      expect(error.code).toBe('DATA_ERROR');
    });
  });

  describe('AnalysisError', () => {
    it('should create analysis error', () => {
      const error = new AnalysisError('Analysis failed');
      expect(error.message).toBe('Analysis failed');
      expect(error.code).toBe('ANALYSIS_ERROR');
    });
  });

  describe('ConfigError', () => {
    it('should create config error', () => {
      const error = new ConfigError('Invalid configuration');
      expect(error.message).toBe('Invalid configuration');
      expect(error.code).toBe('CONFIG_ERROR');
    });
  });

  describe('ReportError', () => {
    it('should create report error', () => {
      const error = new ReportError('Report generation failed');
      expect(error.message).toBe('Report generation failed');
      expect(error.code).toBe('REPORT_ERROR');
    });
  });

  describe('formatErrorMessage', () => {
    it('should format AppError correctly', () => {
      const error = new AppError('Test error', 'TEST_CODE', 1, { extra: true });
      const formatted = formatErrorMessage(error);
      expect(formatted).toContain('错误 [TEST_CODE]');
      expect(formatted).toContain('Test error');
    });

    it('should format ParseError with file and line', () => {
      const error = new ParseError('Parse error', '/path/file.csv', 42);
      const formatted = formatErrorMessage(error);
      expect(formatted).toContain('文件: /path/file.csv');
      expect(formatted).toContain('行号: 42');
    });

    it('should format ValidationError with field', () => {
      const error = new ValidationError('Invalid', 'username');
      const formatted = formatErrorMessage(error);
      expect(formatted).toContain('字段: username');
    });

    it('should format standard Error', () => {
      const error = new Error('Standard error');
      const formatted = formatErrorMessage(error);
      expect(formatted).toContain('错误');
      expect(formatted).toContain('Standard error');
    });
  });

  describe('isFatalError', () => {
    it('should return false for AppError', () => {
      const error = new AppError('App error');
      expect(isFatalError(error)).toBe(false);
    });

    it('should return true for SyntaxError', () => {
      const error = new SyntaxError('Syntax error');
      expect(isFatalError(error)).toBe(true);
    });

    it('should return true for ReferenceError', () => {
      const error = new ReferenceError('Reference error');
      expect(isFatalError(error)).toBe(true);
    });

    it('should return true for TypeError', () => {
      const error = new TypeError('Type error');
      expect(isFatalError(error)).toBe(true);
    });

    it('should return true for RangeError', () => {
      const error = new RangeError('Range error');
      expect(isFatalError(error)).toBe(true);
    });

    it('should return false for regular Error', () => {
      const error = new Error('Regular error');
      expect(isFatalError(error)).toBe(false);
    });
  });
});
