/**
 * JSON 结构化输出报告生成器
 * 为系统集成提供 JSON 格式的分析结果输出
 */
import { AnalysisResult } from '../types/analysisResult';
import { GapResult } from '../analyzers/dialogueGapDetector';

/**
 * JSON 输出选项
 */
export interface JSONReportOptions {
  /** 是否格式化输出（pretty print），默认 true */
  prettyPrint?: boolean;
  /** 是否包含详细缺口列表，默认 true */
  includeGaps?: boolean;
  /** 是否包含科室汇总，默认 true */
  includeDepartmentSummaries?: boolean;
  /** 是否包含医嘱类型汇总，默认 true */
  includeOrderTypeSummaries?: boolean;
  /** 是否包含时间段汇总，默认 true */
  includeTimeRangeSummaries?: boolean;
  /** 是否包含高风险科室，默认 true */
  includeHighRiskDepartments?: boolean;
  /** 日期格式：'iso' | 'locale' | 'timestamp'，默认 'iso' */
  dateFormat?: 'iso' | 'locale' | 'timestamp';
  /** 缺口列表最大条数，0 表示不限制，默认 0 */
  maxGaps?: number;
}

/**
 * 序列化 GapResult 为 JSON 友好格式
 */
function serializeGap(gap: GapResult, dateFormat: 'iso' | 'locale' | 'timestamp'): object {
  const serialized: Record<string, unknown> = {
    orderId: gap.orderId,
    patientId: gap.patientId,
    admissionId: gap.admissionId,
    orderContent: gap.orderContent,
    orderType: gap.orderType,
    department: gap.department,
    mentionedInRecords: gap.mentionedInRecords,
    matchedKeywords: gap.matchedKeywords,
    allKeywords: gap.allKeywords,
    recordsInWindow: gap.recordsInWindow,
    mentionedRecordsCount: gap.mentionedRecordsCount,
    gapLevel: gap.gapLevel,
    reasons: gap.reasons,
  };

  // 根据日期格式处理时间字段
  switch (dateFormat) {
    case 'iso':
      serialized.orderStartTime = gap.orderStartTime.toISOString();
      serialized.orderEndTime = gap.orderEndTime?.toISOString() || null;
      break;
    case 'locale':
      serialized.orderStartTime = gap.orderStartTime.toLocaleString('zh-CN');
      serialized.orderEndTime = gap.orderEndTime?.toLocaleString('zh-CN') || null;
      break;
    case 'timestamp':
      serialized.orderStartTime = gap.orderStartTime.getTime();
      serialized.orderEndTime = gap.orderEndTime?.getTime() || null;
      break;
  }

  return serialized;
}

/**
 * 生成 JSON 报告
 * @param result 分析结果
 * @param options 输出选项
 * @returns JSON 字符串
 */
export function generateJSONReport(
  result: AnalysisResult,
  options: JSONReportOptions = {}
): string {
  const {
    prettyPrint = true,
    includeGaps = true,
    includeDepartmentSummaries = true,
    includeOrderTypeSummaries = true,
    includeTimeRangeSummaries = true,
    includeHighRiskDepartments = true,
    dateFormat = 'iso',
    maxGaps = 0,
  } = options;

  // 构建报告结构
  const report: Record<string, unknown> = {
    reportMeta: {
      analyzedAt: formatDate(result.analyzedAt, dateFormat),
      totalOrders: result.totalOrders,
      totalRecords: result.totalRecords,
      totalGaps: result.summary.totalGaps,
      overallGapRate: result.summary.overallGapRate,
      overallMentionRate: result.summary.overallMentionRate,
    },
    options: result.options,
  };

  // 添加缺口列表
  if (includeGaps) {
    let gapsToInclude = result.gaps;
    if (maxGaps > 0 && result.gaps.length > maxGaps) {
      gapsToInclude = result.gaps.slice(0, maxGaps);
      report.gapsTruncated = {
        truncated: true,
        total: result.gaps.length,
        included: maxGaps,
      };
    }
    report.gaps = gapsToInclude.map(gap => serializeGap(gap, dateFormat));
  }

  // 添加科室汇总
  if (includeDepartmentSummaries) {
    report.departmentSummaries = result.departmentSummaries.map(dept => ({
      department: dept.department,
      highGapCount: dept.highGapCount,
      mediumGapCount: dept.mediumGapCount,
      lowGapCount: dept.lowGapCount,
      totalGaps: dept.totalGaps,
      gapRate: dept.gapRate,
      mentionRate: dept.mentionRate,
    }));
  }

  // 添加医嘱类型汇总
  if (includeOrderTypeSummaries) {
    report.orderTypeSummaries = result.orderTypeSummaries.map(ot => ({
      orderType: ot.orderType,
      orderTypeLabel: getOrderTypeLabel(ot.orderType),
      highGapCount: ot.highGapCount,
      mediumGapCount: ot.mediumGapCount,
      lowGapCount: ot.lowGapCount,
      totalGaps: ot.totalGaps,
      gapRate: ot.gapRate,
      totalOrders: ot.totalOrders,
    }));
  }

  // 添加时间段汇总
  if (includeTimeRangeSummaries) {
    report.timeRangeSummaries = result.timeRangeSummaries.map(tr => ({
      timeRange: tr.timeRange,
      rangeType: tr.rangeType,
      highGapCount: tr.highGapCount,
      mediumGapCount: tr.mediumGapCount,
      lowGapCount: tr.lowGapCount,
      totalGaps: tr.totalGaps,
      gapRate: tr.gapRate,
      totalOrders: tr.totalOrders,
    }));
  }

  // 添加等级分布
  report.levelDistribution = result.levelDistribution;

  // 添加高风险科室
  if (includeHighRiskDepartments) {
    report.highRiskDepartments = result.highRiskDepartments.map(dept => ({
      department: dept.department,
      gapRate: dept.gapRate,
      mentionRate: dept.mentionRate,
      totalGaps: dept.totalGaps,
      highGapCount: dept.highGapCount,
    }));
  }

  // 添加最常见缺口原因
  report.topGapReasons = result.topGapReasons;

  // 序列化输出
  if (prettyPrint) {
    return JSON.stringify(report, null, 2);
  } else {
    return JSON.stringify(report);
  }
}

/**
 * 格式化日期
 */
function formatDate(date: Date, format: 'iso' | 'locale' | 'timestamp'): string | number {
  switch (format) {
    case 'iso':
      return date.toISOString();
    case 'locale':
      return date.toLocaleString('zh-CN');
    case 'timestamp':
      return date.getTime();
  }
}

/**
 * 获取医嘱类型标签
 */
function getOrderTypeLabel(orderType: string): string {
  const labels: Record<string, string> = {
    'long-term': '长期医嘱',
    'temporary': '临时医嘱',
    'operation': '手术医嘱',
    'examination': '检查医嘱',
  };
  return labels[orderType] || orderType;
}

/**
 * 生成紧凑 JSON 报告（无缩进）
 * @param result 分析结果
 * @returns 紧凑的 JSON 字符串
 */
export function generateMinifiedJSONReport(result: AnalysisResult): string {
  return generateJSONReport(result, { prettyPrint: false });
}

/**
 * 生成美化 JSON 报告（带缩进）
 * @param result 分析结果
 * @returns 格式化的 JSON 字符串
 */
export function generatePrettyJSONReport(result: AnalysisResult): string {
  return generateJSONReport(result, { prettyPrint: true });
}

/**
 * 生成摘要 JSON（仅包含关键统计信息）
 * @param result 分析结果
 * @returns 摘要 JSON 字符串
 */
export function generateSummaryJSON(result: AnalysisResult): string {
  const summary = {
    reportMeta: {
      analyzedAt: result.analyzedAt.toISOString(),
      totalOrders: result.totalOrders,
      totalRecords: result.totalRecords,
      totalGaps: result.summary.totalGaps,
      overallGapRate: result.summary.overallGapRate,
      overallMentionRate: result.summary.overallMentionRate,
    },
    levelDistribution: result.levelDistribution,
    topGapReasons: result.topGapReasons.slice(0, 5),
    highRiskDepartments: result.highRiskDepartments.slice(0, 5).map(dept => ({
      department: dept.department,
      gapRate: dept.gapRate,
    })),
  };

  return JSON.stringify(summary, null, 2);
}

/**
 * 保存 JSON 报告到文件
 * @param result 分析结果
 * @param outputPath 输出文件路径
 * @param options 输出选项
 */
export function saveJSONReport(
  result: AnalysisResult,
  outputPath: string,
  options: JSONReportOptions = {}
): void {
  const fs = require('fs');
  const path = require('path');

  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const json = generateJSONReport(result, options);
  fs.writeFileSync(outputPath, json, 'utf-8');
}