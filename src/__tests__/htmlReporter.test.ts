/**
 * HTML 报告生成器测试
 */
import { generateHTMLReport, embedECharts, saveHTMLReport } from '../reporters/htmlReporter';
import { AnalysisResult } from '../types/analysisResult';
import * as fs from 'fs';
import * as path from 'path';

describe('htmlReporter', () => {
  // 创建完整的 AnalysisResult 模拟数据
  const createMockResult = (overrides: Partial<AnalysisResult> = {}): AnalysisResult => {
    const defaultGap = {
      orderId: 'P001-20240101-001',
      patientId: 'P001',
      admissionId: 'ADM001',
      orderContent: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
      orderType: 'temporary' as const,
      department: '内科',
      orderStartTime: new Date('2024-01-15T08:00:00'),
      orderEndTime: new Date('2024-01-15T20:00:00'),
      mentionedInRecords: false,
      matchedKeywords: [],
      allKeywords: ['头孢呋辛钠', '静脉滴注'],
      recordsInWindow: 3,
      mentionedRecordsCount: 0,
      gapLevel: 'high' as const,
      reasons: ['该时间段有护理记录但未提及该医嘱，可能执行了未记录'],
    };

    return {
      analyzedAt: new Date('2024-01-15T12:00:00'),
      totalOrders: 10,
      totalRecords: 20,
      gaps: [defaultGap],
      summary: {
        byDepartment: [],
        byOrderType: [],
        byTimeRange: [],
        levelDistribution: { high: 5, medium: 2, low: 3, total: 10 },
        overallGapRate: 0.5,
        overallMentionRate: 0.5,
        totalOrders: 10,
        totalGaps: 10,
      },
      departmentSummaries: [
        {
          department: '内科',
          highGapCount: 2,
          mediumGapCount: 1,
          lowGapCount: 1,
          totalGaps: 4,
          gapRate: 0.5,
          mentionRate: 0.5,
        },
        {
          department: '外科',
          highGapCount: 1,
          mediumGapCount: 1,
          lowGapCount: 1,
          totalGaps: 3,
          gapRate: 0.33,
          mentionRate: 0.67,
        },
      ],
      orderTypeSummaries: [
        {
          orderType: 'long-term' as const,
          highGapCount: 1,
          mediumGapCount: 1,
          lowGapCount: 1,
          totalGaps: 3,
          gapRate: 0.3,
          totalOrders: 10,
        },
        {
          orderType: 'temporary' as const,
          highGapCount: 2,
          mediumGapCount: 1,
          lowGapCount: 1,
          totalGaps: 4,
          gapRate: 0.4,
          totalOrders: 10,
        },
        {
          orderType: 'operation' as const,
          highGapCount: 1,
          mediumGapCount: 0,
          lowGapCount: 0,
          totalGaps: 1,
          gapRate: 0.1,
          totalOrders: 10,
        },
        {
          orderType: 'examination' as const,
          highGapCount: 1,
          mediumGapCount: 0,
          lowGapCount: 1,
          totalGaps: 2,
          gapRate: 0.2,
          totalOrders: 10,
        },
      ],
      timeRangeSummaries: [
        {
          timeRange: '2024-01-15',
          rangeType: 'day' as const,
          highGapCount: 5,
          mediumGapCount: 2,
          lowGapCount: 3,
          totalGaps: 10,
          gapRate: 0.5,
          totalOrders: 10,
        },
      ],
      levelDistribution: { high: 5, medium: 2, low: 3, total: 10 },
      highRiskDepartments: [
        {
          department: '内科',
          highGapCount: 2,
          mediumGapCount: 1,
          lowGapCount: 1,
          totalGaps: 4,
          gapRate: 0.5,
          mentionRate: 0.5,
        },
      ],
      topGapReasons: [
        { reason: '该时间段有护理记录但未提及该医嘱', count: 5 },
        { reason: '该时间段无护理记录', count: 3 },
      ],
      options: {
        windowHours: 24,
        mentionThreshold: 0.3,
        longTermWindowDays: 7,
        highGapLevelOnly: false,
        chunkSize: 1000,
      },
      ...overrides,
    };
  };

  describe('generateHTMLReport', () => {
    it('应该生成包含基本结构的 HTML 报告', () => {
      const result = createMockResult();
      const html = generateHTMLReport(result);

      // 检查基本 HTML 结构
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html');
      expect(html).toContain('</html>');
      expect(html).toContain('护理-医嘱对话缺口分析报告');
    });

    it('应该包含摘要卡片数据', () => {
      const result = createMockResult({
        totalOrders: 15,
        totalRecords: 30,
        summary: {
          ...createMockResult().summary,
          totalGaps: 8,
          overallGapRate: 0.53,
          overallMentionRate: 0.47,
        },
      });
      const html = generateHTMLReport(result);

      expect(html).toContain('15'); // 医嘱总数
      expect(html).toContain('30'); // 护理记录总数
      expect(html).toContain('8'); // 缺口数
      expect(html).toContain('53.0'); // 缺口率
      expect(html).toContain('47.0'); // 提及率
    });

    it('应该包含科室汇总表格', () => {
      const result = createMockResult();
      const html = generateHTMLReport(result);

      expect(html).toContain('科室缺口汇总');
      expect(html).toContain('内科');
      expect(html).toContain('外科');
      expect(html).toContain('高缺口');
      expect(html).toContain('缺口率');
    });

    it('应该包含医嘱类型汇总表格', () => {
      const result = createMockResult();
      const html = generateHTMLReport(result);

      expect(html).toContain('医嘱类型缺口汇总');
      expect(html).toContain('长期医嘱');
      expect(html).toContain('临时医嘱');
      expect(html).toContain('手术医嘱');
      expect(html).toContain('检查医嘱');
    });

    it('应该包含缺口详情列表', () => {
      const result = createMockResult();
      const html = generateHTMLReport(result);

      expect(html).toContain('缺口详情列表');
      expect(html).toContain('P001'); // 患者ID
      expect(html).toContain('内科'); // 科室
    });

    it('应该包含 ECharts 图表配置', () => {
      const result = createMockResult();
      const html = generateHTMLReport(result);

      // 检查4个图表的配置是否嵌入
      expect(html).toContain('departmentChart');
      expect(html).toContain('orderTypeChart');
      expect(html).toContain('gapLevelChart');
      expect(html).toContain('timelineChart');
    });

    it('应该正确处理高缺口等级颜色', () => {
      const result = createMockResult();
      const html = generateHTMLReport(result);

      // 高缺口应该用红色
      expect(html).toContain('#e74c3c');
      expect(html).toContain('level-high');
    });

    it('应该正确处理中缺口等级颜色', () => {
      const result = createMockResult({
        gaps: [
          {
            ...createMockResult().gaps[0],
            gapLevel: 'medium' as const,
          },
        ],
      });
      const html = generateHTMLReport(result);

      // 中缺口应该用橙色
      expect(html).toContain('#f39c12');
      expect(html).toContain('level-medium');
    });

    it('应该正确处理低缺口等级颜色', () => {
      const result = createMockResult({
        gaps: [
          {
            ...createMockResult().gaps[0],
            gapLevel: 'low' as const,
          },
        ],
      });
      const html = generateHTMLReport(result);

      // 低缺口应该用绿色
      expect(html).toContain('#27ae60');
      expect(html).toContain('level-low');
    });

    it('应该转义 HTML 特殊字符', () => {
      const result = createMockResult({
        gaps: [
          {
            ...createMockResult().gaps[0],
            orderContent: '测试 <script>alert("xss")</script> & 特殊 &amp; 字符',
          },
        ],
      });
      const html = generateHTMLReport(result);

      // 不应该包含原始的 script 标签
      expect(html).not.toContain('<script>alert');
      // 应该被转义
      expect(html).toContain('&lt;script&gt;');
      expect(html).toContain('&amp;');
    });

    it('应该截断过长的医嘱内容', () => {
      const longContent = '这是一个非常长的医嘱内容用于测试截断功能是否正常工作实际情况可能比这更长需要在UI上限制显示长度';
      const result = createMockResult({
        gaps: [
          {
            ...createMockResult().gaps[0],
            orderContent: longContent,
          },
        ],
      });
      const html = generateHTMLReport(result);

      // 应该包含截断标记
      expect(html).toContain('...');
    });

    it('应该处理空缺列表', () => {
      const result = createMockResult({
        gaps: [],
        summary: {
          ...createMockResult().summary,
          totalGaps: 0,
          overallGapRate: 0,
          overallMentionRate: 1,
        },
        departmentSummaries: [],
        orderTypeSummaries: [],
      });
      const html = generateHTMLReport(result);

      expect(html).toContain('0'); // 缺口数为0
      expect(html).toContain('100.0'); // 提及率100%
    });

    it('应该处理无科室汇总的情况', () => {
      const result = createMockResult({
        departmentSummaries: [],
      });
      const html = generateHTMLReport(result);

      // 应该仍然生成有效的 HTML
      expect(html).toContain('</html>');
    });

    it('应该正确格式化日期', () => {
      const result = createMockResult({
        analyzedAt: new Date('2024-03-15T10:30:00'),
        gaps: [
          {
            ...createMockResult().gaps[0],
            orderStartTime: new Date('2024-03-15T08:00:00'),
          },
        ],
      });
      const html = generateHTMLReport(result);

      // 应该包含中文日期格式
      expect(html).toContain('2024');
      expect(html).toContain('3');
      expect(html).toContain('15');
    });

    it('应该包含原因分析信息', () => {
      const result = createMockResult();
      const html = generateHTMLReport(result);

      expect(html).toContain('可能原因');
      expect(html).toContain('执行了未记录');
    });

    it('应该处理多个科室的缺口数据', () => {
      const result = createMockResult({
        departmentSummaries: [
          {
            department: '内科',
            highGapCount: 5,
            mediumGapCount: 3,
            lowGapCount: 2,
            totalGaps: 10,
            gapRate: 0.6,
            mentionRate: 0.4,
          },
          {
            department: '外科',
            highGapCount: 3,
            mediumGapCount: 2,
            lowGapCount: 5,
            totalGaps: 10,
            gapRate: 0.4,
            mentionRate: 0.6,
          },
          {
            department: '儿科',
            highGapCount: 1,
            mediumGapCount: 1,
            lowGapCount: 1,
            totalGaps: 3,
            gapRate: 0.25,
            mentionRate: 0.75,
          },
        ],
      });
      const html = generateHTMLReport(result);

      expect(html).toContain('内科');
      expect(html).toContain('外科');
      expect(html).toContain('儿科');
      expect(html).toContain('60.0%'); // 内科缺口率
      expect(html).toContain('40.0%'); // 外科缺口率
    });

    it('应该处理所有医嘱类型', () => {
      const result = createMockResult({
        orderTypeSummaries: [
          {
            orderType: 'long-term' as const,
            highGapCount: 2,
            mediumGapCount: 1,
            lowGapCount: 1,
            totalGaps: 4,
            gapRate: 0.4,
            totalOrders: 10,
          },
          {
            orderType: 'temporary' as const,
            highGapCount: 1,
            mediumGapCount: 1,
            lowGapCount: 1,
            totalGaps: 3,
            gapRate: 0.3,
            totalOrders: 10,
          },
          {
            orderType: 'operation' as const,
            highGapCount: 1,
            mediumGapCount: 0,
            lowGapCount: 0,
            totalGaps: 1,
            gapRate: 0.1,
            totalOrders: 10,
          },
          {
            orderType: 'examination' as const,
            highGapCount: 1,
            mediumGapCount: 0,
            lowGapCount: 1,
            totalGaps: 2,
            gapRate: 0.2,
            totalOrders: 10,
          },
        ],
      });
      const html = generateHTMLReport(result);

      expect(html).toContain('长期医嘱');
      expect(html).toContain('临时医嘱');
      expect(html).toContain('手术医嘱');
      expect(html).toContain('检查医嘱');
    });

    it('应该限制缺口列表最多显示50条', () => {
      const manyGaps = Array.from({ length: 60 }, (_, i) => ({
        orderId: `P00${i}-20240101-001`,
        patientId: `P00${i}`,
        admissionId: `ADM00${i}`,
        orderContent: `医嘱内容 ${i}`,
        orderType: 'temporary' as const,
        department: '内科',
        orderStartTime: new Date('2024-01-15T08:00:00'),
        mentionedInRecords: false,
        matchedKeywords: [],
        allKeywords: [],
        recordsInWindow: 3,
        mentionedRecordsCount: 0,
        gapLevel: 'high' as const,
        reasons: [],
      }));

      const result = createMockResult({
        gaps: manyGaps as any,
        summary: {
          ...createMockResult().summary,
          totalGaps: 60,
        },
      });
      const html = generateHTMLReport(result);

      // 应该包含截断信息
      expect(html).toContain('缺口详情列表（显示前50条）');
    });
  });

  describe('embedECharts', () => {
    it('应该返回 JSON 字符串化的配置', () => {
      const config = {
        title: { text: '测试图表' },
        xAxis: { type: 'category' },
        yAxis: { type: 'value' },
        series: [{ type: 'bar', data: [1, 2, 3] }],
      };

      const result = embedECharts(config);
      expect(result).toBe(JSON.stringify(config));
    });

    it('应该正确处理空配置对象', () => {
      const config = {};
      const result = embedECharts(config);
      expect(result).toBe('{}');
    });

    it('应该正确处理复杂嵌套配置', () => {
      const config = {
        title: { text: '复杂图表', left: 'center' },
        tooltip: { trigger: 'axis' },
        legend: { data: ['系列1', '系列2'] },
        grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
        xAxis: {
          type: 'category',
          data: ['周一', '周二', '周三'],
        },
        yAxis: { type: 'value' },
        series: [
          { name: '系列1', type: 'bar', data: [120, 200, 150] },
          { name: '系列2', type: 'line', data: [80, 100, 90] },
        ],
      };

      const result = embedECharts(config);
      const parsed = JSON.parse(result);

      expect(parsed.title.text).toBe('复杂图表');
      expect(parsed.xAxis.data).toEqual(['周一', '周二', '周三']);
      expect(parsed.series).toHaveLength(2);
    });
  });

  describe('saveHTMLReport', () => {
    const testOutputDir = path.join(__dirname, '..', '..', 'output', 'test-reports');
    const testOutputPath = path.join(testOutputDir, 'test-report.html');

    afterAll(() => {
      // 清理测试生成的文件
      const safeRemove = (p: string) => {
        try {
          if (fs.existsSync(p)) {
            if (fs.statSync(p).isDirectory()) {
              const removeDir = (dir: string) => {
                fs.readdirSync(dir).forEach(file => {
                  const curPath = path.join(dir, file);
                  if (fs.statSync(curPath).isDirectory()) {
                    removeDir(curPath);
                  } else {
                    fs.unlinkSync(curPath);
                  }
                });
                fs.rmdirSync(dir);
              };
              removeDir(p);
            } else {
              fs.unlinkSync(p);
            }
          }
        } catch {
          // 忽略清理错误
        }
      };

      safeRemove(testOutputPath);
      safeRemove(testOutputDir);
    });

    it('应该保存 HTML 报告到文件', () => {
      const result = createMockResult();

      saveHTMLReport(result, testOutputPath);

      expect(fs.existsSync(testOutputPath)).toBe(true);
    });

    it('保存的文件应该包含有效的 HTML', () => {
      const result = createMockResult();

      saveHTMLReport(result, testOutputPath);

      const content = fs.readFileSync(testOutputPath, 'utf-8');
      expect(content).toContain('<!DOCTYPE html>');
      expect(content).toContain('护理-医嘱对话缺口分析报告');
      expect(content).toContain('</html>');
    });

    it('应该创建不存在的输出目录', () => {
      const nestedDir = path.join(testOutputDir, 'nested', 'deep');
      const nestedPath = path.join(nestedDir, 'nested-report.html');
      const result = createMockResult();

      saveHTMLReport(result, nestedPath);

      expect(fs.existsSync(nestedPath)).toBe(true);

      // 清理 - afterAll 会处理
    });

    it('应该正确覆盖已存在的文件', () => {
      const result = createMockResult();

      // 第一次保存
      saveHTMLReport(result, testOutputPath);
      const firstSize = fs.statSync(testOutputPath).size;

      // 第二次保存（不同的数据）
      const result2 = createMockResult({ totalOrders: 99 });
      saveHTMLReport(result2, testOutputPath);
      const secondSize = fs.statSync(testOutputPath).size;

      // 文件应该存在且有内容
      expect(fs.existsSync(testOutputPath)).toBe(true);
      expect(secondSize).toBeGreaterThan(0);

      // 内容应该更新
      const content = fs.readFileSync(testOutputPath, 'utf-8');
      expect(content).toContain('99'); // 新的医嘱总数
    });
  });
});
