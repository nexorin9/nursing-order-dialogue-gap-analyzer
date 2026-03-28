/**
 * 护理-医嘱对话缺口分析引擎
 * 整合解析器、分析器、报告生成器，提供统一的分析接口
 */
import { Order } from './types/order';
import { NursingRecord } from './types/nursingRecord';
import { AnalyzeInput, AnalysisResult } from './types/analysisResult';
import { GapResult, GapDetectionOptions, detectGapsInChunks } from './analyzers/dialogueGapDetector';
import { parseOrdersFromCSV } from './parsers/orderParser';
import { parseNursingRecordsFromCSV } from './parsers/nursingRecordParser';
import { detectGaps } from './analyzers/dialogueGapDetector';
import { inferReasonsForGaps } from './analyzers/gapReasonInferrer';
import {
  summarizeByDepartment,
  summarizeByOrderType,
  summarizeByTimeRange,
  summarizeByLevel,
  generateComprehensiveSummary,
  getHighRiskDepartments,
  getTopGapReasons,
} from './analyzers/statisticsAnalyzer';
import { generateHTMLReport, saveHTMLReport } from './reporters/htmlReporter';
import { generateJSONReport, saveJSONReport } from './reporters/jsonReporter';
import * as fs from 'fs';
import * as path from 'path';

export { DialogueGapAnalyzer };

/**
 * 默认检测选项
 */
const DEFAULT_GAP_OPTIONS: GapDetectionOptions = {
  windowHours: 24,
  mentionThreshold: 0.3,
  longTermWindowDays: 7,
  highGapLevelOnly: false,
  chunkSize: 1000,
};

/**
 * 护理-医嘱对话缺口分析引擎
 * 提供统一的分析入口，整合数据加载、缺口检测、原因推断和报告生成
 */
class DialogueGapAnalyzer {
  private options: GapDetectionOptions;

  constructor(options: Partial<GapDetectionOptions> = {}) {
    this.options = { ...DEFAULT_GAP_OPTIONS, ...options };
  }

  /**
   * 加载医嘱和护理记录数据
   * @param ordersFile 医嘱CSV文件路径
   * @param recordsFile 护理记录CSV文件路径
   * @returns 医嘱和护理记录数组
   */
  async loadData(
    ordersFile: string,
    recordsFile: string
  ): Promise<{ orders: Order[]; records: NursingRecord[] }> {
    const [orders, records] = await Promise.all([
      parseOrdersFromCSV(ordersFile),
      parseNursingRecordsFromCSV(recordsFile),
    ]);

    return { orders, records };
  }

  /**
   * 运行缺口检测
   * @param orders 医嘱数组
   * @param records 护理记录数组
   * @returns 缺口检测结果
   */
  runDetection(orders: Order[], records: NursingRecord[]): GapResult[] {
    // 根据数据量选择检测方法
    // 大数据量（>5000条医嘱或>10000条记录）使用分块处理
    const useChunked = orders.length > 5000 || records.length > 10000;
    const gaps = useChunked
      ? detectGapsInChunks(orders, records, this.options)
      : detectGaps(orders, records, this.options);

    // 推断缺口原因
    inferReasonsForGaps(gaps, orders, records);

    return gaps;
  }

  /**
   * 生成报告
   * @param result 分析结果
   * @param formats 输出格式数组 ('html', 'json', 'both')
   * @param outputDir 输出目录（可选，默认 ./output）
   */
  generateReports(
    result: AnalysisResult,
    formats: ('html' | 'json' | 'both')[] = ['both'],
    outputDir?: string
  ): void {
    const outDir = outputDir || path.join(process.cwd(), 'output');

    // 确保输出目录存在
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }

    for (const format of formats) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const baseName = `gap-analysis-${timestamp}`;

      if (format === 'html' || format === 'both') {
        const htmlPath = path.join(outDir, `${baseName}.html`);
        saveHTMLReport(result, htmlPath);
        console.log(`HTML 报告已保存: ${htmlPath}`);
      }

      if (format === 'json' || format === 'both') {
        const jsonPath = path.join(outDir, `${baseName}.json`);
        saveJSONReport(result, jsonPath);
        console.log(`JSON 报告已保存: ${jsonPath}`);
      }
    }
  }

  /**
   * 执行完整分析流程
   * @param input 分析输入参数
   * @returns 分析结果
   */
  async analyze(input: AnalyzeInput): Promise<AnalysisResult> {
    const {
      ordersFile,
      recordsFile,
      outputDir,
      format = 'both',
      windowHours = 24,
      mentionThreshold = 0.3,
      longTermWindowDays = 7,
      highGapLevelOnly = false,
      chunkSize = 1000,
    } = input;

    // 更新检测选项
    this.options = {
      windowHours,
      mentionThreshold,
      longTermWindowDays,
      highGapLevelOnly,
      chunkSize,
    };

    console.log('开始加载数据...');
    const { orders, records } = await this.loadData(ordersFile, recordsFile);
    console.log(`加载完成: ${orders.length} 条医嘱, ${records.length} 条护理记录`);

    console.log('开始缺口检测...');
    const gaps = this.runDetection(orders, records);
    console.log(`检测完成: 发现 ${gaps.length} 个缺口`);

    console.log('生成统计汇总...');
    const summary = generateComprehensiveSummary(gaps, orders.length, 'day');
    const departmentSummaries = summarizeByDepartment(gaps);
    const orderTypeSummaries = summarizeByOrderType(gaps);
    const timeRangeSummaries = summarizeByTimeRange(gaps, 'day');
    const levelDistribution = summarizeByLevel(gaps);
    const highRiskDepartments = getHighRiskDepartments(departmentSummaries, 0.5);
    const topGapReasons = getTopGapReasons(gaps, 5);

    // 构建分析结果
    const result: AnalysisResult = {
      analyzedAt: new Date(),
      totalOrders: orders.length,
      totalRecords: records.length,
      gaps,
      summary,
      departmentSummaries,
      orderTypeSummaries,
      timeRangeSummaries,
      levelDistribution,
      highRiskDepartments,
      topGapReasons,
      options: {
        windowHours,
        mentionThreshold,
        longTermWindowDays,
        highGapLevelOnly,
        chunkSize,
      },
    };

    // 生成报告
    if (format === 'html' || format === 'json' || format === 'both') {
      console.log('生成报告...');
      const formats = format === 'both' ? ['html', 'json'] : [format as 'html' | 'json'];
      this.generateReports(result, formats as ('html' | 'json' | 'both')[], outputDir);
    }

    return result;
  }
}

/**
 * 快速分析函数（使用默认选项）
 * @param ordersFile 医嘱CSV文件路径
 * @param recordsFile 护理记录CSV文件路径
 * @param outputDir 输出目录
 * @returns 分析结果
 */
export async function quickAnalyze(
  ordersFile: string,
  recordsFile: string,
  outputDir?: string
): Promise<AnalysisResult> {
  const analyzer = new DialogueGapAnalyzer();
  return analyzer.analyze({
    ordersFile,
    recordsFile,
    outputDir,
    format: outputDir ? 'both' : undefined,
  });
}
