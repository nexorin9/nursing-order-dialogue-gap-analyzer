/**
 * 护理记录NLP语义分析器
 * 从护理记录文本中提取已提及的医嘱关键词，判断护理记录是否提及了某条医嘱
 */
import { Order } from '../types/order';
import { NursingRecord } from '../types/nursingRecord';
import { normalizeKeyword } from './orderKeywordExtractor';

export interface MentionedKeywords {
  /** 所有匹配的关键词 */
  keywords: string[];
  /** 药物关键词匹配列表 */
  drugKeywords: string[];
  /** 操作关键词匹配列表 */
  operationKeywords: string[];
  /** 匹配度分数 (0-1) */
  matchScore: number;
}

/**
 * 中文分词简单实现（正向最大匹配）
 */
const STOPWORDS = new Set([
  '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个',
  '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好',
  '自己', '这', '那', '他', '她', '它', '们', '这个', '那个', '什么', '怎么',
  '现', '已', '经', '为', '做',
  '给', '于', '对', '与', '及', '等', '按', '遵', '医嘱', '执行', '护理',
  '记录', '观察', '监测', '注意', '神志', '精神', '状态',
  '呼吸道', '通畅', '管道', '引流量',
  '颜色', '性', '量', '滴', '次',
]);

/**
 * 判断字符是否为中文
 */
function isChinese(char: string): boolean {
  return /[\u4e00-\u9fa5]/.test(char);
}

/**
 * 简单中文分词（正向最大匹配 + 英文单词边界）
 */
function tokenize(text: string): string[] {
  const tokens: string[] = [];

  // 首先处理英文和数字混合的词
  // 将 "36.5℃" 这样的温度处理为单独token
  // 将 "72次/分" 这样的单位处理为单独token

  // 先用空格和标点分割
  const segments = text.split(/[\s,，、。.、:：;；()（）]+/);

  for (let segment of segments) {
    if (!segment) continue;

    // 检查是否是纯英文/数字token（如 "CT", "ml", "mg" 等）
    if (/^[a-zA-Z0-9.]+$/.test(segment)) {
      tokens.push(segment.toLowerCase());
      continue;
    }

    // 处理中英文混合
    let currentToken = '';
    for (const char of segment) {
      if (isChinese(char)) {
        if (currentToken) {
          tokens.push(currentToken.toLowerCase());
          currentToken = '';
        }
        // 收集连续的中文字符
        currentToken += char;
      } else if (/[a-zA-Z]/.test(char)) {
        if (currentToken && !isChinese(currentToken[currentToken.length - 1])) {
          // 前面是英文，继续
          currentToken += char;
        } else if (currentToken) {
          // 前面是中文或其他字符
          if (isChinese(currentToken[currentToken.length - 1]) && currentToken.length > 0) {
            // 保存前一个中文token
            tokens.push(currentToken.toLowerCase());
          }
          currentToken = char;
        } else {
          currentToken = char;
        }
      } else {
        // 其他字符（数字、符号等）
        if (currentToken) {
          tokens.push(currentToken.toLowerCase());
          currentToken = '';
        }
        // 数字+单位作为一个token
        if (/[0-9]/.test(char)) {
          currentToken = char;
        }
      }
    }

    if (currentToken) {
      tokens.push(currentToken.toLowerCase());
    }
  }

  return tokens;
}

/**
 * 模糊匹配函数 - 返回匹配度分数 (0-1)
 * 基于字符级编辑距离和包含关系
 */
export function fuzzyMatch(text: string, keyword: string): number {
  const normalizedText = normalizeKeyword(text).toLowerCase();
  const normalizedKeyword = normalizeKeyword(keyword).toLowerCase();

  // 1. 完全包含关系
  if (normalizedText.includes(normalizedKeyword)) {
    return 1.0;
  }

  // 2. 关键词包含文本（反向匹配）
  if (normalizedKeyword.includes(normalizedText) && normalizedText.length >= 2) {
    return 0.9;
  }

  // 3. 基于字符级的编辑距离相似度
  const similarity = calculateStringSimilarity(normalizedText, normalizedKeyword);
  if (similarity > 0.6) {
    return similarity;
  }

  // 4. 分词后的交集匹配
  const textTokens = tokenize(normalizedText);
  const keywordTokens = tokenize(normalizedKeyword);

  // 过滤停用词
  const filteredTextTokens = textTokens.filter(t => t.length >= 2 && !STOPWORDS.has(t));
  const filteredKeywordTokens = keywordTokens.filter(t => t.length >= 2 && !STOPWORDS.has(t));

  if (filteredKeywordTokens.length === 0) {
    return 0;
  }

  let matchCount = 0;
  for (const kt of filteredKeywordTokens) {
    for (const tt of filteredTextTokens) {
      if (tt.includes(kt) || kt.includes(tt)) {
        matchCount++;
        break;
      }
    }
  }

  const tokenMatchRatio = matchCount / filteredKeywordTokens.length;
  if (tokenMatchRatio > 0.5) {
    return tokenMatchRatio * 0.8;
  }

  return 0;
}

/**
 * 计算两个字符串的相似度（简单编辑距离）
 */
function calculateStringSimilarity(str1: string, str2: string): number {
  const len1 = str1.length;
  const len2 = str2.length;

  if (len1 === 0 && len2 === 0) return 1;
  if (len1 === 0 || len2 === 0) return 0;

  // 构建 DP 表
  const matrix: number[][] = [];

  for (let i = 0; i <= len1; i++) {
    matrix[i] = [];
    for (let j = 0; j <= len2; j++) {
      if (i === 0) {
        matrix[i][j] = j;
      } else if (j === 0) {
        matrix[i][j] = i;
      } else {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,      // 删除
          matrix[i][j - 1] + 1,      // 插入
          matrix[i - 1][j - 1] + cost // 替换
        );
      }
    }
  }

  const distance = matrix[len1][len2];
  const maxLen = Math.max(len1, len2);
  return 1 - distance / maxLen;
}

/**
 * 分析护理记录文本，提取已提及的关键词
 * @param text 护理记录文本内容
 * @returns 提及的关键词结构
 */
export function analyzeNursingText(text: string): MentionedKeywords {
  const drugKeywords: string[] = [];
  const operationKeywords: string[] = [];
  const allKeywords: string[] = [];

  // 分词处理
  const tokens = tokenize(text);

  // 过滤停用词，收集有意义的 tokens
  const filteredTokens = tokens.filter(t => t.length >= 1 && !STOPWORDS.has(t) && !/^\d+$/.test(t));

  // 检查每个 token 是否匹配药物或操作关键词
  // 这部分在实际使用中会结合医嘱关键词进行匹配
  // 这里我们收集所有有意义的 tokens
  for (const token of filteredTokens) {
    if (token.length >= 1) {
      allKeywords.push(token);
    }
  }

  return {
    keywords: allKeywords,
    drugKeywords,
    operationKeywords,
    matchScore: 0,
  };
}

/**
 * 检查护理记录是否提及了某医嘱
 * @param order 医嘱对象
 * @param record 护理记录
 * @param keywords 医嘱关键词列表
 * @returns 是否提及
 */
export function matchOrderToRecord(
  order: Order,
  record: NursingRecord,
  keywords: string[]
): boolean {
  if (keywords.length === 0) {
    return false;
  }

  const text = record.content;
  const normalizedText = normalizeKeyword(text).toLowerCase();

  let hasMatch = false;
  let totalScore = 0;
  let matchCount = 0;

  for (const keyword of keywords) {
    const score = fuzzyMatch(normalizedText, keyword);
    if (score > 0) {
      totalScore += score;
      matchCount++;
    }
  }

  // 如果有关键词匹配，且匹配度超过阈值，认为已提及
  if (matchCount > 0) {
    const avgScore = totalScore / keywords.length;
    // 至少 30% 的关键词匹配，且平均分数 > 0.3
    const coverageRatio = matchCount / keywords.length;
    hasMatch = coverageRatio >= 0.3 && avgScore >= 0.3;
  }

  return hasMatch;
}

/**
 * 获取护理记录中匹配的关键词列表
 * @param text 护理记录文本
 * @param keywords 医嘱关键词列表
 * @returns 匹配上的关键词
 */
export function getMatchedKeywords(text: string, keywords: string[]): string[] {
  const matched: string[] = [];
  const normalizedText = normalizeKeyword(text).toLowerCase();

  for (const keyword of keywords) {
    const score = fuzzyMatch(normalizedText, keyword);
    if (score > 0) {
      matched.push(keyword);
    }
  }

  return matched;
}

/**
 * 批量分析护理记录
 */
export function analyzeNursingRecords(
  records: NursingRecord[],
  keywordsMap: Map<string, string[]> // orderId -> keywords
): Map<string, string[]> {
  const result = new Map<string, string[]>();

  for (const record of records) {
    for (const [orderId, keywords] of keywordsMap) {
      const matched = getMatchedKeywords(record.content, keywords);
      if (matched.length > 0) {
        result.set(`${orderId}-${record.recordTime.getTime()}`, matched);
      }
    }
  }

  return result;
}
