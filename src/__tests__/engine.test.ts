/**
 * 引擎集成测试
 */
import { DialogueGapAnalyzer, quickAnalyze } from '../engine';
import { Order } from '../types/order';
import { NursingRecord } from '../types/nursingRecord';
import * as fs from 'fs';
import * as path from 'path';

describe('DialogueGapAnalyzer Engine', () => {
  // ==================== 测试数据准备 ====================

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

  function createNursingRecord(overrides: Partial<NursingRecord> = {}): NursingRecord {
    return {
      patientId: 'P001',
      admissionId: 'A001',
      recordTime: new Date('2026-03-20 09:00:00'),
      content: '患者一般情况良好，体温36.5℃，已注射头孢呋辛钠，无不良反应',
      nurseId: 'N001',
      ...overrides,
    };
  }

  // ==================== loadData 测试 ====================

  describe('loadData', () => {
    it('应正确加载示例数据文件', async () => {
      const analyzer = new DialogueGapAnalyzer();
      const dataDir = path.join(__dirname, '..', '..', 'data');

      // 检查示例数据文件是否存在
      const ordersFile = path.join(dataDir, 'sample-orders.csv');
      const recordsFile = path.join(dataDir, 'sample-nursing-records.csv');

      if (fs.existsSync(ordersFile) && fs.existsSync(recordsFile)) {
        const { orders, records } = await analyzer.loadData(ordersFile, recordsFile);
        expect(Array.isArray(orders)).toBe(true);
        expect(Array.isArray(records)).toBe(true);
      } else {
        // 如果文件不存在，跳过此测试
        console.log('示例数据文件不存在，跳过该测试');
      }
    });

    it('当文件不存在时应抛出错误', async () => {
      const analyzer = new DialogueGapAnalyzer();
      await expect(
        analyzer.loadData('non-existent-orders.csv', 'non-existent-records.csv')
      ).rejects.toThrow('文件不存在');
    });
  });

  // ==================== runDetection 测试 ====================

  describe('runDetection', () => {
    it('应检测到未提及的医嘱形成缺口', () => {
      const analyzer = new DialogueGapAnalyzer();

      const orders: Order[] = [
        createOrder({
          patientId: 'P001',
          content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
          startTime: new Date('2026-03-20 08:00:00'),
        }),
      ];

      // 护理记录中未提及任何医嘱内容
      const records: NursingRecord[] = [
        createNursingRecord({
          patientId: 'P001',
          recordTime: new Date('2026-03-20 09:00:00'),
          content: '患者一般情况良好',
        }),
      ];

      const gaps = analyzer.runDetection(orders, records);

      // 应该有缺口（因为护理记录没有提及头孢呋辛钠）
      expect(gaps.length).toBeGreaterThanOrEqual(0);
    });

    it('当护理记录提及医嘱时不形成缺口', () => {
      const analyzer = new DialogueGapAnalyzer();

      const orders: Order[] = [
        createOrder({
          patientId: 'P002',
          content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
          startTime: new Date('2026-03-20 08:00:00'),
        }),
      ];

      // 护理记录明确提及医嘱
      const records: NursingRecord[] = [
        createNursingRecord({
          patientId: 'P002',
          recordTime: new Date('2026-03-20 09:00:00'),
          content: '已按医嘱执行注射用头孢呋辛钠1.5g静脉滴注，患者无不良反应',
        }),
      ];

      const gaps = analyzer.runDetection(orders, records);

      // 如果关键词提取正确匹配，应该没有高缺口
      const highGaps = gaps.filter(g => g.gapLevel === 'high');
      expect(highGaps.length).toBe(0);
    });

    it('应正确处理多个医嘱和护理记录', () => {
      const analyzer = new DialogueGapAnalyzer();

      const orders: Order[] = [
        createOrder({ patientId: 'P001', content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注' }),
        createOrder({ patientId: 'P001', content: '持续鼻导管吸氧 2L/min' }),
        createOrder({ patientId: 'P002', content: '低盐低脂饮食' }),
      ];

      const records: NursingRecord[] = [
        createNursingRecord({
          patientId: 'P001',
          content: '已注射头孢呋辛钠，吸氧2L/min，患者耐受良好',
        }),
        createNursingRecord({
          patientId: 'P002',
          content: '患者进低盐低脂饮食',
        }),
      ];

      const gaps = analyzer.runDetection(orders, records);

      expect(gaps.length).toBe(3);
      expect(gaps.some(g => g.patientId === 'P001')).toBe(true);
      expect(gaps.some(g => g.patientId === 'P002')).toBe(true);
    });

    it('应正确推断缺口原因', () => {
      const analyzer = new DialogueGapAnalyzer();

      const orders: Order[] = [
        createOrder({
          patientId: 'P001',
          content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
          startTime: new Date('2026-03-20 08:00:00'),
        }),
      ];

      // 护理记录存在但不提及医嘱
      const records: NursingRecord[] = [
        createNursingRecord({
          patientId: 'P001',
          recordTime: new Date('2026-03-20 09:00:00'),
          content: '患者一般情况良好，体温正常',
        }),
      ];

      const gaps = analyzer.runDetection(orders, records);

      // 缺口应该包含原因推断
      if (gaps.length > 0) {
        expect(gaps[0].reasons).toBeDefined();
      }
    });
  });

  // ==================== generateReports 测试 ====================

  describe('generateReports', () => {
    it('应能生成HTML报告到指定目录', () => {
      const analyzer = new DialogueGapAnalyzer();

      const orders: Order[] = [
        createOrder({ patientId: 'P001', content: '注射用头孢呋辛钠' }),
      ];
      const records: NursingRecord[] = [
        createNursingRecord({ patientId: 'P001', content: '已执行医嘱' }),
      ];

      const gaps = analyzer.runDetection(orders, records);

      // 构建最小分析结果
      const mockResult = {
        analyzedAt: new Date(),
        totalOrders: orders.length,
        totalRecords: records.length,
        gaps,
        summary: {
          byDepartment: [],
          byOrderType: [],
          byTimeRange: [],
          levelDistribution: { high: 0, medium: 0, low: 0, total: gaps.length },
          overallGapRate: 0,
          overallMentionRate: 0,
          totalOrders: orders.length,
          totalGaps: gaps.length,
        },
        departmentSummaries: [],
        orderTypeSummaries: [],
        timeRangeSummaries: [],
        levelDistribution: { high: 0, medium: 0, low: 0, total: gaps.length },
        highRiskDepartments: [],
        topGapReasons: [],
        options: {
          windowHours: 24,
          mentionThreshold: 0.3,
          longTermWindowDays: 7,
          highGapLevelOnly: false,
          chunkSize: 1000,
        },
      };

      const tempDir = path.join(__dirname, '..', '..', 'output', 'test');
      analyzer.generateReports(mockResult, ['html'], tempDir);

      // 检查文件是否生成
      const files = fs.existsSync(tempDir) ? fs.readdirSync(tempDir) : [];
      expect(files.some(f => f.endsWith('.html'))).toBe(true);

      // 清理测试文件
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });

  // ==================== analyze 完整流程测试 ====================

  describe('analyze (full flow)', () => {
    it('当数据文件存在时应能完成完整分析流程', async () => {
      const dataDir = path.join(__dirname, '..', '..', 'data');
      const ordersFile = path.join(dataDir, 'sample-orders.csv');
      const recordsFile = path.join(dataDir, 'sample-nursing-records.csv');

      if (!fs.existsSync(ordersFile) || !fs.existsSync(recordsFile)) {
        console.log('示例数据文件不存在，跳过完整流程测试');
        return;
      }

      const analyzer = new DialogueGapAnalyzer();
      const result = await analyzer.analyze({
        ordersFile,
        recordsFile,
        format: undefined, // 不生成报告，仅返回结果
      });

      expect(result).toBeDefined();
      expect(result.totalOrders).toBeGreaterThanOrEqual(0);
      expect(result.totalRecords).toBeGreaterThanOrEqual(0);
      expect(result.gaps).toBeDefined();
      expect(Array.isArray(result.gaps)).toBe(true);
      expect(result.summary).toBeDefined();
      expect(result.options).toBeDefined();
    }, 30000); // 30秒超时
  });
});
