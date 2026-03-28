/**
 * 缺口原因推断器
 * 基于缺口特征（医嘱类型、时间、科室）推断可能的原因
 * （执行了未记录 vs 未执行 vs 记录了其他内容）
 */
import { Order } from '../types/order';
import { NursingRecord } from '../types/nursingRecord';
import { GapResult } from './dialogueGapDetector';

/**
 * 缺口原因
 */
export interface GapReason {
  /** 原因描述 */
  reason: string;
  /** 可信度 (0-1) */
  confidence: number;
  /** 支持该原因的证据列表 */
  evidence: string[];
}

/**
 * 推断选项
 */
export interface InferrerOptions {
  /** 是否包含详细证据 */
  includeEvidence?: boolean;
  /** 原因推断的详细模式 */
  detailedMode?: boolean;
}

/**
 * 同时段有其他护理记录但未提及该医嘱 → 可能是执行了未记录
 * @param gap 缺口结果
 * @param recordsInWindow 时间窗口内的所有护理记录
 * @returns 推断原因列表
 */
function inferExecutedButNotRecorded(
  gap: GapResult,
  recordsInWindow: NursingRecord[]
): GapReason | null {
  if (recordsInWindow.length === 0) {
    return null;
  }

  // 有护理记录但从未提及该医嘱关键词
  const evidence: string[] = [];

  // 收集所有记录内容作为证据（截取前50字符）
  for (const record of recordsInWindow.slice(0, 3)) {
    const snippet = record.content.substring(0, 50);
    evidence.push(`护理记录提及: "${snippet}..."`);
  }

  evidence.push(`时间窗口内共有 ${recordsInWindow.length} 条护理记录，但无一条提及关键词: ${gap.allKeywords.slice(0, 3).join(', ')}`);

  return {
    reason: '执行了未记录：同时间段有其他护理记录，但未提及该医嘱内容，疑似已执行但未在记录中反映',
    confidence: 0.7,
    evidence,
  };
}

/**
 * 该时间段无护理记录 → 可能是未执行或漏记录
 * @param gap 缺口结果
 * @param gapLevel 缺口等级
 * @returns 推断原因列表
 */
function inferNotExecutedOrMissed(
  gap: GapResult,
  gapLevel: 'high' | 'medium' | 'low'
): GapReason | null {
  const evidence: string[] = [];
  evidence.push(`医嘱开始时间: ${gap.orderStartTime.toLocaleString('zh-CN')}`);
  if (gap.orderEndTime) {
    evidence.push(`医嘱结束时间: ${gap.orderEndTime.toLocaleString('zh-CN')}`);
  }
  evidence.push(`缺口等级: ${gapLevel}`);

  // 高缺口：无任何护理记录
  if (gapLevel === 'high') {
    return {
      reason: '未执行或漏记录：时间窗口内没有任何护理记录，无法确认是否执行了该医嘱',
      confidence: 0.6,
      evidence,
    };
  }

  // 中低缺口：有记录但提及率低
  return {
    reason: '记录缺失：时间窗口内有护理记录，但提及率偏低，可能是执行后漏记',
    confidence: 0.5,
    evidence,
  };
}

/**
 * 根据医嘱类型推断原因
 * @param gap 缺口结果
 * @param recordsInWindow 时间窗口内的护理记录
 * @returns 推断原因列表
 */
function inferByOrderType(
  gap: GapResult,
  recordsInWindow: NursingRecord[]
): GapReason | null {
  const evidence: string[] = [];
  evidence.push(`医嘱类型: ${gap.orderType}`);

  switch (gap.orderType) {
    case 'long-term':
      // 长期医嘱通常需要每日多次执行
      evidence.push(`长期医嘱时间窗口: ${gap.recordsInWindow} 条记录`);
      if (gap.recordsInWindow > 0 && gap.mentionedRecordsCount === 0) {
        return {
          reason: '长期医嘱执行缺失：长期医嘱在规定时间内没有任何执行记录',
          confidence: 0.75,
          evidence,
        };
      }
      break;

    case 'temporary':
      // 临时医嘱通常需要立即执行
      evidence.push(`临时医嘱应在开嘱后短时间内执行`);
      if (gap.recordsInWindow === 0) {
        return {
          reason: '临时医嘱未执行或执行后未记录：开嘱后24小时内无相关护理记录',
          confidence: 0.65,
          evidence,
        };
      }
      break;

    case 'operation':
      // 手术医嘱
      evidence.push(`手术医嘱类型: ${gap.orderContent}`);
      if (gap.recordsInWindow === 0) {
        return {
          reason: '手术医嘱未执行：手术类医嘱在时间窗口内无护理记录',
          confidence: 0.7,
          evidence,
        };
      }
      break;

    case 'examination':
      // 检查医嘱
      evidence.push(`检查医嘱内容: ${gap.orderContent}`);
      if (gap.recordsInWindow === 0) {
        return {
          reason: '检查医嘱未执行或未记录：检查类医嘱在时间窗口内无相关记录',
          confidence: 0.65,
          evidence,
        };
      }
      break;
  }

  return null;
}

/**
 * 根据科室特征推断原因
 * @param gap 缺口结果
 * @returns 推断原因列表
 */
function inferByDepartment(gap: GapResult): GapReason | null {
  const evidence: string[] = [];
  evidence.push(`开嘱科室: ${gap.department}`);

  // 某些科室的医嘱类型分布有特点
  const deptPatterns: Record<string, { orderType: string; reason: string; confidence: number }> = {
    '急诊科': { orderType: 'temporary', reason: '急诊临时医嘱执行跟踪困难：急诊环境节奏快，容易出现执行后未及时记录', confidence: 0.55 },
    'ICU': { orderType: 'long-term', reason: 'ICU 长期医嘱监控缺失：重症监护环境下医嘱执行应有详细记录', confidence: 0.6 },
    '手术室': { orderType: 'operation', reason: '手术室医嘱执行确认缺失：手术相关医嘱应有完整的执行记录', confidence: 0.65 },
  };

  const deptPattern = deptPatterns[gap.department];
  if (deptPattern && gap.gapLevel === 'high') {
    return {
      reason: deptPattern.reason,
      confidence: deptPattern.confidence,
      evidence,
    };
  }

  return null;
}

/**
 * 根据关键词匹配情况推断原因
 * @param gap 缺口结果
 * @param recordsInWindow 时间窗口内的护理记录
 * @returns 推断原因列表
 */
function inferByKeywordMatch(
  gap: GapResult,
  recordsInWindow: NursingRecord[]
): GapReason[] {
  const reasons: GapReason[] = [];

  // 如果有关键词但全部没匹配
  if (gap.allKeywords.length > 0 && gap.matchedKeywords.length === 0) {
    const evidence: string[] = [];
    evidence.push(`提取的医嘱关键词: ${gap.allKeywords.join(', ')}`);
    evidence.push(`匹配到的关键词: 无`);

    // 检查是否护理记录提到了相近但不同的事物
    for (const record of recordsInWindow.slice(0, 2)) {
      evidence.push(`护理记录内容: "${record.content.substring(0, 80)}..."`);
    }

    reasons.push({
      reason: '关键词未匹配：医嘱关键词在护理记录中未找到匹配项，可能是术语差异或记录偏差',
      confidence: 0.5,
      evidence,
    });
  }

  return reasons;
}

/**
 * 推断缺口原因
 * @param gap 缺口结果
 * @param allOrders 所有医嘱（用于参考同一患者的其他医嘱）
 * @param allRecords 所有护理记录
 * @param options 推断选项
 * @returns 缺口原因数组（按可信度降序排列）
 */
export function inferReasons(
  gap: GapResult,
  allOrders: Order[],
  allRecords: NursingRecord[],
  options: InferrerOptions = {}
): GapReason[] {
  // 如果医嘱已被提及，理论上不应存在缺口
  if (gap.mentionedInRecords) {
    return [];
  }

  const reasons: GapReason[] = [];

  // 获取同一患者同一时间窗口的护理记录
  const recordsInWindow = allRecords.filter(record => {
    if (record.patientId !== gap.patientId) {
      return false;
    }
    const recordTime = new Date(record.recordTime);
    const windowStart = new Date(gap.orderStartTime);
    const windowEnd = gap.orderEndTime
      ? new Date(gap.orderEndTime)
      : new Date(gap.orderStartTime.getTime() + 24 * 60 * 60 * 1000);
    return recordTime >= windowStart && recordTime <= windowEnd;
  });

  // 1. 推断：执行了未记录
  const executedNotRecorded = inferExecutedButNotRecorded(gap, recordsInWindow);
  if (executedNotRecorded) {
    reasons.push(executedNotRecorded);
  }

  // 2. 推断：未执行或漏记录
  const notExecutedOrMissed = inferNotExecutedOrMissed(gap, gap.gapLevel);
  if (notExecutedOrMissed) {
    reasons.push(notExecutedOrMissed);
  }

  // 3. 按医嘱类型推断
  const byOrderType = inferByOrderType(gap, recordsInWindow);
  if (byOrderType) {
    reasons.push(byOrderType);
  }

  // 4. 按科室推断
  const byDepartment = inferByDepartment(gap);
  if (byDepartment) {
    reasons.push(byDepartment);
  }

  // 5. 按关键词匹配推断
  const byKeywordMatch = inferByKeywordMatch(gap, recordsInWindow);
  reasons.push(...byKeywordMatch);

  // 按可信度降序排列
  reasons.sort((a, b) => b.confidence - a.confidence);

  return reasons;
}

/**
 * 为一组缺口结果批量推断原因
 * @param gaps 缺口结果数组
 * @param allOrders 所有医嘱
 * @param allRecords 所有护理记录
 * @param options 推断选项
 * @returns 带有原因推断的缺口结果（原地修改 reasons 字段）
 */
export function inferReasonsForGaps(
  gaps: GapResult[],
  allOrders: Order[],
  allRecords: NursingRecord[],
  options: InferrerOptions = {}
): GapResult[] {
  for (const gap of gaps) {
    if (gap.mentionedInRecords) {
      // 如果已被提及，可能不需要推断原因（但仍可以推断记录质量）
      gap.reasons = [];
    } else {
      // 未提及，推断原因
      const reasons = inferReasons(gap, allOrders, allRecords, options);
      gap.reasons = reasons.map(r => r.reason);
    }
  }

  return gaps;
}

/**
 * 获取缺口原因的可信度等级
 * @param confidence 可信度 (0-1)
 * @returns 等级描述
 */
export function getConfidenceLevel(confidence: number): 'high' | 'medium' | 'low' {
  if (confidence >= 0.7) {
    return 'high';
  } else if (confidence >= 0.5) {
    return 'medium';
  }
  return 'low';
}

/**
 * 汇总缺口原因统计
 * @param reasons 原因数组
 * @returns 原因统计
 */
export function summarizeReasons(reasons: GapReason[]): Record<string, { count: number; avgConfidence: number }> {
  const summary: Record<string, { count: number; totalConfidence: number }> = {};

  for (const reason of reasons) {
    // 提取原因的主要类别（取前9个字符作为键，确保相似原因能被合并）
    const key = reason.reason.substring(0, 9);

    if (!summary[key]) {
      summary[key] = { count: 0, totalConfidence: 0 };
    }

    summary[key].count++;
    summary[key].totalConfidence += reason.confidence;
  }

  const result: Record<string, { count: number; avgConfidence: number }> = {};
  for (const [key, value] of Object.entries(summary)) {
    result[key] = {
      count: value.count,
      avgConfidence: value.totalConfidence / value.count,
    };
  }

  return result;
}
