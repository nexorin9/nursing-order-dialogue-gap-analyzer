/**
 * JSON 报告生成器 - 单元测试
 */
import {
  generateJSONReport,
  generateMinifiedJSONReport,
  generatePrettyJSONReport,
  generateSummaryJSON,
  saveJSONReport,
  JSONReportOptions,
} from '../reporters/jsonReporter';
import { AnalysisResult } from '../types/analysisResult';
import { GapResult } from '../analyzers/dialogueGapDetector';

describe('jsonReporter', () => {
  // ==================== 测试数据准备 ====================

  /** 创建模拟 GapResult */
  function createGapResult(overrides: Partial<GapResult> = {}): GapResult {
    return {
      orderId: 'P001-A001-1710892800000',
      patientId: 'P001',
      admissionId: 'A001',
      orderContent: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
      orderType: 'long-term',
      department: '呼吸内科',
      orderStartTime: new Date('2026-03-20 08:00:00'),
      orderEndTime: new Date('2026-03-27 08:00:00'),
      mentionedInRecords: false,
      matchedKeywords: ['头孢呋辛钠'],
      allKeywords: ['头孢呋辛钠', '注射', '静脉滴注'],
      recordsInWindow: 5,
      mentionedRecordsCount: 0,
      gapLevel: 'high',
      reasons: ['时间窗口内有护理记录但未提及该医嘱', '可能执行了未记录'],
      ...overrides,
    } as GapResult;
  }

  /** 创建模拟 AnalysisResult */
  function createAnalysisResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
    const gaps = [
      createGapResult(),
      createGapResult({
        orderId: 'P002-A002-1710979200000',
        patientId: 'P002',
        admissionId: 'A002',
        department: '心内科',
        orderContent: '硝酸甘油片 0.5mg 舌下含服',
        orderType: 'temporary',
        orderStartTime: new Date('2026-03-21 08:00:00'),
        gapLevel: 'medium',
        reasons: [],
      }),
    ];

    return {
      analyzedAt: new Date('2026-03-28 10:00:00'),
      totalOrders: 100,
      totalRecords: 500,
      gaps,
      summary: {
        byDepartment: [],
        byOrderType: [],
        byTimeRange: [],
        levelDistribution: {
          high: 1,
          medium: 1,
          low: 0,
          total: 2,
        },
        overallGapRate: 0.02,
        overallMentionRate: 0.98,
        totalOrders: 100,
        totalGaps: 2,
      },
      departmentSummaries: [
        {
          department: '呼吸内科',
          highGapCount: 1,
          mediumGapCount: 0,
          lowGapCount: 0,
          totalGaps: 1,
          gapRate: 0.02,
          mentionRate: 0.98,
        },
        {
          department: '心内科',
          highGapCount: 0,
          mediumGapCount: 1,
          lowGapCount: 0,
          totalGaps: 1,
          gapRate: 0.01,
          mentionRate: 0.99,
        },
      ],
      orderTypeSummaries: [
        {
          orderType: 'long-term',
          highGapCount: 1,
          mediumGapCount: 0,
          lowGapCount: 0,
          totalGaps: 1,
          gapRate: 0.02,
          totalOrders: 50,
        },
        {
          orderType: 'temporary',
          highGapCount: 0,
          mediumGapCount: 1,
          lowGapCount: 0,
          totalGaps: 1,
          gapRate: 0.01,
          totalOrders: 30,
        },
      ],
      timeRangeSummaries: [],
      levelDistribution: {
        high: 1,
        medium: 1,
        low: 0,
        total: 2,
      },
      highRiskDepartments: [
        {
          department: '呼吸内科',
          highGapCount: 1,
          mediumGapCount: 0,
          lowGapCount: 0,
          totalGaps: 1,
          gapRate: 0.02,
          mentionRate: 0.98,
        },
      ],
      topGapReasons: [
        { reason: '时间窗口内有护理记录但未提及该医嘱', count: 5 },
        { reason: '可能执行了未记录', count: 3 },
      ],
      options: {
        windowHours: 24,
        mentionThreshold: 0.3,
        longTermWindowDays: 7,
        highGapLevelOnly: false,
      },
      ...overrides,
    } as AnalysisResult;
  }

  // ==================== generateJSONReport 测试 ====================

  describe('generateJSONReport', () => {
    it('应该生成有效的 JSON 字符串', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);

      expect(typeof json).toBe('string');
      expect(() => JSON.parse(json)).not.toThrow();
    });

    it('应该包含 reportMeta 字段', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('reportMeta');
      expect(parsed.reportMeta.totalOrders).toBe(100);
      expect(parsed.reportMeta.totalRecords).toBe(500);
      expect(parsed.reportMeta.totalGaps).toBe(2);
    });

    it('应该包含 gaps 数组', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('gaps');
      expect(Array.isArray(parsed.gaps)).toBe(true);
      expect(parsed.gaps).toHaveLength(2);
    });

    it('应该包含 departmentSummaries', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('departmentSummaries');
      expect(Array.isArray(parsed.departmentSummaries)).toBe(true);
      expect(parsed.departmentSummaries).toHaveLength(2);
    });

    it('应该包含 orderTypeSummaries', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('orderTypeSummaries');
      expect(Array.isArray(parsed.orderTypeSummaries)).toBe(true);
    });

    it('应该包含 levelDistribution', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('levelDistribution');
      expect(parsed.levelDistribution.high).toBe(1);
      expect(parsed.levelDistribution.medium).toBe(1);
      expect(parsed.levelDistribution.low).toBe(0);
    });

    it('应该包含 highRiskDepartments', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('highRiskDepartments');
      expect(Array.isArray(parsed.highRiskDepartments)).toBe(true);
    });

    it('应该包含 topGapReasons', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('topGapReasons');
      expect(Array.isArray(parsed.topGapReasons)).toBe(true);
    });

    it('应该包含 options', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('options');
      expect(parsed.options.windowHours).toBe(24);
      expect(parsed.options.mentionThreshold).toBe(0.3);
    });

    it('应该正确序列化日期为 ISO 格式（默认）', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed.reportMeta.analyzedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(parsed.gaps[0].orderStartTime).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it('应该支持 prettyPrint: false 生成紧凑 JSON', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result, { prettyPrint: false });

      expect(json).not.toContain('\n');
      expect(json).not.toContain('  ');
    });

    it('应该支持 prettyPrint: true 生成格式化 JSON', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result, { prettyPrint: true });

      expect(json).toContain('\n');
      expect(json).toContain('  ');
    });

    it('应该支持 includeGaps: false 排除缺口列表', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result, { includeGaps: false });
      const parsed = JSON.parse(json);

      expect(parsed).not.toHaveProperty('gaps');
    });

    it('应该支持 includeDepartmentSummaries: false 排除科室汇总', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result, { includeDepartmentSummaries: false });
      const parsed = JSON.parse(json);

      expect(parsed).not.toHaveProperty('departmentSummaries');
    });

    it('应该支持 maxGaps 限制缺口数量', () => {
      const result = createAnalysisResult();
      const gaps = [
        ...Array(10).fill(null).map((_, i) => createGapResult({ orderId: `gap-${i}` })),
      ];
      const resultWithManyGaps = { ...result, gaps, summary: { ...result.summary, totalGaps: 10 } };
      const json = generateJSONReport(resultWithManyGaps, { maxGaps: 5 });
      const parsed = JSON.parse(json);

      expect(parsed.gaps).toHaveLength(5);
      expect(parsed.gapsTruncated).toBeDefined();
      expect(parsed.gapsTruncated.truncated).toBe(true);
      expect(parsed.gapsTruncated.total).toBe(10);
      expect(parsed.gapsTruncated.included).toBe(5);
    });

    it('应该支持 dateFormat: timestamp', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result, { dateFormat: 'timestamp' });
      const parsed = JSON.parse(json);

      expect(typeof parsed.reportMeta.analyzedAt).toBe('number');
      expect(typeof parsed.gaps[0].orderStartTime).toBe('number');
    });

    it('应该支持 dateFormat: locale', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result, { dateFormat: 'locale' });
      const parsed = JSON.parse(json);

      expect(parsed.reportMeta.analyzedAt).toContain('2026');
      expect(parsed.gaps[0].orderStartTime).toContain('2026');
    });

    it('应该为医嘱类型添加中文标签', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      const longTerm = parsed.orderTypeSummaries.find((s: any) => s.orderType === 'long-term');
      expect(longTerm.orderTypeLabel).toBe('长期医嘱');

      const temporary = parsed.orderTypeSummaries.find((s: any) => s.orderType === 'temporary');
      expect(temporary.orderTypeLabel).toBe('临时医嘱');
    });
  });

  // ==================== generateMinifiedJSONReport 测试 ====================

  describe('generateMinifiedJSONReport', () => {
    it('应该生成无缩进的紧凑 JSON', () => {
      const result = createAnalysisResult();
      const json = generateMinifiedJSONReport(result);

      expect(json).not.toContain('\n');
      expect(json).not.toContain('  ');
      expect(() => JSON.parse(json)).not.toThrow();
    });
  });

  // ==================== generatePrettyJSONReport 测试 ====================

  describe('generatePrettyJSONReport', () => {
    it('应该生成格式化的 JSON', () => {
      const result = createAnalysisResult();
      const json = generatePrettyJSONReport(result);

      expect(json).toContain('\n');
      expect(() => JSON.parse(json)).not.toThrow();
    });
  });

  // ==================== generateSummaryJSON 测试 ====================

  describe('generateSummaryJSON', () => {
    it('应该只包含摘要信息', () => {
      const result = createAnalysisResult();
      const json = generateSummaryJSON(result);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('reportMeta');
      expect(parsed).toHaveProperty('levelDistribution');
      expect(parsed).toHaveProperty('topGapReasons');
      expect(parsed).toHaveProperty('highRiskDepartments');
      expect(parsed).not.toHaveProperty('gaps');
      expect(parsed).not.toHaveProperty('departmentSummaries');
    });

    it('应该限制 topGapReasons 为 5 条', () => {
      const result = createAnalysisResult({
        topGapReasons: Array(10).fill(null).map((_, i) => ({
          reason: `原因${i}`,
          count: i + 1,
        })),
      });
      const json = generateSummaryJSON(result);
      const parsed = JSON.parse(json);

      expect(parsed.topGapReasons).toHaveLength(5);
    });

    it('应该限制 highRiskDepartments 为 5 条', () => {
      const result = createAnalysisResult({
        highRiskDepartments: Array(10).fill(null).map((_, i) => ({
          department: `科室${i}`,
          highGapCount: i,
          mediumGapCount: 0,
          lowGapCount: 0,
          totalGaps: i,
          gapRate: i * 0.01,
          mentionRate: 1 - i * 0.01,
        })),
      });
      const json = generateSummaryJSON(result);
      const parsed = JSON.parse(json);

      expect(parsed.highRiskDepartments).toHaveLength(5);
    });
  });

  // ==================== 边界情况测试 ====================

  describe('边界情况', () => {
    it('应该处理空缺口的分析结果', () => {
      const result = createAnalysisResult({
        gaps: [],
        summary: {
          byDepartment: [],
          byOrderType: [],
          byTimeRange: [],
          levelDistribution: { high: 0, medium: 0, low: 0, total: 0 },
          overallGapRate: 0,
          overallMentionRate: 1,
          totalOrders: 100,
          totalGaps: 0,
        },
        highRiskDepartments: [],
        topGapReasons: [],
      });
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed.gaps).toHaveLength(0);
      expect(parsed.reportMeta.totalGaps).toBe(0);
    });

    it('应该处理无科室汇总的分析结果', () => {
      const result = createAnalysisResult({
        departmentSummaries: [],
      });
      const json = generateJSONReport(result, { includeDepartmentSummaries: true });
      const parsed = JSON.parse(json);

      expect(parsed.departmentSummaries).toHaveLength(0);
    });

    it('应该处理 endTime 为 undefined 的情况', () => {
      const gapWithoutEndTime = createGapResult({ orderEndTime: undefined });
      const result = createAnalysisResult({ gaps: [gapWithoutEndTime] });
      const json = generateJSONReport(result);
      const parsed = JSON.parse(json);

      expect(parsed.gaps[0].orderEndTime).toBeNull();
    });

    it('应该处理正常结束的 JSON 序列化', () => {
      const result = createAnalysisResult();
      const json = generateJSONReport(result);

      // 确保所有日期都能被 JSON 序列化
      expect(() => JSON.parse(json)).not.toThrow();
    });
  });
});