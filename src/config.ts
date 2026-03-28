/**
 * 配置管理模块
 * 支持从 .env 和 config.json 读取配置
 */
import * as fs from 'fs';
import * as path from 'path';
import { Config, DEFAULT_CONFIG, DepartmentMapping } from './types/config';
import { GapDetectionOptions } from './analyzers/dialogueGapDetector';

/**
 * 配置加载选项
 */
export interface LoadConfigOptions {
  /** 配置文件路径（默认 ./config.json） */
  configPath?: string;
  /** 环境变量前缀（默认 NURSING_ORDER_） */
  envPrefix?: string;
  /** 是否加载 .env 文件 */
  loadEnvFile?: boolean;
  /** 是否忽略不存在的配置文件（不报错） */
  ignoreMissingConfig?: boolean;
}

/**
 * 合并配置（深度合并）
 */
function mergeConfig<T extends Record<string, unknown>>(base: T, override: Partial<T>): T {
  const result = { ...base };
  for (const key in override) {
    if (override[key] !== undefined) {
      if (
        typeof override[key] === 'object' &&
        override[key] !== null &&
        !Array.isArray(override[key])
      ) {
        result[key] = mergeConfig(
          (base[key] as Record<string, unknown>) || {},
          override[key] as Record<string, unknown>
        ) as T[Extract<keyof T, string>];
      } else {
        result[key] = override[key] as T[Extract<keyof T, string>];
      }
    }
  }
  return result;
}

/**
 * 解析环境变量为配置对象
 */
function parseEnvToConfig(envPrefix: string = 'NURSING_ORDER_'): Partial<Config> {
  const result: Partial<Config> = {};
  const prefix = envPrefix.toUpperCase();

  // 检测选项
  const detection: GapDetectionOptions = {};
  const windowHours = process.env[`${prefix}WINDOW_HOURS`];
  if (windowHours) detection.windowHours = parseInt(windowHours, 10);

  const mentionThreshold = process.env[`${prefix}MENTION_THRESHOLD`];
  if (mentionThreshold) detection.mentionThreshold = parseFloat(mentionThreshold);

  const longTermWindowDays = process.env[`${prefix}LONG_TERM_WINDOW_DAYS`];
  if (longTermWindowDays) detection.longTermWindowDays = parseInt(longTermWindowDays, 10);

  const highGapOnly = process.env[`${prefix}HIGH_GAP_ONLY`];
  if (highGapOnly) detection.highGapLevelOnly = highGapOnly === 'true';

  if (Object.keys(detection).length > 0) {
    result.detection = detection;
  }

  // 日志配置
  const logLevel = process.env[`${prefix}LOG_LEVEL`];
  if (logLevel) result.logLevel = logLevel as Config['logLevel'];

  const verbose = process.env[`${prefix}VERBOSE`];
  if (verbose) result.verbose = verbose === 'true';

  // 报告配置
  const reportFormat = process.env[`${prefix}REPORT_FORMAT`];
  if (reportFormat) {
    result.report = { format: reportFormat as 'html' | 'json' | 'both' };
  }

  const outputDir = process.env[`${prefix}OUTPUT_DIR`];
  if (outputDir) {
    result.report = result.report || {};
    result.report.outputDir = outputDir;
  }

  const maxGaps = process.env[`${prefix}MAX_GAPS`];
  if (maxGaps) {
    result.report = result.report || {};
    result.report.maxGaps = parseInt(maxGaps, 10);
  }

  // 性能配置
  const timeout = process.env[`${prefix}TIMEOUT`];
  if (timeout) result.timeout = parseInt(timeout, 10);

  const maxMemory = process.env[`${prefix}MAX_MEMORY`];
  if (maxMemory) result.maxMemory = parseInt(maxMemory, 10);

  const enableCache = process.env[`${prefix}ENABLE_CACHE`];
  if (enableCache) result.enableCache = enableCache === 'true';

  // CSV 配置
  const csvDelimiter = process.env[`${prefix}CSV_DELIMITER`];
  if (csvDelimiter) {
    result.csv = { skipBom: true, trimWhitespace: true, skipEmptyLines: true, skipHeader: true };
  }

  return result;
}

/**
 * 加载 JSON 配置文件
 */
function loadJsonConfig(configPath: string): Partial<Config> {
  try {
    if (!fs.existsSync(configPath)) {
      return {};
    }
    const content = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(content);
    return config as Partial<Config>;
  } catch (error) {
    throw new Error(`加载配置文件失败: ${configPath}, ${error}`);
  }
}

/**
 * 验证配置有效性
 */
function validateConfig(config: Config): void {
  // 验证检测选项
  if (config.detection) {
    if (config.detection.windowHours !== undefined) {
      if (config.detection.windowHours <= 0 || config.detection.windowHours > 8760) {
        throw new Error(`无效的时间窗口: ${config.detection.windowHours}小时，必须在 1-8760 之间`);
      }
    }
    if (config.detection.mentionThreshold !== undefined) {
      if (config.detection.mentionThreshold < 0 || config.detection.mentionThreshold > 1) {
        throw new Error(
          `无效的匹配阈值: ${config.detection.mentionThreshold}，必须在 0-1 之间`
        );
      }
    }
    if (config.detection.longTermWindowDays !== undefined) {
      if (config.detection.longTermWindowDays <= 0 || config.detection.longTermWindowDays > 365) {
        throw new Error(
          `无效的长期医嘱窗口: ${config.detection.longTermWindowDays}天，必须在 1-365 之间`
        );
      }
    }
  }

  // 验证日志级别
  if (config.logLevel) {
    const validLogLevels = ['error', 'warn', 'info', 'debug', 'verbose'];
    if (!validLogLevels.includes(config.logLevel)) {
      throw new Error(`无效的日志级别: ${config.logLevel}，必须是 ${validLogLevels.join('|')}`);
    }
  }

  // 验证报告格式
  if (config.report?.format) {
    const validFormats = ['html', 'json', 'both'];
    if (!validFormats.includes(config.report.format)) {
      throw new Error(
        `无效的报告格式: ${config.report.format}，必须是 ${validFormats.join('|')}`
      );
    }
  }

  // 验证日期格式
  if (config.report?.dateFormat) {
    const validDateFormats = ['iso', 'locale', 'timestamp'];
    if (!validDateFormats.includes(config.report.dateFormat)) {
      throw new Error(
        `无效的日期格式: ${config.report.dateFormat}，必须是 ${validDateFormats.join('|')}`
      );
    }
  }

  // 验证超时时间
  if (config.timeout !== undefined) {
    if (config.timeout <= 0) {
      throw new Error(`无效的超时时间: ${config.timeout}，必须大于 0`);
    }
  }

  // 验证最大内存
  if (config.maxMemory !== undefined) {
    if (config.maxMemory <= 0 || config.maxMemory > 16384) {
      throw new Error(`无效的最大内存: ${config.maxMemory}MB，必须在 1-16384 之间`);
    }
  }

  // 验证科室映射
  if (config.department?.mappings) {
    for (const mapping of config.department.mappings) {
      if (!mapping.original || !mapping.normalized) {
        throw new Error('科室映射必须包含 original 和 normalized 字段');
      }
    }
  }
}

/**
 * 加载配置文件
 * @param options 加载选项
 * @returns 合并后的完整配置
 */
export function loadConfig(options: LoadConfigOptions = {}): Config {
  const {
    configPath = 'config.json',
    envPrefix = 'NURSING_ORDER_',
    loadEnvFile = true,
    ignoreMissingConfig = false,
  } = options;

  // 1. 从默认配置开始
  let config: Config = { ...DEFAULT_CONFIG };

  // 2. 加载 JSON 配置文件
  let jsonConfig: Partial<Config> = {};
  try {
    jsonConfig = loadJsonConfig(configPath);
  } catch (error) {
    if (!ignoreMissingConfig) {
      throw error;
    }
    // 忽略不存在的配置文件
  }
  config = mergeConfig(config as unknown as Record<string, unknown>, jsonConfig) as Config;

  // 3. 从环境变量加载配置
  const envConfig = parseEnvToConfig(envPrefix);
  config = mergeConfig(config as unknown as Record<string, unknown>, envConfig) as Config;

  // 4. 验证配置有效性
  validateConfig(config);

  return config;
}

/**
 * 获取配置中的科室映射表
 */
export function getDepartmentMappings(config: Config): Map<string, string> {
  const mappings = new Map<string, string>();
  if (config.department?.mappings) {
    for (const mapping of config.department.mappings) {
      mappings.set(mapping.original, mapping.normalized);
    }
  }
  return mappings;
}

/**
 * 标准化科室名称
 */
export function normalizeDepartmentName(
  department: string,
  config: Config
): string {
  const mappings = getDepartmentMappings(config);
  return mappings.get(department) || department;
}

/**
 * 保存配置到文件
 */
export function saveConfig(config: Config, outputPath: string): void {
  // 不保存 env 字段（包含敏感信息）
  const configToSave = { ...config };
  delete configToSave.env;

  const content = JSON.stringify(configToSave, null, 2);
  fs.writeFileSync(outputPath, content, 'utf-8');
}

/**
 * 生成配置示例文件内容
 */
export function generateConfigExample(): string {
  const exampleConfig: Config = {
    ...DEFAULT_CONFIG,
    department: {
      mappings: [
        { original: '内科一病区', normalized: '内科' },
        { original: '内科二病区', normalized: '内科' },
      ],
      priority: ['急诊科', 'ICU', '手术室'],
      exclude: ['体检科'],
    },
  };
  delete exampleConfig.env;
  return JSON.stringify(exampleConfig, null, 2);
}

/**
 * 导出默认配置
 */
export { DEFAULT_CONFIG };
