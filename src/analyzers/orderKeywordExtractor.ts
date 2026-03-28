/**
 * 医嘱关键词提取器
 * 从医嘱内容中提取可匹配的关键词（药品名、操作名称、剂量等）
 */
import { Order } from '../types/order';
import * as drugNames from '../data/drug-names.json';
import * as operationNames from '../data/operation-names.json';

export interface KeywordExtractionResult {
  keywords: string[];
  drugKeywords: string[];
  operationKeywords: string[];
  dosage?: string;
  frequency?: string;
  route?: string;
}

/**
 * 频率词汇表（用于提取给药频率）
 */
const FREQUENCY_PATTERNS: Array<{ pattern: RegExp; value: string }> = [
  { pattern: /qd/i, value: 'qd' },
  { pattern: /bid/i, value: 'bid' },
  { pattern: /tid/i, value: 'tid' },
  { pattern: /qid/i, value: 'qid' },
  { pattern: /q8h/i, value: 'q8h' },
  { pattern: /q12h/i, value: 'q12h' },
  { pattern: /qn/i, value: 'qn' },
  { pattern: /q2h/i, value: 'q2h' },
  { pattern: /q4h/i, value: 'q4h' },
  { pattern: /q6h/i, value: 'q6h' },
  { pattern: /prn/i, value: 'prn' },
  { pattern: /st/i, value: 'st' },
];

/**
 * 给药途径词汇表
 */
const ROUTE_PATTERNS: Array<{ pattern: RegExp; value: string }> = [
  { pattern: /静脉滴注/i, value: '静脉滴注' },
  { pattern: /静脉注射/i, value: '静脉注射' },
  { pattern: /皮下注射/i, value: '皮下注射' },
  { pattern: /肌肉注射/i, value: '肌肉注射' },
  { pattern: /口服/i, value: '口服' },
  { pattern: /雾化吸入/i, value: '雾化吸入' },
  { pattern: /外用/i, value: '外用' },
  { pattern: /局部用药/i, value: '局部用药' },
  { pattern: /泵入/i, value: '泵入' },
];

/**
 * 剂量单位词汇（用于去除剂量噪音）
 */
const DOSAGE_STOPWORDS = [
  'g', 'mg', 'ml', 'l', 'ug', 'μg',
  '片', '支', '瓶', '袋', '盒', '粒', '丸', '枚',
  'U', '万U',
  'qd', 'bid', 'tid', 'qid', 'q8h', 'q12h', 'q6h', 'q4h', 'q2h', 'qn', 'prn', 'st',
  'qd', 'once daily', 'twice daily', 'three times daily',
  '静脉滴注', '静脉注射', '皮下注射', '肌肉注射', '口服', '雾化吸入', '外用', '局部用药', '泵入',
  '每次', '每天', '隔日', '必要时', '立即', '睡前',
  '上午', '下午', '晚上', '早晨', '中午',
];

/**
 * 药物词库Set（O(1)查找）- 初始化时构建
 */
const DRUG_DICTIONARY_SET = new Set<string>();
/**
 * 药物词库规范化后Set（O(1)查找）
 */
const DRUG_DICTIONARY_NORMALIZED_SET = new Set<string>();
/**
 * 操作词库Set（O(1)查找）
 */
const OPERATION_DICTIONARY_SET = new Set<string>();
/**
 * 操作词库规范化后Set（O(1)查找）
 */
const OPERATION_DICTIONARY_NORMALIZED_SET = new Set<string>();

/**
 * 词库Sets是否已初始化
 */
let dictionaryInitialized = false;

/**
 * 初始化词库Sets（性能优化：避免每次查找都遍历数组）
 */
function initializeDictionarySets(): void {
  if (dictionaryInitialized) return;

  const drugs = (drugNames as any).drugs as string[];
  for (const drug of drugs) {
    DRUG_DICTIONARY_SET.add(drug);
    DRUG_DICTIONARY_NORMALIZED_SET.add(normalizeKeyword(drug));
  }

  const operations = (operationNames as any).operations as string[];
  for (const op of operations) {
    OPERATION_DICTIONARY_SET.add(op);
    OPERATION_DICTIONARY_NORMALIZED_SET.add(normalizeKeyword(op));
  }

  dictionaryInitialized = true;
}

/**
 * 规范化关键词（去除剂量、单位等噪音）
 * @param keyword 原始关键词
 * @returns 规范化后的关键词
 */
export function normalizeKeyword(keyword: string): string {
  let normalized = keyword.trim();

  // 转为小写
  normalized = normalized.toLowerCase();

  // 去除剂量数字（保留药品名/操作名）
  // 例如 "头孢呋辛钠 1.5g" -> "头孢呋辛钠"
  normalized = normalized.replace(/\d+\.?\d*\s*(g|mg|ml|l|ug|μg|u|万u)/gi, '');

  // 去除英文停用词（只在有空格分隔时去除，避免破坏中文连续字符串）
  const englishStopwords = ['qd', 'bid', 'tid', 'qid', 'q8h', 'q12h', 'q6h', 'q4h', 'q2h', 'qn', 'prn', 'st'];
  for (const sw of englishStopwords) {
    const regex = new RegExp(`\\s+${escapeRegExp(sw)}\\s*`, 'gi');
    normalized = normalized.replace(regex, ' ');
  }

  // 去除多余空格
  normalized = normalized.replace(/\s+/g, ' ').trim();

  return normalized;
}

/**
 * 转义正则表达式特殊字符
 */
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 检查药物名称是否在词库中（O(1)查找）
 */
function isDrugInDictionary(word: string): boolean {
  if (!dictionaryInitialized) initializeDictionarySets();

  const normalized = normalizeKeyword(word);

  // 先用规范化词直接查找（最快路径）
  if (DRUG_DICTIONARY_NORMALIZED_SET.has(normalized)) {
    return true;
  }

  // 部分匹配：检查规范化后的词库中是否有包含关�
  for (const dictNorm of DRUG_DICTIONARY_NORMALIZED_SET) {
    if (dictNorm.includes(normalized) || normalized.includes(dictNorm)) {
      return true;
    }
  }

  return false;
}

/**
 * 检查操作名称是否在词库中（O(1)查找）
 */
function isOperationInDictionary(word: string): boolean {
  if (!dictionaryInitialized) initializeDictionarySets();

  const normalized = normalizeKeyword(word);

  // 先用规范化词直接查找
  if (OPERATION_DICTIONARY_NORMALIZED_SET.has(normalized)) {
    return true;
  }

  // 部分匹配
  for (const dictNorm of OPERATION_DICTIONARY_NORMALIZED_SET) {
    if (dictNorm.includes(normalized) || normalized.includes(dictNorm)) {
      return true;
    }
  }

  return false;
}

/**
 * 提取频率信息
 */
function extractFrequency(content: string): string | undefined {
  for (const { pattern, value } of FREQUENCY_PATTERNS) {
    if (pattern.test(content)) {
      return value;
    }
  }
  return undefined;
}

/**
 * 提取给药途径
 */
function extractRoute(content: string): string | undefined {
  for (const { pattern, value } of ROUTE_PATTERNS) {
    if (pattern.test(content)) {
      return value;
    }
  }
  return undefined;
}

/**
 * 提取剂量
 */
function extractDosage(content: string): string | undefined {
  // 匹配如 "1.5g", "20mg", "100ml" 等
  const dosageMatch = content.match(/(\d+\.?\d*)\s*(g|mg|ml|l|ug|μg|u|万u)/i);
  if (dosageMatch) {
    return dosageMatch[0];
  }
  return undefined;
}

/**
 * 从医嘱内容中提取关键词
 * @param order 医嘱对象
 * @returns 关键词提取结果
 */
export function extractKeywords(order: Order): KeywordExtractionResult {
  // 确保词库已初始化
  if (!dictionaryInitialized) initializeDictionarySets();

  const content = order.content;
  const keywords: string[] = [];
  const drugKeywords: string[] = [];
  const operationKeywords: string[] = [];

  // 1. 提取药物名称（中文+英文）
  // 匹配模式：药名 + 剂量/规格
  const drugPattern = /[\u4e00-\u9fa5a-zA-Z]+(?:\s*[\d\.]+\s*(?:g|mg|ml|l|ug|μg|u|万u))?/g;
  const potentialDrugs = content.match(drugPattern) || [];

  for (const drug of potentialDrugs) {
    const normalized = normalizeKeyword(drug);
    if (normalized.length >= 2) {
      drugKeywords.push(normalized);
    }
  }

  // 2. 提取操作/检查名称
  // 常见操作关键词
  const operationIndicators = [
    '检查', '检验', '化验', '手术', '穿刺', '活检', '镜', '电图', 'CT', 'MRI',
    'X线', '超声', '扫描', '造影', '培养', '测定', '监测', '注射', '输液',
    '雾化', '换药', '拆线', '引流', '置管', '插管', '复苏', '抢救',
  ];

  for (const indicator of operationIndicators) {
    if (content.includes(indicator)) {
      // 提取包含该关键词的短语
      const idx = content.indexOf(indicator);
      const start = Math.max(0, idx - 6);
      const end = Math.min(content.length, idx + indicator.length + 6);
      const phrase = content.substring(start, end).trim();
      const normalized = normalizeKeyword(phrase);

      if (normalized.length >= 2 && !operationKeywords.includes(normalized)) {
        operationKeywords.push(normalized);
      }
    }
  }

  // 3. 根据医嘱类型添加特定关键词
  switch (order.orderType) {
    case 'long-term':
      // 长期医嘱：提取药物名称和频率
      break;
    case 'temporary':
      // 临时医嘱：提取操作和检查
      break;
    case 'operation':
      // 手术医嘱：提取手术名称
      if (content.includes('术')) {
        const idx = content.indexOf('术');
        const phrase = content.substring(Math.max(0, idx - 8), idx + 1);
        const normalized = normalizeKeyword(phrase);
        if (normalized.length >= 2 && !operationKeywords.includes(normalized)) {
          operationKeywords.push(normalized);
        }
      }
      break;
    case 'examination':
      // 检查医嘱：提取检查名称
      const examIndicators = ['检查', '检验', '化验', 'CT', 'MRI', 'X线', '超声', '心电图', '电图'];
      for (const indicator of examIndicators) {
        if (content.includes(indicator)) {
          const idx = content.indexOf(indicator);
          const start = Math.max(0, idx - 4);
          const phrase = content.substring(start, idx + indicator.length);
          const normalized = normalizeKeyword(phrase);
          if (normalized.length >= 2 && !operationKeywords.includes(normalized)) {
            operationKeywords.push(normalized);
          }
        }
      }
      break;
  }

  // 4. 合并关键词（去重）
  const allKeywords = new Set<string>();

  // 添加药物关键词
  for (const drug of drugKeywords) {
    // 检查是否在词库中，或者长度较长（可能是完整药名）
    if (isDrugInDictionary(drug) || drug.length >= 4) {
      allKeywords.add(drug);
    } else if (drug.length >= 3 && !['注射', '口服', '滴注', '吸入'].includes(drug)) {
      // 中等长度可能是药名（排除常见的途径词）
      allKeywords.add(drug);
    }
  }

  // 添加操作关键词
  for (const op of operationKeywords) {
    if (op.length >= 2) {
      allKeywords.add(op);
    }
  }

  // 5. 提取频率和途径
  const frequency = extractFrequency(content);
  const route = extractRoute(content);
  const dosage = extractDosage(content);

  return {
    keywords: Array.from(allKeywords),
    drugKeywords: drugKeywords,
    operationKeywords: operationKeywords,
    frequency,
    route,
    dosage,
  };
}

/**
 * 批量提取关键词（优化：共享词库初始化）
 */
export function extractKeywordsBatch(orders: Order[]): KeywordExtractionResult[] {
  // 预初始化词库（只执行一次）
  if (!dictionaryInitialized) initializeDictionarySets();

  return orders.map(order => extractKeywords(order));
}
