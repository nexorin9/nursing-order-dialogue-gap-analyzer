/**
 * 日志模块测试
 */
import {
  Logger,
  LogLevel,
  createLogger,
  setLogLevel,
  getGlobalLogger,
  setGlobalLogger,
  parseLogLevel,
  logger,
} from '../utils/logger';

describe('Logger', () => {
  describe('constructor and options', () => {
    it('should create logger with default options', () => {
      const log = new Logger();
      expect(log.getLevel()).toBe(LogLevel.INFO);
    });

    it('should create logger with custom level', () => {
      const log = new Logger({ level: LogLevel.DEBUG });
      expect(log.getLevel()).toBe(LogLevel.DEBUG);
    });

    it('should create logger with custom prefix', () => {
      const log = new Logger({ prefix: 'TEST' });
      // Level should default to INFO
      expect(log.getLevel()).toBe(LogLevel.INFO);
    });

    it('should set and get level correctly', () => {
      const log = new Logger();
      log.setLevel(LogLevel.ERROR);
      expect(log.getLevel()).toBe(LogLevel.ERROR);
    });
  });

  describe('parseLogLevel', () => {
    it('should parse debug level', () => {
      expect(parseLogLevel('debug')).toBe(LogLevel.DEBUG);
      expect(parseLogLevel('DEBUG')).toBe(LogLevel.DEBUG);
    });

    it('should parse info level', () => {
      expect(parseLogLevel('info')).toBe(LogLevel.INFO);
      expect(parseLogLevel('INFO')).toBe(LogLevel.INFO);
    });

    it('should parse warn level', () => {
      expect(parseLogLevel('warn')).toBe(LogLevel.WARN);
      expect(parseLogLevel('WARN')).toBe(LogLevel.WARN);
    });

    it('should parse error level', () => {
      expect(parseLogLevel('error')).toBe(LogLevel.ERROR);
      expect(parseLogLevel('ERROR')).toBe(LogLevel.ERROR);
    });

    it('should parse quiet level', () => {
      expect(parseLogLevel('quiet')).toBe(LogLevel.QUIET);
      expect(parseLogLevel('QUIET')).toBe(LogLevel.QUIET);
      expect(parseLogLevel('none')).toBe(LogLevel.QUIET);
    });

    it('should default to INFO for unknown levels', () => {
      expect(parseLogLevel('unknown')).toBe(LogLevel.INFO);
      expect(parseLogLevel('')).toBe(LogLevel.INFO);
    });
  });

  describe('global logger', () => {
    it('should get and set global logger', () => {
      const customLogger = new Logger({ level: LogLevel.ERROR });
      setGlobalLogger(customLogger);
      expect(getGlobalLogger().getLevel()).toBe(LogLevel.ERROR);
    });

    it('should use global logger via convenience object', () => {
      const customLogger = new Logger({ level: LogLevel.ERROR });
      setGlobalLogger(customLogger);
      expect(logger.getLevel()).toBe(LogLevel.ERROR);
    });

    it('should set global level via setLogLevel', () => {
      setLogLevel(LogLevel.WARN);
      expect(getGlobalLogger().getLevel()).toBe(LogLevel.WARN);
    });
  });

  describe('createLogger', () => {
    it('should create logger with specified options', () => {
      const log = createLogger({
        level: LogLevel.DEBUG,
        prefix: 'TEST',
        showTimestamp: false,
        showLevel: false,
      });
      expect(log.getLevel()).toBe(LogLevel.DEBUG);
    });
  });

  describe('LogLevel enum values', () => {
    it('should have correct numeric values', () => {
      expect(LogLevel.DEBUG).toBe(0);
      expect(LogLevel.INFO).toBe(1);
      expect(LogLevel.WARN).toBe(2);
      expect(LogLevel.ERROR).toBe(3);
      expect(LogLevel.QUIET).toBe(4);
    });
  });
});
