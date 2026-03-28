/**
 * 缺口原因推断器 - 单元测试
 */
import {
  inferReasons,
  inferReasonsForGaps,
  getConfidenceLevel,
  summarizeReasons,
  GapReason,
} from '../analyzers/gapReasonInferrer';
import { GapResult } from '../analyzers/dialogueGapDetector';
import { Order } from '../types/order';
import { NursingRecord } from '../types/nursingRecord';

describe('gapReasonInferrer', () => {
  // ==================== 测试数据准备 ====================

  /** 创建医嘱对象 */
  function createOrder(overrides: Partial<Order> = {}): Order {
    return {
      patientId: 'P001',
      admissionId: 'A001',
      orderType: 'long-term',
      content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
      startTime: new Date('2026-03-20 08:00:00'),
      department: '呼吸内科',
      ...overrides,
    };
  }

  /** 创建护理记录对象 */
  function createNursingRecord(overrides: Partial<NursingRecord> = {}): NursingRecord {
    return {
      patientId: 'P001',
      admissionId: 'A001',
      recordTime: new Date('2026-03-20 08:30:00'),
      content: '患者今日开始静脉抗感染治疗，给予注射用头孢呋辛钠输液，无不良反应',
      nurseId: 'N001',
      ...overrides,
    };
  }

  /** 创建缺口结果对象 */
  function createGapResult(overrides: Partial<GapResult> = {}): GapResult {
    return {
      orderId: 'P001-A001-1710902400000',
      patientId: 'P001',
      admissionId: 'A001',
      orderContent: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
      orderType: 'long-term',
      department: '呼吸内科',
      orderStartTime: new Date('2026-03-20 08:00:00'),
      orderEndTime: new Date('2026-03-27 08:00:00'),
      mentionedInRecords: false,
      matchedKeywords: [],
      allKeywords: ['头孢呋辛钠', '静脉滴注', 'q8h'],
      recordsInWindow: 0,
      mentionedRecordsCount: 0,
      gapLevel: 'high',
      reasons: [],
      ...overrides,
    };
  }

  // ==================== inferReasons 测试 ====================

  describe('inferReasons', () => {
    it('应该返回空数组当 gap.mentionedInRecords 为 true', () => {
      const gap = createGapResult({ mentionedInRecords: true });
      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [createNursingRecord()];

      const result = inferReasons(gap, orders, records);
      expect(result).toHaveLength(0);
    });

    it('应该推断出「执行了未记录」当时间窗口内有其他护理记录但未提及医嘱', () => {
      const gap = createGapResult({
        gapLevel: 'high',
        allKeywords: ['头孢呋辛钠', '静脉'],
        recordsInWindow: 3,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [
        createNursingRecord({
          recordTime: new Date('2026-03-20 09:00:00'),
          content: '患者一般状态良好，继续观察', // 未提及头孢呋辛钠
        }),
        createNursingRecord({
          recordTime: new Date('2026-03-20 12:00:00'),
          content: '体温正常，无特殊不适', // 未提及
        }),
        createNursingRecord({
          recordTime: new Date('2026-03-20 18:00:00'),
          content: '夜间睡眠尚可', // 未提及
        }),
      ];

      const result = inferReasons(gap, orders, records);

      // 应该包含「执行了未记录」的原因
      const executedNotRecorded = result.find(r => r.reason.includes('执行了未记录'));
      expect(executedNotRecorded).toBeDefined();
      expect(executedNotRecorded!.confidence).toBeGreaterThan(0);
      expect(executedNotRecorded!.evidence.length).toBeGreaterThan(0);
    });

    it('应该推断出「未执行或漏记录」当时间窗口内无护理记录', () => {
      const gap = createGapResult({
        gapLevel: 'high',
        recordsInWindow: 0,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [];

      const result = inferReasons(gap, orders, records);

      // 应该包含「未执行或漏记录」的原因
      const notExecuted = result.find(r => r.reason.includes('未执行') || r.reason.includes('漏记录'));
      expect(notExecuted).toBeDefined();
      expect(notExecuted!.confidence).toBeGreaterThan(0);
    });

    it('应该推断出长期医嘱特有的原因', () => {
      const gap = createGapResult({
        orderType: 'long-term',
        gapLevel: 'high',
        recordsInWindow: 5,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder({ orderType: 'long-term' })];
      const records: NursingRecord[] = [
        createNursingRecord({ recordTime: new Date('2026-03-20 10:00:00'), content: '继续观察' }),
        createNursingRecord({ recordTime: new Date('2026-03-20 14:00:00'), content: '无特殊' }),
        createNursingRecord({ recordTime: new Date('2026-03-20 18:00:00'), content: '夜间平稳' }),
        createNursingRecord({ recordTime: new Date('2026-03-21 08:00:00'), content: '晨间检查' }),
        createNursingRecord({ recordTime: new Date('2026-03-21 14:00:00'), content: '状态稳定' }),
      ];

      const result = inferReasons(gap, orders, records);

      // 应该包含长期医嘱相关的原因
      const longTermReason = result.find(r => r.reason.includes('长期医嘱'));
      expect(longTermReason).toBeDefined();
    });

    it('应该推断出临时医嘱特有的原因', () => {
      const gap = createGapResult({
        orderType: 'temporary',
        gapLevel: 'high',
        recordsInWindow: 0,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder({ orderType: 'temporary' })];
      const records: NursingRecord[] = [];

      const result = inferReasons(gap, orders, records);

      // 应该包含临时医嘱相关的原因
      const tempReason = result.find(r => r.reason.includes('临时医嘱'));
      expect(tempReason).toBeDefined();
    });

    it('应该推断出手术医嘱特有的原因', () => {
      const gap = createGapResult({
        orderType: 'operation',
        gapLevel: 'high',
        recordsInWindow: 0,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder({ orderType: 'operation' })];
      const records: NursingRecord[] = [];

      const result = inferReasons(gap, orders, records);

      // 应该包含手术医嘱相关的原因
      const opReason = result.find(r => r.reason.includes('手术医嘱'));
      expect(opReason).toBeDefined();
    });

    it('应该推断出检查医嘱特有的原因', () => {
      const gap = createGapResult({
        orderType: 'examination',
        gapLevel: 'high',
        recordsInWindow: 0,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder({ orderType: 'examination' })];
      const records: NursingRecord[] = [];

      const result = inferReasons(gap, orders, records);

      // 应该包含检查医嘱相关的原因
      const examReason = result.find(r => r.reason.includes('检查医嘱'));
      expect(examReason).toBeDefined();
    });

    it('应该按可信度降序排列结果', () => {
      const gap = createGapResult({
        gapLevel: 'high',
        recordsInWindow: 2,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [
        createNursingRecord({ content: '患者一般状态良好' }),
        createNursingRecord({ content: '继续观察' }),
      ];

      const result = inferReasons(gap, orders, records);

      // 验证结果按可信度降序排列
      for (let i = 1; i < result.length; i++) {
        expect(result[i - 1].confidence).toBeGreaterThanOrEqual(result[i].confidence);
      }
    });

    it('应该返回包含 evidence 字段的原因', () => {
      const gap = createGapResult({
        gapLevel: 'high',
        recordsInWindow: 1,
        mentionedRecordsCount: 0,
        allKeywords: ['胰岛素', '皮下注射'],
      });

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [
        createNursingRecord({ content: '患者血糖稳定' }),
      ];

      const result = inferReasons(gap, orders, records);

      for (const reason of result) {
        expect(reason).toHaveProperty('reason');
        expect(reason).toHaveProperty('confidence');
        expect(reason).toHaveProperty('evidence');
        expect(Array.isArray(reason.evidence)).toBe(true);
        expect(reason.confidence).toBeGreaterThanOrEqual(0);
        expect(reason.confidence).toBeLessThanOrEqual(1);
      }
    });

    it('应该正确处理关键词未匹配的情况', () => {
      const gap = createGapResult({
        gapLevel: 'medium',
        allKeywords: ['头孢呋辛钠', '静脉滴注'],
        matchedKeywords: [],
        recordsInWindow: 2,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [
        createNursingRecord({ content: '患者今日输液治疗' }),
        createNursingRecord({ content: '输液后无不适' }),
      ];

      const result = inferReasons(gap, orders, records);

      // 应该包含关键词未匹配的原因
      const keywordReason = result.find(r => r.reason.includes('关键词') || r.reason.includes('匹配'));
      expect(keywordReason).toBeDefined();
    });

    it('应该正确处理急诊科科室的特殊推断', () => {
      const gap = createGapResult({
        department: '急诊科',
        gapLevel: 'high',
        recordsInWindow: 0,
      });

      const orders: Order[] = [createOrder({ department: '急诊科' })];
      const records: NursingRecord[] = [];

      const result = inferReasons(gap, orders, records);

      // 应该包含急诊科特殊的原因
      const emergencyReason = result.find(r => r.reason.includes('急诊'));
      expect(emergencyReason).toBeDefined();
    });

    it('应该正确处理ICU科室的特殊推断', () => {
      const gap = createGapResult({
        department: 'ICU',
        gapLevel: 'high',
        recordsInWindow: 0,
      });

      const orders: Order[] = [createOrder({ department: 'ICU' })];
      const records: NursingRecord[] = [];

      const result = inferReasons(gap, orders, records);

      // 应该包含ICU特殊的原因
      const icuReason = result.find(r => r.reason.includes('ICU'));
      expect(icuReason).toBeDefined();
    });
  });

  // ==================== inferReasonsForGaps 测试 ====================

  describe('inferReasonsForGaps', () => {
    it('应该为已提及的缺口清空原因列表', () => {
      const gaps: GapResult[] = [
        createGapResult({ mentionedInRecords: true, reasons: ['旧原因'] }),
      ];

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [createNursingRecord()];

      const result = inferReasonsForGaps(gaps, orders, records);

      expect(result[0].reasons).toHaveLength(0);
    });

    it('应该为未提及的缺口填充原因列表', () => {
      const gaps: GapResult[] = [
        createGapResult({ mentionedInRecords: false, gapLevel: 'high', recordsInWindow: 0 }),
      ];

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [];

      const result = inferReasonsForGaps(gaps, orders, records);

      expect(result[0].reasons.length).toBeGreaterThan(0);
      // reasons 应该是字符串数组
      expect(result[0].reasons.every(r => typeof r === 'string')).toBe(true);
    });

    it('应该批量处理多个缺口', () => {
      const gaps: GapResult[] = [
        createGapResult({ orderId: '1', mentionedInRecords: false, gapLevel: 'high', recordsInWindow: 0 }),
        createGapResult({ orderId: '2', mentionedInRecords: true, gapLevel: 'low' }),
        createGapResult({ orderId: '3', mentionedInRecords: false, gapLevel: 'medium', recordsInWindow: 2 }),
      ];

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [
        createNursingRecord({ content: '观察患者' }),
        createNursingRecord({ content: '继续护理' }),
      ];

      const result = inferReasonsForGaps(gaps, orders, records);

      expect(result).toHaveLength(3);
      // 第一个和第三个应该有待推断的原因
      expect(result[0].reasons.length).toBeGreaterThan(0);
      // 第二个已提及，应该为空
      expect(result[1].reasons).toHaveLength(0);
      expect(result[2].reasons.length).toBeGreaterThan(0);
    });
  });

  // ==================== getConfidenceLevel 测试 ====================

  describe('getConfidenceLevel', () => {
    it('应该返回 high 当 confidence >= 0.7', () => {
      expect(getConfidenceLevel(0.7)).toBe('high');
      expect(getConfidenceLevel(0.8)).toBe('high');
      expect(getConfidenceLevel(1.0)).toBe('high');
    });

    it('应该返回 medium 当 0.5 <= confidence < 0.7', () => {
      expect(getConfidenceLevel(0.5)).toBe('medium');
      expect(getConfidenceLevel(0.6)).toBe('medium');
      expect(getConfidenceLevel(0.69)).toBe('medium');
    });

    it('应该返回 low 当 confidence < 0.5', () => {
      expect(getConfidenceLevel(0.0)).toBe('low');
      expect(getConfidenceLevel(0.3)).toBe('low');
      expect(getConfidenceLevel(0.49)).toBe('low');
    });
  });

  // ==================== summarizeReasons 测试 ====================

  describe('summarizeReasons', () => {
    it('应该正确汇总相同原因类别', () => {
      const reasons: GapReason[] = [
        { reason: '执行了未记录的情况1', confidence: 0.7, evidence: [] },
        { reason: '执行了未记录的情况2', confidence: 0.6, evidence: [] },
        { reason: '未执行或漏记录', confidence: 0.5, evidence: [] },
      ];

      const result = summarizeReasons(reasons);

      // "执行了未记录的" 开头的原因应该被合并
      const executedKey = Object.keys(result).find(k => k.includes('执行了未记录'));
      expect(executedKey).toBeDefined();
      expect(result[executedKey!].count).toBe(2);
      expect(result[executedKey!].avgConfidence).toBeCloseTo(0.65);
    });

    it('应该正确计算平均可信度', () => {
      const reasons: GapReason[] = [
        { reason: '测试原因类别1', confidence: 0.8, evidence: [] },
        { reason: '测试原因类别1', confidence: 0.4, evidence: [] },
      ];

      const result = summarizeReasons(reasons);

      const key = Object.keys(result).find(k => k.includes('测试原因类别1'));
      expect(key).toBeDefined();
      expect(result[key!].avgConfidence).toBeCloseTo(0.6);
    });

    it('应该返回空对象当输入为空数组', () => {
      const result = summarizeReasons([]);
      expect(Object.keys(result)).toHaveLength(0);
    });
  });

  // ==================== 边界情况测试 ====================

  describe('边界情况', () => {
    it('应该处理空 allOrders 和 allRecords', () => {
      const gap = createGapResult({
        gapLevel: 'high',
        recordsInWindow: 0,
      });

      const result = inferReasons(gap, [], []);

      // 仍应返回推断结果
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
    });

    it('应该处理医嘱关键词为空的情况', () => {
      const gap = createGapResult({
        gapLevel: 'high',
        allKeywords: [],
        recordsInWindow: 5,
        mentionedRecordsCount: 0,
      });

      const orders: Order[] = [createOrder()];
      const records: NursingRecord[] = [
        createNursingRecord({ content: '患者一般状态良好' }),
      ];

      const result = inferReasons(gap, orders, records);

      expect(Array.isArray(result)).toBe(true);
    });

    it('应该处理没有 endTime 的医嘱', () => {
      const gap = createGapResult({
        orderEndTime: undefined,
        gapLevel: 'high',
        recordsInWindow: 0,
      });

      const orders: Order[] = [createOrder({ endTime: undefined })];
      const records: NursingRecord[] = [];

      const result = inferReasons(gap, orders, records);

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
    });
  });
});
