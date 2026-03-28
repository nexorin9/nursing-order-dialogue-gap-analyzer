/**
 * 统计汇总分析器
 * 按科室、医嘱类型、时间段汇总缺口分布，生成统计指标
 */
import { GapResult, GapLevel } from './dialogueGapDetector';
import {
  DepartmentSummary,
  OrderTypeSummary,
  TimeRangeSummary,
  GapLevelDistribution,
  ComprehensiveSummary,
} from '../types/summary';

/**
 * 按科室汇总缺口分布
 * @param gaps 缺口结果数组
 * @returns 科室汇总数组
 */
export function summarizeByDepartment(gaps: GapResult[]): DepartmentSummary[] {
  // 按科室分组
  const deptMap = new Map<string, GapResult[]>();

  for (const gap of gaps) {
    const existing = deptMap.get(gap.department) || [];
    existing.push(gap);
    deptMap.set(gap.department, existing);
  }

  // 生成科室汇总
  const summaries: DepartmentSummary[] = [];

  for (const [department, deptGaps] of deptMap) {
    const highGapCount = deptGaps.filter(g => g.gapLevel === 'high').length;
    const mediumGapCount = deptGaps.filter(g => g.gapLevel === 'medium').length;
    const lowGapCount = deptGaps.filter(g => g.gapLevel === 'low').length;
    const totalGaps = deptGaps.length;
    const mentionedCount = deptGaps.filter(g => g.mentionedInRecords).length;

    // 缺口率 = 缺口数 / 总数（高+中医嘱视为有问题）
    const gapRate = totalGaps > 0 ? (highGapCount + mediumGapCount) / totalGaps : 0;
    // 提及率 = 已被提及的 / 总数
    const mentionRate = totalGaps > 0 ? mentionedCount / totalGaps : 0;

    summaries.push({
      department,
      highGapCount,
      mediumGapCount,
      lowGapCount,
      totalGaps,
      gapRate: Math.round(gapRate * 100) / 100,
      mentionRate: Math.round(mentionRate * 100) / 100,
    });
  }

  // 按缺口率降序排序
  summaries.sort((a, b) => b.gapRate - a.gapRate);

  return summaries;
}

/**
 * 按医嘱类型汇总缺口分布
 * @param gaps 缺口结果数组
 * @returns 医嘱类型汇总数组
 */
export function summarizeByOrderType(gaps: GapResult[]): OrderTypeSummary[] {
  // 按医嘱类型分组
  const typeMap = new Map<string, GapResult[]>();

  for (const gap of gaps) {
    const existing = typeMap.get(gap.orderType) || [];
    existing.push(gap);
    typeMap.set(gap.orderType, existing);
  }

  // 医嘱类型中文映射
  const typeLabels: Record<string, string> = {
    'long-term': '长期医嘱',
    'temporary': '临时医嘱',
    'operation': '手术医嘱',
    'examination': '检查医嘱',
  };

  // 生成医嘱类型汇总
  const summaries: OrderTypeSummary[] = [];

  for (const [orderType, typeGaps] of typeMap) {
    const highGapCount = typeGaps.filter(g => g.gapLevel === 'high').length;
    const mediumGapCount = typeGaps.filter(g => g.gapLevel === 'medium').length;
    const lowGapCount = typeGaps.filter(g => g.gapLevel === 'low').length;
    const totalGaps = typeGaps.length;

    // 缺口率 = 高+中医嘱 / 总医嘱
    const gapRate = totalGaps > 0 ? (highGapCount + mediumGapCount) / totalGaps : 0;

    summaries.push({
      orderType: orderType as OrderTypeSummary['orderType'],
      highGapCount,
      mediumGapCount,
      lowGapCount,
      totalGaps,
      gapRate: Math.round(gapRate * 100) / 100,
      totalOrders: totalGaps, // 在缺口结果中统计，totalGaps 即为该类型医嘱数
    });
  }

  // 按缺口率降序排序
  summaries.sort((a, b) => b.gapRate - a.gapRate);

  return summaries;
}

/**
 * 按时间段汇总缺口分布
 * @param gaps 缺口结果数组
 * @param rangeType 时间范围类型：'day' | 'week' | 'month'
 * @returns 时间段汇总数组
 */
export function summarizeByTimeRange(
  gaps: GapResult[],
  rangeType: 'day' | 'week' | 'month' = 'day'
): TimeRangeSummary[] {
  // 按时间段分组
  const timeMap = new Map<string, GapResult[]>();

  for (const gap of gaps) {
    const timeKey = getTimeRangeKey(gap.orderStartTime, rangeType);
    const existing = timeMap.get(timeKey) || [];
    existing.push(gap);
    timeMap.set(timeKey, existing);
  }

  // 生成时间段汇总
  const summaries: TimeRangeSummary[] = [];

  for (const [timeRange, timeGaps] of timeMap) {
    const highGapCount = timeGaps.filter(g => g.gapLevel === 'high').length;
    const mediumGapCount = timeGaps.filter(g => g.gapLevel === 'medium').length;
    const lowGapCount = timeGaps.filter(g => g.gapLevel === 'low').length;
    const totalGaps = timeGaps.length;

    // 缺口率 = 高+中医嘱 / 总医嘱
    const gapRate = totalGaps > 0 ? (highGapCount + mediumGapCount) / totalGaps : 0;

    summaries.push({
      timeRange,
      rangeType,
      highGapCount,
      mediumGapCount,
      lowGapCount,
      totalGaps,
      gapRate: Math.round(gapRate * 100) / 100,
      totalOrders: totalGaps,
    });
  }

  // 按时间排序
  summaries.sort((a, b) => a.timeRange.localeCompare(b.timeRange));

  return summaries;
}

/**
 * 获取时间段标识
 * @param date 日期
 * @param rangeType 时间范围类型
 * @returns 时间段标识字符串
 */
function getTimeRangeKey(date: Date, rangeType: 'day' | 'week' | 'month'): string {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');

  switch (rangeType) {
    case 'month':
      return `${year}-${month}`;
    case 'week':
      // 获取周号
      const firstDayOfYear = new Date(year, 0, 1);
      const pastDaysOfYear = (d.getTime() - firstDayOfYear.getTime()) / 86400000;
      const weekNumber = Math.ceil((pastDaysOfYear + firstDayOfYear.getDay() + 1) / 7);
      return `${year}-W${String(weekNumber).padStart(2, '0')}`;
    case 'day':
    default:
      return `${year}-${month}-${day}`;
  }
}

/**
 * 计算总体缺口率
 * @param gaps 缺口结果数组
 * @param totalOrders 医嘱总数
 * @returns 缺口率 (0-1)
 */
export function calculateGapRate(gaps: GapResult[], totalOrders: number): number {
  if (totalOrders === 0) {
    return 0;
  }

  // 缺口率 = 高+中医嘱数 / 总医嘱数
  const highAndMediumGaps = gaps.filter(g => g.gapLevel === 'high' || g.gapLevel === 'medium').length;
  return Math.round((highAndMediumGaps / totalOrders) * 100) / 100;
}

/**
 * 计算总体提及率
 * @param gaps 缺口结果数组
 * @param totalOrders 医嘱总数
 * @returns 提及率 (0-1)
 */
export function calculateMentionRate(gaps: GapResult[], totalOrders: number): number {
  if (totalOrders === 0) {
    return 0;
  }

  const mentionedCount = gaps.filter(g => g.mentionedInRecords).length;
  return Math.round((mentionedCount / totalOrders) * 100) / 100;
}

/**
 * 统计缺口等级分布
 * @param gaps 缺口结果数组
 * @returns 等级分布
 */
export function summarizeByLevel(gaps: GapResult[]): GapLevelDistribution {
  return {
    high: gaps.filter(g => g.gapLevel === 'high').length,
    medium: gaps.filter(g => g.gapLevel === 'medium').length,
    low: gaps.filter(g => g.gapLevel === 'low').length,
    total: gaps.length,
  };
}

/**
 * 生成综合统计报告
 * @param gaps 缺口结果数组
 * @param totalOrders 医嘱总数
 * @param timeRangeType 时间范围类型（默认按天）
 * @returns 综合统计结果
 */
export function generateComprehensiveSummary(
  gaps: GapResult[],
  totalOrders: number,
  timeRangeType: 'day' | 'week' | 'month' = 'day'
): ComprehensiveSummary {
  const byDepartment = summarizeByDepartment(gaps);
  const byOrderType = summarizeByOrderType(gaps);
  const byTimeRange = summarizeByTimeRange(gaps, timeRangeType);
  const levelDistribution = summarizeByLevel(gaps);
  const overallGapRate = calculateGapRate(gaps, totalOrders);
  const overallMentionRate = calculateMentionRate(gaps, totalOrders);

  return {
    byDepartment,
    byOrderType,
    byTimeRange,
    levelDistribution,
    overallGapRate,
    overallMentionRate,
    totalOrders,
    totalGaps: gaps.length,
  };
}

/**
 * 获取高风险科室列表（缺口率 > 阈值）
 * @param summaries 科室汇总
 * @param threshold 阈值（默认 0.5）
 * @returns 高风险科室列表
 */
export function getHighRiskDepartments(
  summaries: DepartmentSummary[],
  threshold: number = 0.5
): DepartmentSummary[] {
  return summaries.filter(s => s.gapRate > threshold);
}

/**
 * 获取最常见缺口原因
 * @param gaps 缺口结果数组
 * @param topN 返回前N个
 * @returns 原因及其出现次数
 */
export function getTopGapReasons(gaps: GapResult[], topN: number = 5): Array<{ reason: string; count: number }> {
  const reasonCount = new Map<string, number>();

  for (const gap of gaps) {
    for (const reason of gap.reasons) {
      // 提取原因的主要类别（取前15个字符作为键）
      const key = reason.substring(0, 15);
      reasonCount.set(key, (reasonCount.get(key) || 0) + 1);
    }
  }

  const sorted = Array.from(reasonCount.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  return sorted.slice(0, topN);
}