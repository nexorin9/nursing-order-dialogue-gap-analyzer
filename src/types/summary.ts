/**
 * 统计汇总数据类型定义
 */
import { GapLevel } from '../analyzers/dialogueGapDetector';

/**
 * 科室汇总
 */
export interface DepartmentSummary {
  /** 科室名称 */
  department: string;
  /** 高缺口数量 */
  highGapCount: number;
  /** 中缺口数量 */
  mediumGapCount: number;
  /** 低缺口数量 */
  lowGapCount: number;
  /** 缺口总数 */
  totalGaps: number;
  /** 缺口率 */
  gapRate: number;
  /** 提及率 */
  mentionRate: number;
}

/**
 * 医嘱类型汇总
 */
export interface OrderTypeSummary {
  /** 医嘱类型 */
  orderType: 'long-term' | 'temporary' | 'operation' | 'examination';
  /** 高缺口数量 */
  highGapCount: number;
  /** 中缺口数量 */
  mediumGapCount: number;
  /** 低缺口数量 */
  lowGapCount: number;
  /** 缺口总数 */
  totalGaps: number;
  /** 缺口率 */
  gapRate: number;
  /** 该类型医嘱总数 */
  totalOrders: number;
}

/**
 * 时间段汇总
 */
export interface TimeRangeSummary {
  /** 时间段标识（如 "2024-01"、"2024-01-01"、"周一" 等） */
  timeRange: string;
  /** 时间范围类型 */
  rangeType: 'day' | 'week' | 'month';
  /** 高缺口数量 */
  highGapCount: number;
  /** 中缺口数量 */
  mediumGapCount: number;
  /** 低缺口数量 */
  lowGapCount: number;
  /** 缺口总数 */
  totalGaps: number;
  /** 缺口率 */
  gapRate: number;
  /** 该时间段医嘱总数 */
  totalOrders: number;
}

/**
 * 缺口等级分布
 */
export interface GapLevelDistribution {
  /** 高缺口数量 */
  high: number;
  /** 中缺口数量 */
  medium: number;
  /** 低缺口数量 */
  low: number;
  /** 总缺口数 */
  total: number;
}

/**
 * 综合统计结果
 */
export interface ComprehensiveSummary {
  /** 科室汇总 */
  byDepartment: DepartmentSummary[];
  /** 医嘱类型汇总 */
  byOrderType: OrderTypeSummary[];
  /** 时间段汇总 */
  byTimeRange: TimeRangeSummary[];
  /** 等级分布 */
  levelDistribution: GapLevelDistribution;
  /** 总体缺口率 */
  overallGapRate: number;
  /** 总体提及率 */
  overallMentionRate: number;
  /** 总医嘱数 */
  totalOrders: number;
  /** 总缺口数 */
  totalGaps: number;
}