/**
 * 统计汇总分析器单元测试
 */
import {
  summarizeByDepartment,
  summarizeByOrderType,
  summarizeByTimeRange,
  calculateGapRate,
  calculateMentionRate,
  summarizeByLevel,
  generateComprehensiveSummary,
  getHighRiskDepartments,
  getTopGapReasons,
} from '../analyzers/statisticsAnalyzer';
import { GapResult } from '../analyzers/dialogueGapDetector';

describe('statisticsAnalyzer', () => {
  // 创建测试用的缺口数据
  const createMockGaps = (): GapResult[] => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

    return [
      // 内科 - 高缺口
      {
        orderId: 'P001-A001-1',
        patientId: 'P001',
        admissionId: 'A001',
        orderContent: '测血压 bid',
        orderType: 'long-term',
        department: '内科',
        orderStartTime: yesterday,
        orderEndTime: new Date(yesterday.getTime() + 24 * 60 * 60 * 1000),
        mentionedInRecords: false,
        matchedKeywords: [],
        allKeywords: ['血压'],
        recordsInWindow: 2,
        mentionedRecordsCount: 0,
        gapLevel: 'high',
        reasons: ['执行了未记录'],
      },
      // 内科 - 中缺口
      {
        orderId: 'P001-A001-2',
        patientId: 'P001',
        admissionId: 'A001',
        orderContent: '长期医嘱测试',
        orderType: 'long-term',
        department: '内科',
        orderStartTime: yesterday,
        mentionedInRecords: true,
        matchedKeywords: ['测试'],
        allKeywords: ['测试'],
        recordsInWindow: 5,
        mentionedRecordsCount: 2,
        gapLevel: 'medium',
        reasons: [],
      },
      // 外科 - 低缺口
      {
        orderId: 'P002-A002-1',
        patientId: 'P002',
        admissionId: 'A002',
        orderContent: '手术医嘱测试',
        orderType: 'operation',
        department: '外科',
        orderStartTime: twoDaysAgo,
        mentionedInRecords: true,
        matchedKeywords: ['手术'],
        allKeywords: ['手术'],
        recordsInWindow: 3,
        mentionedRecordsCount: 3,
        gapLevel: 'low',
        reasons: [],
      },
      // 急诊科 - 高缺口
      {
        orderId: 'P003-A003-1',
        patientId: 'P003',
        admissionId: 'A003',
        orderContent: '临时医嘱测试',
        orderType: 'temporary',
        department: '急诊科',
        orderStartTime: now,
        mentionedInRecords: false,
        matchedKeywords: [],
        allKeywords: ['测试'],
        recordsInWindow: 0,
        mentionedRecordsCount: 0,
        gapLevel: 'high',
        reasons: ['未执行或漏记录'],
      },
      // 外科 - 高缺口
      {
        orderId: 'P002-A002-2',
        patientId: 'P002',
        admissionId: 'A002',
        orderContent: '检查医嘱测试',
        orderType: 'examination',
        department: '外科',
        orderStartTime: yesterday,
        mentionedInRecords: false,
        matchedKeywords: [],
        allKeywords: ['检查'],
        recordsInWindow: 1,
        mentionedRecordsCount: 0,
        gapLevel: 'high',
        reasons: ['检查医嘱未执行或未记录'],
      },
    ];
  };

  describe('summarizeByDepartment', () => {
    it('should summarize gaps by department correctly', () => {
      const gaps = createMockGaps();
      const result = summarizeByDepartment(gaps);

      expect(result).toHaveLength(3); // 内科、外科、急诊科

      // 检查内科
      const internal = result.find(d => d.department === '内科');
      expect(internal).toBeDefined();
      expect(internal!.highGapCount).toBe(1);
      expect(internal!.mediumGapCount).toBe(1);
      expect(internal!.lowGapCount).toBe(0);
      expect(internal!.totalGaps).toBe(2);

      // 检查外科
      const surgery = result.find(d => d.department === '外科');
      expect(surgery).toBeDefined();
      expect(surgery!.highGapCount).toBe(1);
      expect(surgery!.mediumGapCount).toBe(0);
      expect(surgery!.lowGapCount).toBe(1);
      expect(surgery!.totalGaps).toBe(2);

      // 检查急诊科
      const emergency = result.find(d => d.department === '急诊科');
      expect(emergency).toBeDefined();
      expect(emergency!.highGapCount).toBe(1);
      expect(emergency!.mediumGapCount).toBe(0);
      expect(emergency!.lowGapCount).toBe(0);
      expect(emergency!.totalGaps).toBe(1);
    });

    it('should calculate gap rate correctly', () => {
      const gaps = createMockGaps();
      const result = summarizeByDepartment(gaps);

      // 内科：1高 + 1中 / 2 = 1.0
      const internal = result.find(d => d.department === '内科');
      expect(internal!.gapRate).toBe(1);

      // 外科：1高 + 0中 / 2 = 0.5
      const surgery = result.find(d => d.department === '外科');
      expect(surgery!.gapRate).toBe(0.5);
    });

    it('should sort by gap rate descending', () => {
      const gaps = createMockGaps();
      const result = summarizeByDepartment(gaps);

      // 内科(1.0) > 外科(0.5) > 急诊科(1.0/1=1.0)
      // 实际上急诊科 gapRate 也是 1.0
      expect(result[0].gapRate).toBeGreaterThanOrEqual(result[1].gapRate);
      expect(result[1].gapRate).toBeGreaterThanOrEqual(result[2].gapRate);
    });
  });

  describe('summarizeByOrderType', () => {
    it('should summarize gaps by order type correctly', () => {
      const gaps = createMockGaps();
      const result = summarizeByOrderType(gaps);

      expect(result).toHaveLength(4); // long-term, operation, temporary, examination

      // 检查长期医嘱
      const longTerm = result.find(t => t.orderType === 'long-term');
      expect(longTerm).toBeDefined();
      expect(longTerm!.totalGaps).toBe(2);
      expect(longTerm!.highGapCount).toBe(1);
      expect(longTerm!.mediumGapCount).toBe(1);

      // 检查手术医嘱
      const operation = result.find(t => t.orderType === 'operation');
      expect(operation).toBeDefined();
      expect(operation!.totalGaps).toBe(1);
      expect(operation!.lowGapCount).toBe(1);

      // 检查临时医嘱
      const temporary = result.find(t => t.orderType === 'temporary');
      expect(temporary).toBeDefined();
      expect(temporary!.totalGaps).toBe(1);
      expect(temporary!.highGapCount).toBe(1);

      // 检查检查医嘱
      const examination = result.find(t => t.orderType === 'examination');
      expect(examination).toBeDefined();
      expect(examination!.totalGaps).toBe(1);
      expect(examination!.highGapCount).toBe(1);
    });

    it('should calculate gap rate for order types', () => {
      const gaps = createMockGaps();
      const result = summarizeByOrderType(gaps);

      // 长期医嘱：1高+1中 / 2 = 1.0
      const longTerm = result.find(t => t.orderType === 'long-term');
      expect(longTerm!.gapRate).toBe(1);

      // 手术医嘱：0高+0中 / 1 = 0
      const operation = result.find(t => t.orderType === 'operation');
      expect(operation!.gapRate).toBe(0);
    });
  });

  describe('summarizeByTimeRange', () => {
    it('should summarize gaps by day correctly', () => {
      const gaps = createMockGaps();
      const result = summarizeByTimeRange(gaps, 'day');

      // 应该有至少2个不同的日期
      expect(result.length).toBeGreaterThanOrEqual(2);

      // 每个结果应该有正确的结构
      for (const item of result) {
        expect(item).toHaveProperty('timeRange');
        expect(item).toHaveProperty('rangeType', 'day');
        expect(item).toHaveProperty('highGapCount');
        expect(item).toHaveProperty('mediumGapCount');
        expect(item).toHaveProperty('lowGapCount');
        expect(item).toHaveProperty('totalGaps');
        expect(item).toHaveProperty('gapRate');
        expect(item).toHaveProperty('totalOrders');
      }
    });

    it('should summarize gaps by month correctly', () => {
      const gaps = createMockGaps();
      const result = summarizeByTimeRange(gaps, 'month');

      // 应该只有1个月
      expect(result.length).toBe(1);
      expect(result[0].rangeType).toBe('month');
    });

    it('should sort by time range ascending', () => {
      const gaps = createMockGaps();
      const result = summarizeByTimeRange(gaps, 'day');

      for (let i = 1; i < result.length; i++) {
        expect(result[i - 1].timeRange <= result[i].timeRange).toBe(true);
      }
    });
  });

  describe('calculateGapRate', () => {
    it('should calculate gap rate correctly', () => {
      const gaps = createMockGaps();
      const totalOrders = 10;

      // 高+中缺口：4个 (内科高、内科中、急诊科高、外科高)
      const result = calculateGapRate(gaps, totalOrders);
      expect(result).toBe(0.4); // 4/10
    });

    it('should return 0 when totalOrders is 0', () => {
      const gaps = createMockGaps();
      const result = calculateGapRate(gaps, 0);
      expect(result).toBe(0);
    });

    it('should return 0 when gaps is empty', () => {
      const result = calculateGapRate([], 10);
      expect(result).toBe(0);
    });
  });

  describe('calculateMentionRate', () => {
    it('should calculate mention rate correctly', () => {
      const gaps = createMockGaps();
      const totalOrders = 10;

      // 提及的：3个 (内科中、外科低、还有一个未提及)
      // 实际上 createMockGaps 中只有 2 个 mentionedInRecords: true
      const result = calculateMentionRate(gaps, totalOrders);
      expect(result).toBe(0.2); // 2/10
    });
  });

  describe('summarizeByLevel', () => {
    it('should summarize gap levels correctly', () => {
      const gaps = createMockGaps();
      const result = summarizeByLevel(gaps);

      expect(result.high).toBe(3); // 内科高、急诊科高、外科高
      expect(result.medium).toBe(1); // 内科中
      expect(result.low).toBe(1); // 外科低
      expect(result.total).toBe(5);
    });
  });

  describe('generateComprehensiveSummary', () => {
    it('should generate comprehensive summary with all fields', () => {
      const gaps = createMockGaps();
      const totalOrders = 10;
      const result = generateComprehensiveSummary(gaps, totalOrders, 'day');

      expect(result).toHaveProperty('byDepartment');
      expect(result).toHaveProperty('byOrderType');
      expect(result).toHaveProperty('byTimeRange');
      expect(result).toHaveProperty('levelDistribution');
      expect(result).toHaveProperty('overallGapRate');
      expect(result).toHaveProperty('overallMentionRate');
      expect(result).toHaveProperty('totalOrders', 10);
      expect(result).toHaveProperty('totalGaps', 5);

      expect(Array.isArray(result.byDepartment)).toBe(true);
      expect(Array.isArray(result.byOrderType)).toBe(true);
      expect(Array.isArray(result.byTimeRange)).toBe(true);
    });
  });

  describe('getHighRiskDepartments', () => {
    it('should return departments with gap rate above threshold', () => {
      const gaps = createMockGaps();
      const deptSummary = summarizeByDepartment(gaps);

      const highRisk = getHighRiskDepartments(deptSummary, 0.5);

      expect(highRisk.length).toBeGreaterThan(0);
      for (const dept of highRisk) {
        expect(dept.gapRate).toBeGreaterThan(0.5);
      }
    });

    it('should return empty array when threshold is 1', () => {
      const gaps = createMockGaps();
      const deptSummary = summarizeByDepartment(gaps);

      const highRisk = getHighRiskDepartments(deptSummary, 1);

      expect(highRisk.length).toBe(0);
    });
  });

  describe('getTopGapReasons', () => {
    it('should return top gap reasons', () => {
      const gaps = createMockGaps();
      const result = getTopGapReasons(gaps, 3);

      expect(result.length).toBeLessThanOrEqual(3);
      expect(result[0]).toHaveProperty('reason');
      expect(result[0]).toHaveProperty('count');

      // 应该按count降序排列
      for (let i = 1; i < result.length; i++) {
        expect(result[i - 1].count).toBeGreaterThanOrEqual(result[i].count);
      }
    });

    it('should return empty array when no reasons', () => {
      const gapsWithoutReasons: GapResult[] = [
        {
          orderId: 'test-1',
          patientId: 'P001',
          admissionId: 'A001',
          orderContent: '测试',
          orderType: 'temporary',
          department: '内科',
          orderStartTime: new Date(),
          mentionedInRecords: false,
          matchedKeywords: [],
          allKeywords: ['测试'],
          recordsInWindow: 0,
          mentionedRecordsCount: 0,
          gapLevel: 'high',
          reasons: [],
        },
      ];

      const result = getTopGapReasons(gapsWithoutReasons, 5);
      expect(result.length).toBe(0);
    });
  });
});