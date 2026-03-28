/**
 * 对话缺口检测核心算法 - 单元测试
 */
import {
  detectGaps,
  alignTimeWindow,
  calculateGapLevel,
  filterGapsByPatient,
  filterGapsByDepartment,
  countGapsByLevel,
  GapResult,
} from '../analyzers/dialogueGapDetector';
import { Order } from '../types/order';
import { NursingRecord } from '../types/nursingRecord';

describe('dialogueGapDetector', () => {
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

  // ==================== calculateGapLevel 测试 ====================

  describe('calculateGapLevel', () => {
    it('应该返回 high 当时间窗口内没有任何护理记录', () => {
      expect(calculateGapLevel(0, 0, 0)).toBe('high');
    });

    it('应该返回 high 当没有任何提及且有护理记录存在', () => {
      expect(calculateGapLevel(0, 5, 5)).toBe('high');
    });

    it('应该返回 high 当提及率 < 30%', () => {
      // 2/10 = 0.2 < 0.3
      expect(calculateGapLevel(2, 10, 10)).toBe('high');
    });

    it('应该返回 medium 当提及率 30%-60%（不含60%）', () => {
      // 4/10 = 0.4
      expect(calculateGapLevel(4, 10, 10)).toBe('medium');
      // 2/5 = 0.4
      expect(calculateGapLevel(2, 5, 5)).toBe('medium');
    });

    it('应该返回 low 当提及率 >= 60%', () => {
      // 6/10 = 0.6
      expect(calculateGapLevel(6, 10, 10)).toBe('low');
      // 10/10 = 1.0
      expect(calculateGapLevel(10, 10, 10)).toBe('low');
    });
  });

  // ==================== alignTimeWindow 测试 ====================

  describe('alignTimeWindow', () => {
    it('应该返回空数组当没有护理记录', () => {
      const order = createOrder();
      const records: NursingRecord[] = [];
      const result = alignTimeWindow(order, records);
      expect(result).toHaveLength(0);
    });

    it('应该返回同一患者的护理记录', () => {
      const order = createOrder({
        patientId: 'P001',
        startTime: new Date('2026-03-20 08:00:00'),
      });
      const records = [
        createNursingRecord({
          patientId: 'P001',
          recordTime: new Date('2026-03-20 10:00:00'),
        }),
        createNursingRecord({
          patientId: 'P002', // 不同患者
          recordTime: new Date('2026-03-20 10:00:00'),
        }),
      ];
      const result = alignTimeWindow(order, records);
      expect(result).toHaveLength(1);
      expect(result[0].patientId).toBe('P001');
    });

    it('应该正确处理临时医嘱的时间窗口（默认24小时）', () => {
      const order = createOrder({
        orderType: 'temporary',
        startTime: new Date('2026-03-20 08:00:00'),
      });
      const records = [
        // 在24小时窗口内
        createNursingRecord({
          recordTime: new Date('2026-03-21 07:00:00'), // 23小时后
        }),
        // 在24小时窗口外
        createNursingRecord({
          recordTime: new Date('2026-03-21 10:00:00'), // 26小时后
        }),
      ];
      const result = alignTimeWindow(order, records);
      expect(result).toHaveLength(1);
    });

    it('应该正确处理长期医嘱的时间窗口（默认7天）', () => {
      const order = createOrder({
        orderType: 'long-term',
        startTime: new Date('2026-03-01 08:00:00'),
        endTime: new Date('2026-03-15 08:00:00'),
      });
      const records = [
        // 在7天窗口内
        createNursingRecord({
          recordTime: new Date('2026-03-05 08:00:00'),
        }),
        // 在7天窗口外
        createNursingRecord({
          recordTime: new Date('2026-03-20 08:00:00'),
        }),
      ];
      const result = alignTimeWindow(order, records);
      expect(result).toHaveLength(1);
    });

    it('应该支持自定义时间窗口', () => {
      const order = createOrder({
        orderType: 'temporary',
        startTime: new Date('2026-03-20 08:00:00'),
      });
      const records = [
        createNursingRecord({
          recordTime: new Date('2026-03-20 14:00:00'), // 6小时后
        }),
      ];
      const result = alignTimeWindow(order, records, { windowHours: 12 });
      expect(result).toHaveLength(1);

      const result2 = alignTimeWindow(order, records, { windowHours: 4 });
      expect(result2).toHaveLength(0);
    });
  });

  // ==================== detectGaps 测试 ====================

  describe('detectGaps', () => {
    it('应该返回空数组当没有医嘱', () => {
      const orders: Order[] = [];
      const records: NursingRecord[] = [];
      const result = detectGaps(orders, records);
      expect(result).toHaveLength(0);
    });

    it('应该检测到提及了医嘱的护理记录', () => {
      const orders = [
        createOrder({
          content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
          startTime: new Date('2026-03-20 08:00:00'),
        }),
      ];
      const records = [
        createNursingRecord({
          recordTime: new Date('2026-03-20 08:30:00'),
          content: '患者今日开始静脉抗感染治疗，给予注射用头孢呋辛钠输液，无不良反应',
        }),
      ];
      const result = detectGaps(orders, records);
      expect(result).toHaveLength(1);
      expect(result[0].mentionedInRecords).toBe(true);
    });

    it('应该检测到未提及医嘱的缺口', () => {
      const orders = [
        createOrder({
          content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
          startTime: new Date('2026-03-20 08:00:00'),
        }),
      ];
      const records = [
        createNursingRecord({
          recordTime: new Date('2026-03-20 08:30:00'),
          content: '患者一般状态良好，继续观察', // 没有提及头孢呋辛钠
        }),
      ];
      const result = detectGaps(orders, records);
      expect(result).toHaveLength(1);
      expect(result[0].mentionedInRecords).toBe(false);
      expect(result[0].gapLevel).toBe('high');
    });

    it('应该正确识别同一患者多条医嘱的缺口', () => {
      const orders = [
        createOrder({
          patientId: 'P001',
          orderType: 'long-term',
          content: '胰岛素注射液 12U qd 皮下注射',
          startTime: new Date('2026-03-18 07:00:00'),
        }),
        createOrder({
          patientId: 'P001',
          orderType: 'temporary',
          content: '快速血糖测定',
          startTime: new Date('2026-03-18 07:30:00'),
        }),
      ];
      const records = [
        // 第一条医嘱有提及
        createNursingRecord({
          patientId: 'P001',
          recordTime: new Date('2026-03-18 07:30:00'),
          content: '遵医嘱监测血糖，患者配合度高',
        }),
      ];
      const result = detectGaps(orders, records);
      expect(result).toHaveLength(2);

      // 按等级排序，high 在前
      expect(result[0].gapLevel).toBe('high');
    });

    it('应该只返回高等级缺口当设置 highGapLevelOnly', () => {
      const orders = [
        createOrder({
          patientId: 'P001',
          content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
          startTime: new Date('2026-03-20 08:00:00'),
        }),
        createOrder({
          patientId: 'P002',
          content: '胰岛素注射液 12U qd 皮下注射',
          startTime: new Date('2026-03-20 08:00:00'),
        }),
      ];
      const records = [
        // P001 有提及 -> low gap
        createNursingRecord({
          patientId: 'P001',
          recordTime: new Date('2026-03-20 08:30:00'),
          content: '患者今日开始静脉抗感染治疗，给予注射用头孢呋辛钠输液',
        }),
        // P002 无提及 -> high gap
        createNursingRecord({
          patientId: 'P002',
          recordTime: new Date('2026-03-20 08:30:00'),
          content: '患者一般状态良好',
        }),
      ];
      const result = detectGaps(orders, records, { highGapLevelOnly: true });
      expect(result).toHaveLength(1);
      expect(result[0].patientId).toBe('P002');
    });

    it('应该正确处理不同医嘱类型', () => {
      const orders = [
        createOrder({
          orderType: 'long-term',
          content: '奥美拉唑肠溶胶囊 20mg qd 口服',
          startTime: new Date('2026-03-15 08:00:00'),
        }),
        createOrder({
          orderType: 'examination',
          content: '胃镜检查',
          startTime: new Date('2026-03-16 09:00:00'),
        }),
      ];
      const records: NursingRecord[] = [];
      const result = detectGaps(orders, records);
      // 无护理记录，都应该是 high 缺口
      expect(result).toHaveLength(2);
      expect(result.every(r => r.gapLevel === 'high')).toBe(true);
    });

    it('应该正确返回 GapResult 的所有字段', () => {
      const order = createOrder({
        content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
        startTime: new Date('2026-03-20 08:00:00'),
        department: '呼吸内科',
      });
      const records = [createNursingRecord()];
      const result = detectGaps([order], records);

      expect(result[0]).toHaveProperty('orderId');
      expect(result[0]).toHaveProperty('patientId', 'P001');
      expect(result[0]).toHaveProperty('admissionId', 'A001');
      expect(result[0]).toHaveProperty('orderContent');
      expect(result[0]).toHaveProperty('orderType', 'long-term');
      expect(result[0]).toHaveProperty('department', '呼吸内科');
      expect(result[0]).toHaveProperty('orderStartTime');
      expect(result[0]).toHaveProperty('mentionedInRecords');
      expect(result[0]).toHaveProperty('gapLevel');
      expect(result[0]).toHaveProperty('reasons');
      expect(Array.isArray(result[0].reasons)).toBe(true);
    });
  });

  // ==================== 辅助函数测试 ====================

  describe('filterGapsByPatient', () => {
    it('应该按患者ID筛选缺口', () => {
      const gaps: GapResult[] = [
        { orderId: '1', patientId: 'P001', admissionId: 'A001', orderContent: '', orderType: 'long-term', department: '', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'high', reasons: [] } as GapResult,
        { orderId: '2', patientId: 'P002', admissionId: 'A002', orderContent: '', orderType: 'long-term', department: '', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'high', reasons: [] } as GapResult,
        { orderId: '3', patientId: 'P001', admissionId: 'A001', orderContent: '', orderType: 'long-term', department: '', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'medium', reasons: [] } as GapResult,
      ];
      const result = filterGapsByPatient(gaps, 'P001');
      expect(result).toHaveLength(2);
    });
  });

  describe('filterGapsByDepartment', () => {
    it('应该按科室筛选缺口', () => {
      const gaps: GapResult[] = [
        { orderId: '1', patientId: 'P001', admissionId: 'A001', orderContent: '', orderType: 'long-term', department: '呼吸内科', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'high', reasons: [] } as GapResult,
        { orderId: '2', patientId: 'P002', admissionId: 'A002', orderContent: '', orderType: 'long-term', department: '心内科', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'high', reasons: [] } as GapResult,
      ];
      const result = filterGapsByDepartment(gaps, '呼吸内科');
      expect(result).toHaveLength(1);
      expect(result[0].department).toBe('呼吸内科');
    });
  });

  describe('countGapsByLevel', () => {
    it('应该统计各等级缺口数量', () => {
      const gaps: GapResult[] = [
        { orderId: '1', patientId: 'P001', admissionId: 'A001', orderContent: '', orderType: 'long-term', department: '', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'high', reasons: [] } as GapResult,
        { orderId: '2', patientId: 'P002', admissionId: 'A002', orderContent: '', orderType: 'long-term', department: '', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'high', reasons: [] } as GapResult,
        { orderId: '3', patientId: 'P003', admissionId: 'A003', orderContent: '', orderType: 'long-term', department: '', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'medium', reasons: [] } as GapResult,
        { orderId: '4', patientId: 'P004', admissionId: 'A004', orderContent: '', orderType: 'long-term', department: '', orderStartTime: new Date(), mentionedInRecords: false, matchedKeywords: [], allKeywords: [], recordsInWindow: 0, mentionedRecordsCount: 0, gapLevel: 'low', reasons: [] } as GapResult,
      ];
      const result = countGapsByLevel(gaps);
      expect(result.high).toBe(2);
      expect(result.medium).toBe(1);
      expect(result.low).toBe(1);
    });
  });

  // ==================== 边界情况测试 ====================

  describe('边界情况', () => {
    it('应该处理无关键词的医嘱（跳过）', () => {
      const orders = [
        createOrder({
          content: '   ', // 纯空白，无法提取关键词
          startTime: new Date('2026-03-20 08:00:00'),
        }),
      ];
      const records = [createNursingRecord()];
      const result = detectGaps(orders, records);
      // 纯空白内容无法提取有效关键词，医嘱被跳过
      expect(result).toHaveLength(0);
    });

    it('应该处理医嘱关键词提取失败的情况', () => {
      const orders = [
        createOrder({
          content: '123 456', // 纯数字，无有效关键词
          startTime: new Date('2026-03-20 08:00:00'),
        }),
      ];
      const records = [createNursingRecord()];
      const result = detectGaps(orders, records);
      // 纯数字无法提取有效关键词，医嘱被跳过
      expect(result).toHaveLength(0);
    });
  });
});
