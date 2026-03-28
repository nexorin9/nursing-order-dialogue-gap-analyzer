/**
 * 分析结果数据类型定义
 */
import { GapResult } from '../analyzers/dialogueGapDetector';
import {
  ComprehensiveSummary,
  DepartmentSummary,
  OrderTypeSummary,
  TimeRangeSummary,
  GapLevelDistribution,
} from './summary';

/**
 * 分析输入参数
 */
export interface AnalyzeInput {
  /** 医嘱文件路径 */
  ordersFile: string;
  /** 护理记录文件路径 */
  recordsFile: string;
  /** 输出目录 */
  outputDir?: string;
  /** 输出格式 */
  format?: 'html' | 'json' | 'both';
  /** 时间窗口（小时） */
  windowHours?: number;
  /** 关键词匹配阈值 */
  mentionThreshold?: number;
  /** 长期医嘱默认时间窗口（天） */
  longTermWindowDays?: number;
  /** 是否只检测高等级缺口 */
  highGapLevelOnly?: boolean;
  /** 批处理大小（用于大数据量优化） */
  chunkSize?: number;
}

/**
 * 分析结果
 */
export interface AnalysisResult {
  /** 分析时间 */
  analyzedAt: Date;
  /** 医嘱总数 */
  totalOrders: number;
  /** 护理记录总数 */
  totalRecords: number;
  /** 缺口检测结果列表 */
  gaps: GapResult[];
  /** 综合统计汇总 */
  summary: ComprehensiveSummary;
  /** 科室汇总 */
  departmentSummaries: DepartmentSummary[];
  /** 医嘱类型汇总 */
  orderTypeSummaries: OrderTypeSummary[];
  /** 时间段汇总 */
  timeRangeSummaries: TimeRangeSummary[];
  /** 等级分布 */
  levelDistribution: GapLevelDistribution;
  /** 高风险科室列表 */
  highRiskDepartments: DepartmentSummary[];
  /** 最常见缺口原因 */
  topGapReasons: Array<{ reason: string; count: number }>;
  /** 分析选项 */
  options: {
    windowHours: number;
    mentionThreshold: number;
    longTermWindowDays: number;
    highGapLevelOnly: boolean;
    chunkSize: number;
  };
}