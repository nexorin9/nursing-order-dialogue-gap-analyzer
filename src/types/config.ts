/**
 * 配置数据类型定义
 */
import { GapDetectionOptions } from '../analyzers/dialogueGapDetector';

/**
 * 输出格式配置
 */
export type OutputFormat = 'html' | 'json' | 'both';

/**
 * 日期格式配置
 */
export type DateFormat = 'iso' | 'locale' | 'timestamp';

/**
 * 日志级别配置
 */
export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'verbose';

/**
 * CSV 文件解析配置
 */
export interface CsvConfig {
  /** 是否跳过 BOM */
  skipBom?: boolean;
  /** 是否 trim 空白 */
  trimWhitespace?: boolean;
  /** 空行跳过 */
  skipEmptyLines?: boolean;
  /** 列名行是否跳过 */
  skipHeader?: boolean;
}

/**
 * 科室映射配置（用于统一不同系统的科室名称）
 */
export interface DepartmentMapping {
  /** 原始科室名称 */
  original: string;
  /** 映射后的标准科室名称 */
  normalized: string;
}

/**
 * 报告配置
 */
export interface ReportConfig {
  /** 输出格式 */
  format?: OutputFormat;
  /** 输出目录 */
  outputDir?: string;
  /** HTML 报告标题 */
  htmlTitle?: string;
  /** 是否包含摘要 */
  includeSummary?: boolean;
  /** 日期格式 */
  dateFormat?: DateFormat;
  /** 最大缺口数量限制 */
  maxGaps?: number;
}

/**
 * 科室配置
 */
export interface DepartmentConfig {
  /** 科室名称映射列表 */
  mappings?: DepartmentMapping[];
  /** 科室优先级（用于排序） */
  priority?: string[];
  /** 忽略的科室列表 */
  exclude?: string[];
}

/**
 * 关键词匹配配置
 */
export interface KeywordConfig {
  /** 自定义药品词库路径 */
  drugNamesPath?: string;
  /** 自定义操作词库路径 */
  operationNamesPath?: string;
  /** 是否启用模糊匹配 */
  enableFuzzyMatch?: boolean;
  /** 最小关键词长度 */
  minKeywordLength?: number;
}

/**
 * 完整配置接口
 */
export interface Config {
  /** 版本号 */
  version?: string;
  /** 检测选项 */
  detection?: GapDetectionOptions;
  /** CSV 解析配置 */
  csv?: CsvConfig;
  /** 科室配置 */
  department?: DepartmentConfig;
  /** 报告配置 */
  report?: ReportConfig;
  /** 关键词配置 */
  keyword?: KeywordConfig;
  /** 日志级别 */
  logLevel?: LogLevel;
  /** 是否启用详细日志 */
  verbose?: boolean;
  /** 是否启用缓存 */
  enableCache?: boolean;
  /** 缓存目录 */
  cacheDir?: string;
  /** 临时文件目录 */
  tempDir?: string;
  /** 超时时间（毫秒） */
  timeout?: number;
  /** 最大内存使用（MB） */
  maxMemory?: number;
  /** 自定义环境变量 */
  env?: Record<string, string>;
}

/**
 * 默认配置
 */
export const DEFAULT_CONFIG: Required<Config> = {
  version: '1.0.0',
  detection: {
    windowHours: 24,
    mentionThreshold: 0.3,
    longTermWindowDays: 7,
    highGapLevelOnly: false,
  },
  csv: {
    skipBom: true,
    trimWhitespace: true,
    skipEmptyLines: true,
    skipHeader: true,
  },
  department: {
    mappings: [],
    priority: [],
    exclude: [],
  },
  report: {
    format: 'both',
    outputDir: 'output',
    htmlTitle: '护理-医嘱对话缺口分析报告',
    includeSummary: true,
    dateFormat: 'iso',
    maxGaps: 1000,
  },
  keyword: {
    drugNamesPath: './src/data/drug-names.json',
    operationNamesPath: './src/data/operation-names.json',
    enableFuzzyMatch: true,
    minKeywordLength: 2,
  },
  logLevel: 'info',
  verbose: false,
  enableCache: false,
  cacheDir: '.cache',
  tempDir: '.temp',
  timeout: 300000, // 5分钟
  maxMemory: 512, // MB
  env: {},
};
