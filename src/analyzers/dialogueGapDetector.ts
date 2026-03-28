/**
 * 对话缺口检测核心算法
 * 对齐医嘱和护理记录时间窗口，检测沉默的医嘱（在时间窗口内护理记录从未提及）
 */
import { Order } from '../types/order';
import { NursingRecord } from '../types/nursingRecord';
import { extractKeywords } from './orderKeywordExtractor';
import { matchOrderToRecord } from './nursingTextAnalyzer';

export type GapLevel = 'high' | 'medium' | 'low';

/**
 * 缺口检测结果
 */
export interface GapResult {
  /** 医嘱唯一标识（patientId + admissionId + startTime） */
  orderId: string;
  /** 患者ID */
  patientId: string;
  /** 入院ID */
  admissionId: string;
  /** 医嘱内容 */
  orderContent: string;
  /** 医嘱类型 */
  orderType: Order['orderType'];
  /** 科室 */
  department: string;
  /** 医嘱开始时间 */
  orderStartTime: Date;
  /** 医嘱结束时间 */
  orderEndTime?: Date;
  /** 护理记录是否提及该医嘱 */
  mentionedInRecords: boolean;
  /** 匹配的关键词列表 */
  matchedKeywords: string[];
  /** 所有提取的关键词列表 */
  allKeywords: string[];
  /** 时间窗口内的护理记录数量 */
  recordsInWindow: number;
  /** 提及该医嘱的护理记录数量 */
  mentionedRecordsCount: number;
  /** 缺口等级 */
  gapLevel: GapLevel;
  /** 缺口原因（由 gapReasonInferrer 推断） */
  reasons: string[];
}

/**
 * 缺口检测选项
 */
export interface GapDetectionOptions {
  /** 时间窗口大小（小时），默认 24 */
  windowHours?: number;
  /** 关键词匹配阈值（0-1），默认 0.3 */
  mentionThreshold?: number;
  /** 长期医嘱默认时间窗口（天），默认 7 */
  longTermWindowDays?: number;
  /** 是否只检测高等级缺口 */
  highGapLevelOnly?: boolean;
  /** 批处理大小（用于大数据量），默认 1000 */
  chunkSize?: number;
}

/**
 * 患者护理记录索引（用于快速查找特定患者的记录）
 */
interface PatientRecordIndex {
  /** 患者ID -> 排序后的护理记录数组（按时间排序） */
  recordsByPatient: Map<string, NursingRecord[]>;
  /** 所有记录的时间范围 */
  timeRange: { min: Date; max: Date } | null;
}

/**
 * 构建患者护理记录索引（性能优化：避免每次检测都遍历全部记录）
 * @param records 所有护理记录
 * @returns 患者记录索引
 */
function buildPatientRecordIndex(records: NursingRecord[]): PatientRecordIndex {
  const recordsByPatient = new Map<string, NursingRecord[]>();
  let minTime: Date | null = null;
  let maxTime: Date | null = null;

  for (const record of records) {
    // 按患者分组
    const patientRecords = recordsByPatient.get(record.patientId);
    if (patientRecords) {
      patientRecords.push(record);
    } else {
      recordsByPatient.set(record.patientId, [record]);
    }

    // 更新时间范围
    const recordTime = new Date(record.recordTime);
    if (!minTime || recordTime < minTime) {
      minTime = recordTime;
    }
    if (!maxTime || recordTime > maxTime) {
      maxTime = recordTime;
    }
  }

  // 对每个患者的记录按时间排序（便于后续二分查找）
  for (const [patientId, patientRecords] of recordsByPatient) {
    patientRecords.sort((a, b) =>
      new Date(a.recordTime).getTime() - new Date(b.recordTime).getTime()
    );
    recordsByPatient.set(patientId, patientRecords);
  }

  return {
    recordsByPatient,
    timeRange: minTime && maxTime ? { min: minTime, max: maxTime } : null,
  };
}

/**
 * 使用二分查找找到时间窗口内的记录（性能优化）
 * @param sortedRecords 按时间排序的记录数组
 * @param windowStart 窗口开始时间
 * @param windowEnd 窗口结束时间
 * @returns 窗口内的记录
 */
function binarySearchRecordsInWindow(
  sortedRecords: NursingRecord[],
  windowStart: Date,
  windowEnd: Date
): NursingRecord[] {
  const records: NursingRecord[] = [];
  const startTime = windowStart.getTime();
  const endTime = windowEnd.getTime();

  // 二分查找第一个 >= windowStart 的记录
  let left = 0;
  let right = sortedRecords.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    const midTime = new Date(sortedRecords[mid].recordTime).getTime();
    if (midTime < startTime) {
      left = mid + 1;
    } else {
      right = mid;
    }
  }

  // 从找到的位置向后遍历，直到超出 windowEnd
  for (let i = left; i < sortedRecords.length; i++) {
    const recordTime = new Date(sortedRecords[i].recordTime).getTime();
    if (recordTime > endTime) {
      break;
    }
    if (recordTime >= startTime) {
      records.push(sortedRecords[i]);
    }
  }

  return records;
}

/**
 * 计算缺口等级
 * @param mentionedCount 提及该医嘱的护理记录数量
 * @param recordCount 时间窗口内的护理记录总数
 * @param totalRecordsInWindow 时间窗口内所有护理记录数量
 * @returns 缺口等级
 */
export function calculateGapLevel(
  mentionedCount: number,
  recordCount: number,
  totalRecordsInWindow: number
): GapLevel {
  // 如果时间窗口内没有任何护理记录，标记为 high 缺口
  if (totalRecordsInWindow === 0) {
    return 'high';
  }

  // 如果没有任何提及，标记为 high 缺口
  if (mentionedCount === 0) {
    // 有护理记录存在但从未提及 -> 高缺口
    return 'high';
  }

  // 计算提及率
  const mentionRatio = mentionedCount / recordCount;

  // 长期医嘱：记录次数应该 >= 医嘱天数 * 2（每天至少2次）
  // 如果提及率低于 30%，为 high
  if (mentionRatio < 0.3) {
    return 'high';
  }

  // 提及率 30%-60%，为 medium
  if (mentionRatio < 0.6) {
    return 'medium';
  }

  // 提及率 >= 60%，为 low
  return 'low';
}

/**
 * 对齐医嘱时间窗口，获取该医嘱时间窗口内的护理记录
 * @param order 医嘱对象
 * @param records 所有护理记录
 * @param options 缺口检测选项
 * @returns 时间窗口内的护理记录数组
 */
export function alignTimeWindow(
  order: Order,
  records: NursingRecord[],
  options: GapDetectionOptions = {}
): NursingRecord[] {
  const windowHours = options.windowHours || 24;
  const longTermWindowDays = options.longTermWindowDays || 7;

  // 确定时间窗口的起始和结束时间
  let windowStart: Date;
  let windowEnd: Date;

  if (order.orderType === 'long-term' && order.endTime) {
    // 长期医嘱：从开始时间到结束时间（或默认7天）
    windowStart = new Date(order.startTime);
    const endDate = order.endTime;
    const defaultEnd = new Date(order.startTime);
    defaultEnd.setDate(defaultEnd.getDate() + longTermWindowDays);
    windowEnd = endDate < defaultEnd ? endDate : defaultEnd;
  } else if (order.orderType === 'long-term') {
    // 长期医嘱但无结束时间：默认7天窗口
    windowStart = new Date(order.startTime);
    windowEnd = new Date(order.startTime);
    windowEnd.setDate(windowEnd.getDate() + longTermWindowDays);
  } else {
    // 临时/手术/检查医嘱：从开嘱时间往后 windowHours 小时
    windowStart = new Date(order.startTime);
    windowEnd = new Date(order.startTime.getTime() + windowHours * 60 * 60 * 1000);
  }

  // 筛选在时间窗口内的护理记录（针对同一患者）
  return records.filter(record => {
    // 必须同一患者
    if (record.patientId !== order.patientId) {
      return false;
    }
    // 记录时间在窗口内
    const recordTime = new Date(record.recordTime);
    return recordTime >= windowStart && recordTime <= windowEnd;
  });
}

/**
 * 使用预建索引对齐医嘱时间窗口（性能优化版）
 * @param order 医嘱对象
 * @param index 患者记录索引
 * @param options 缺口检测选项
 * @returns 时间窗口内的护理记录数组
 */
export function alignTimeWindowWithIndex(
  order: Order,
  index: PatientRecordIndex,
  options: GapDetectionOptions = {}
): NursingRecord[] {
  const windowHours = options.windowHours || 24;
  const longTermWindowDays = options.longTermWindowDays || 7;

  // 确定时间窗口的起始和结束时间
  let windowStart: Date;
  let windowEnd: Date;

  if (order.orderType === 'long-term' && order.endTime) {
    windowStart = new Date(order.startTime);
    const endDate = order.endTime;
    const defaultEnd = new Date(order.startTime);
    defaultEnd.setDate(defaultEnd.getDate() + longTermWindowDays);
    windowEnd = endDate < defaultEnd ? endDate : defaultEnd;
  } else if (order.orderType === 'long-term') {
    windowStart = new Date(order.startTime);
    windowEnd = new Date(order.startTime);
    windowEnd.setDate(windowEnd.getDate() + longTermWindowDays);
  } else {
    windowStart = new Date(order.startTime);
    windowEnd = new Date(order.startTime.getTime() + windowHours * 60 * 60 * 1000);
  }

  // 使用索引快速查找
  const patientRecords = index.recordsByPatient.get(order.patientId);
  if (!patientRecords || patientRecords.length === 0) {
    return [];
  }

  // 使用二分查找优化
  return binarySearchRecordsInWindow(patientRecords, windowStart, windowEnd);
}

/**
 * 检测对话缺口（沉默医嘱）
 * @param orders 医嘱数组
 * @param records 护理记录数组
 * @param options 缺口检测选项
 * @returns 缺口结果数组
 */
export function detectGaps(
  orders: Order[],
  records: NursingRecord[],
  options: GapDetectionOptions = {}
): GapResult[] {
  const windowHours = options.windowHours || 24;
  const mentionThreshold = options.mentionThreshold || 0.3;
  const results: GapResult[] = [];

  // 性能优化：预建患者记录索引
  const index = buildPatientRecordIndex(records);

  for (const order of orders) {
    // 1. 提取医嘱关键词
    const extractionResult = extractKeywords(order);
    const allKeywords = extractionResult.keywords;

    if (allKeywords.length === 0) {
      // 没有可提取的关键词，跳过
      continue;
    }

    // 2. 获取时间窗口内的护理记录（使用索引优化）
    const recordsInWindow = alignTimeWindowWithIndex(order, index, options);

    // 3. 检查是否有护理记录提及该医嘱
    let mentionedCount = 0;
    const matchedKeywordsList: string[] = [];

    for (const record of recordsInWindow) {
      const isMentioned = matchOrderToRecord(order, record, allKeywords);
      if (isMentioned) {
        mentionedCount++;
      }
    }

    // 4. 计算缺口等级
    const gapLevel = calculateGapLevel(
      mentionedCount,
      mentionedCount,
      recordsInWindow.length
    );

    // 5. 如果设置了只检测高等级缺口，跳过其他
    if (options.highGapLevelOnly && gapLevel !== 'high') {
      continue;
    }

    // 6. 生成缺口结果
    // 构建 orderId
    const orderId = `${order.patientId}-${order.admissionId}-${order.startTime.getTime()}`;

    // 判断是否提及（任何一条记录提及即算提及）
    const mentionedInRecords = mentionedCount > 0;

    // 收集匹配的关键词
    const matchedKeywords: string[] = [];
    if (mentionedInRecords) {
      for (const record of recordsInWindow) {
        const recordMatched = matchOrderToRecord(order, record, allKeywords);
        if (recordMatched) {
          // 这里可以收集更详细的匹配信息
        }
      }
    }

    const gapResult: GapResult = {
      orderId,
      patientId: order.patientId,
      admissionId: order.admissionId,
      orderContent: order.content,
      orderType: order.orderType,
      department: order.department,
      orderStartTime: order.startTime,
      orderEndTime: order.endTime,
      mentionedInRecords,
      matchedKeywords,
      allKeywords,
      recordsInWindow: recordsInWindow.length,
      mentionedRecordsCount: mentionedCount,
      gapLevel,
      reasons: [], // 原因推断由独立的 task 负责
    };

    results.push(gapResult);
  }

  // 按缺口等级排序：high > medium > low
  const levelOrder: Record<GapLevel, number> = { high: 0, medium: 1, low: 2 };
  results.sort((a, b) => levelOrder[a.gapLevel] - levelOrder[b.gapLevel]);

  return results;
}

/**
 * 批量检测缺口（分块处理，优化大数据量内存使用）
 * @param orders 医嘱数组
 * @param records 护理记录数组
 * @param options 缺口检测选项
 * @returns 所有缺口结果
 */
export function detectGapsInChunks(
  orders: Order[],
  records: NursingRecord[],
  options: GapDetectionOptions = {}
): GapResult[] {
  const chunkSize = options.chunkSize || 1000;
  const allResults: GapResult[] = [];

  // 预建患者记录索引（只建一次）
  const index = buildPatientRecordIndex(records);

  // 分块处理医嘱
  for (let i = 0; i < orders.length; i += chunkSize) {
    const chunk = orders.slice(i, i + chunkSize);
    const chunkResults = detectGapsChunk(chunk, records, options, index);
    allResults.push(...chunkResults);
  }

  return allResults;
}

/**
 * 检测一块医嘱的缺口（内部使用）
 */
function detectGapsChunk(
  orders: Order[],
  records: NursingRecord[],
  options: GapDetectionOptions,
  index: PatientRecordIndex
): GapResult[] {
  const results: GapResult[] = [];

  for (const order of orders) {
    const extractionResult = extractKeywords(order);
    const allKeywords = extractionResult.keywords;

    if (allKeywords.length === 0) {
      continue;
    }

    const recordsInWindow = alignTimeWindowWithIndex(order, index, options);

    let mentionedCount = 0;
    for (const record of recordsInWindow) {
      const isMentioned = matchOrderToRecord(order, record, allKeywords);
      if (isMentioned) {
        mentionedCount++;
      }
    }

    const gapLevel = calculateGapLevel(
      mentionedCount,
      mentionedCount,
      recordsInWindow.length
    );

    if (options.highGapLevelOnly && gapLevel !== 'high') {
      continue;
    }

    const orderId = `${order.patientId}-${order.admissionId}-${order.startTime.getTime()}`;
    const mentionedInRecords = mentionedCount > 0;
    const matchedKeywords: string[] = [];

    const gapResult: GapResult = {
      orderId,
      patientId: order.patientId,
      admissionId: order.admissionId,
      orderContent: order.content,
      orderType: order.orderType,
      department: order.department,
      orderStartTime: order.startTime,
      orderEndTime: order.endTime,
      mentionedInRecords,
      matchedKeywords,
      allKeywords,
      recordsInWindow: recordsInWindow.length,
      mentionedRecordsCount: mentionedCount,
      gapLevel,
      reasons: [],
    };

    results.push(gapResult);
  }

  return results;
}

/**
 * 批量检测缺口（对多患者数据）
 * @param ordersMap 患者ID到医嘱数组的映射
 * @param records 护理记录数组
 * @param options 缺口检测选项
 * @returns 所有缺口结果
 */
export function detectGapsBatch(
  ordersMap: Map<string, Order[]>,
  records: NursingRecord[],
  options: GapDetectionOptions = {}
): GapResult[] {
  const allResults: GapResult[] = [];

  // 预建索引
  const index = buildPatientRecordIndex(records);

  for (const [_patientId, orders] of ordersMap) {
    const gaps = detectGaps(orders, records, options);
    allResults.push(...gaps);
  }

  return allResults;
}

/**
 * 根据患者ID筛选缺口结果
 * @param gaps 所有缺口结果
 * @param patientId 患者ID
 * @returns 该患者的缺口结果
 */
export function filterGapsByPatient(gaps: GapResult[], patientId: string): GapResult[] {
  return gaps.filter(gap => gap.patientId === patientId);
}

/**
 * 根据科室筛选缺口结果
 * @param gaps 所有缺口结果
 * @param department 科室名称
 * @returns 该科室的缺口结果
 */
export function filterGapsByDepartment(gaps: GapResult[], department: string): GapResult[] {
  return gaps.filter(gap => gap.department === department);
}

/**
 * 统计缺口等级分布
 * @param gaps 缺口结果数组
 * @returns 各等级缺口数量
 */
export function countGapsByLevel(gaps: GapResult[]): Record<GapLevel, number> {
  return {
    high: gaps.filter(g => g.gapLevel === 'high').length,
    medium: gaps.filter(g => g.gapLevel === 'medium').length,
    low: gaps.filter(g => g.gapLevel === 'low').length,
  };
}
