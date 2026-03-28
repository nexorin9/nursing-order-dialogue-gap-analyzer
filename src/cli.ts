/**
 * CLI 命令行接口
 * 护理-医嘱对话缺口分析器
 */
import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import { parseOrdersFromCSV } from './parsers/orderParser';
import { parseNursingRecordsFromCSV } from './parsers/nursingRecordParser';
import { detectGaps, GapDetectionOptions, GapResult } from './analyzers/dialogueGapDetector';
import { inferReasonsForGaps } from './analyzers/gapReasonInferrer';
import {
  summarizeByDepartment,
  summarizeByOrderType,
  summarizeByTimeRange,
  summarizeByLevel,
  calculateGapRate,
  calculateMentionRate,
  getTopGapReasons,
} from './analyzers/statisticsAnalyzer';
import { generateHTMLReport, saveHTMLReport } from './reporters/htmlReporter';
import { generateJSONReport, saveJSONReport } from './reporters/jsonReporter';
import { AnalysisResult, AnalyzeInput } from './types/analysisResult';
import { Order } from './types/order';
import { NursingRecord } from './types/nursingRecord';
import { logger, setLogLevel, LogLevel, parseLogLevel, createLogger } from './utils/logger';
import {
  AppError,
  FileError,
  ParseError,
  ValidationError,
  AnalysisError,
  formatErrorMessage,
  isFatalError,
} from './utils/errors';

// 版本号
const VERSION = '1.0.0';

/**
 * 初始化全局错误处理
 */
function setupGlobalErrorHandlers(verbose: boolean = false): void {
  // 处理未捕获的异常
  process.on('uncaughtException', (error: Error) => {
    if (isFatalError(error)) {
      console.error('\x1b[31m【致命错误】未捕获的异常:\x1b[0m');
      console.error(formatErrorMessage(error));
      if (verbose) {
        console.error('\n堆栈跟踪:');
        console.error(error.stack);
      }
      console.error('\n程序遇到无法恢复的错误，即将退出。');
      process.exit(1);
    } else {
      // 非致命错误，打印警告但继续执行
      logger.warn(`【警告】捕获到未处理异常: ${error.message}`);
    }
  });

  // 处理未 Promise 拒绝
  process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
    logger.error(`【未处理的 Promise 拒绝】`);
    if (reason instanceof Error) {
      logger.error(formatErrorMessage(reason));
      if (verbose) {
        console.error('\n堆栈跟踪:');
        console.error(reason.stack);
      }
    } else {
      logger.error(`拒绝原因: ${reason}`);
    }
  });
}

/**
 * 执行分析
 */
async function runAnalysis(input: AnalyzeInput): Promise<AnalysisResult> {
  logger.info('开始加载数据...');

  // 加载医嘱数据
  let orders: Order[];
  try {
    orders = await parseOrdersFromCSV(input.ordersFile);
    logger.info(`已加载 ${orders.length} 条医嘱记录`);
  } catch (error) {
    throw new FileError(`加载医嘱文件失败: ${input.ordersFile}`, input.ordersFile);
  }

  // 加载护理记录数据
  let records: NursingRecord[];
  try {
    records = await parseNursingRecordsFromCSV(input.recordsFile);
    logger.info(`已加载 ${records.length} 条护理记录`);
  } catch (error) {
    throw new FileError(`加载护理记录文件失败: ${input.recordsFile}`, input.recordsFile);
  }

  if (orders.length === 0) {
    throw new ValidationError('没有可分析的医嘱数据', 'orders');
  }

  // 检测缺口
  logger.info('开始检测对话缺口...');
  const gapOptions: GapDetectionOptions = {
    windowHours: input.windowHours || 24,
    mentionThreshold: input.mentionThreshold || 0.3,
    longTermWindowDays: input.longTermWindowDays || 7,
    highGapLevelOnly: input.highGapLevelOnly || false,
    chunkSize: input.chunkSize || 1000,
  };

  let gaps = detectGaps(orders, records, gapOptions);
  logger.info(`检测到 ${gaps.length} 个缺口`);

  // 推断缺口原因
  logger.info('开始推断缺口原因...');
  gaps = inferReasonsForGaps(gaps, orders, records);
  logger.success('原因推断完成');

  // 生成统计汇总
  const departmentSummaries = summarizeByDepartment(gaps);
  const orderTypeSummaries = summarizeByOrderType(gaps);
  const timeRangeSummaries = summarizeByTimeRange(gaps, 'day');
  const levelDistribution = summarizeByLevel(gaps);
  const overallGapRate = calculateGapRate(gaps, orders.length);
  const overallMentionRate = calculateMentionRate(gaps, orders.length);
  const topGapReasons = getTopGapReasons(gaps, 10);

  // 获取高风险科室（缺口率 > 50%）
  const highRiskDepartments = departmentSummaries.filter(d => d.gapRate > 0.5);

  const result: AnalysisResult = {
    analyzedAt: new Date(),
    totalOrders: orders.length,
    totalRecords: records.length,
    gaps,
    summary: {
      byDepartment: departmentSummaries,
      byOrderType: orderTypeSummaries,
      byTimeRange: timeRangeSummaries,
      levelDistribution,
      overallGapRate,
      overallMentionRate,
      totalOrders: orders.length,
      totalGaps: gaps.length,
    },
    departmentSummaries,
    orderTypeSummaries,
    timeRangeSummaries,
    levelDistribution,
    highRiskDepartments,
    topGapReasons,
    options: {
      windowHours: gapOptions.windowHours || 24,
      mentionThreshold: gapOptions.mentionThreshold || 0.3,
      longTermWindowDays: gapOptions.longTermWindowDays || 7,
      highGapLevelOnly: gapOptions.highGapLevelOnly || false,
      chunkSize: gapOptions.chunkSize || 1000,
    },
  };

  return result;
}

/**
 * 保存报告
 */
async function saveReports(
  result: AnalysisResult,
  outputDir: string,
  format: 'html' | 'json' | 'both'
): Promise<void> {
  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const timestamp = result.analyzedAt.toISOString().replace(/[:.]/g, '-').slice(0, 19);

  if (format === 'html' || format === 'both') {
    const htmlPath = path.join(outputDir, `gap-report-${timestamp}.html`);
    saveHTMLReport(result, htmlPath);
    logger.success(`HTML 报告已保存: ${htmlPath}`);
  }

  if (format === 'json' || format === 'both') {
    const jsonPath = path.join(outputDir, `gap-report-${timestamp}.json`);
    saveJSONReport(result, jsonPath);
    logger.success(`JSON 报告已保存: ${jsonPath}`);
  }
}

/**
 * 打印摘要信息
 */
function printSummary(result: AnalysisResult): void {
  console.log('\n========== 分析结果摘要 ==========');
  console.log(`分析时间: ${result.analyzedAt.toLocaleString('zh-CN')}`);
  console.log(`医嘱总数: ${result.totalOrders}`);
  console.log(`护理记录总数: ${result.totalRecords}`);
  console.log(`检测到的缺口: ${result.summary.totalGaps}`);
  console.log(`总体缺口率: ${(result.summary.overallGapRate * 100).toFixed(1)}%`);
  console.log(`总体提及率: ${(result.summary.overallMentionRate * 100).toFixed(1)}%`);

  console.log('\n缺口等级分布:');
  console.log(`  高缺口: ${result.levelDistribution.high}`);
  console.log(`  中缺口: ${result.levelDistribution.medium}`);
  console.log(`  低缺口: ${result.levelDistribution.low}`);

  if (result.highRiskDepartments.length > 0) {
    console.log('\n高风险科室（缺口率 > 50%）:');
    for (const dept of result.highRiskDepartments.slice(0, 5)) {
      console.log(`  ${dept.department}: ${(dept.gapRate * 100).toFixed(1)}%`);
    }
  }

  if (result.topGapReasons.length > 0) {
    console.log('\n最常见缺口原因:');
    for (const item of result.topGapReasons.slice(0, 3)) {
      console.log(`  - ${item.reason} (${item.count}次)`);
    }
  }

  console.log('\n===================================\n');
}

/**
 * 主函数
 */
async function main() {
  // 创建独立日志器用于 CLI（CLI 日志配置优先）
  const cliLogger = createLogger({ showTimestamp: true, showLevel: true });

  const program = new Command();

  program
    .name('nursing-order-gap-analyzer')
    .description('护理-医嘱对话缺口分析器：NLP对比护理记录与医嘱文本，检测沉默医嘱，识别执行/记录缺口')
    .version(VERSION);

  // analyze 命令
  program
    .command('analyze')
    .description('分析医嘱与护理记录之间的对话缺口')
    .argument('<orders-file>', '医嘱 CSV 文件路径')
    .argument('<records-file>', '护理记录 CSV 文件路径')
    .option('-o, --output <dir>', '输出目录', 'output')
    .option('-f, --format <format>', '输出格式: html, json, both', 'both')
    .option('-t, --threshold <number>', '关键词匹配阈值 (0-1)', '0.3')
    .option('-w, --window-hours <number>', '临时医嘱时间窗口（小时）', '24')
    .option('-l, --long-term-days <number>', '长期医嘱默认时间窗口（天）', '7')
    .option('--high-gap-only', '仅检测高等级缺口', false)
    .option('-c, --chunk-size <number>', '批处理大小（用于大数据量优化）', '1000')
    .option('-v, --verbose', '显示详细输出（包括调试信息）', false)
    .option('-q, --quiet', '静默模式，只显示关键信息', false)
    .option('--log-level <level>', '日志级别: debug, info, warn, error, quiet', 'info')
    .option('--no-summary', '不显示摘要信息')
    .action(async (ordersFile: string, recordsFile: string, options: Record<string, any>) => {
      // 根据选项设置日志级别
      let logLevel = LogLevel.INFO;
      if (options.quiet) {
        logLevel = LogLevel.QUIET;
      } else if (options.verbose) {
        logLevel = LogLevel.DEBUG;
      } else if (options.logLevel) {
        logLevel = parseLogLevel(options.logLevel);
      }

      cliLogger.setLevel(logLevel);
      setLogLevel(logLevel); // 设置全局日志器

      // 初始化全局错误处理
      setupGlobalErrorHandlers(options.verbose);

      try {
        // 验证文件存在
        if (!fs.existsSync(ordersFile)) {
          throw new FileError(`医嘱文件不存在: ${ordersFile}`, ordersFile);
        }
        if (!fs.existsSync(recordsFile)) {
          throw new FileError(`护理记录文件不存在: ${recordsFile}`, recordsFile);
        }

        if (options.verbose) {
          cliLogger.debug('选项:', JSON.stringify(options, null, 2));
        }

        const input: AnalyzeInput = {
          ordersFile,
          recordsFile,
          outputDir: options.output || 'output',
          format: options.format as 'html' | 'json' | 'both' || 'both',
          windowHours: parseInt(options.windowHours, 10) || 24,
          mentionThreshold: parseFloat(options.threshold) || 0.3,
          longTermWindowDays: parseInt(options.longTermDays, 10) || 7,
          highGapLevelOnly: options.highGapOnly || false,
          chunkSize: parseInt(options.chunkSize, 10) || 1000,
        };

        const result = await runAnalysis(input);

        // 保存报告
        await saveReports(result, input.outputDir!, input.format!);

        // 显示摘要
        if (options.summary !== false) {
          printSummary(result);
        }

        cliLogger.success('分析完成！');
      } catch (error) {
        if (error instanceof AppError) {
          console.error(formatErrorMessage(error));
          if (options.verbose && error instanceof ParseError) {
            console.error('\n详细信息:');
            console.error(error.stack);
          }
        } else {
          console.error(formatErrorMessage(error as Error));
          if (options.verbose) {
            console.error('\n堆栈跟踪:');
            console.error((error as Error).stack);
          }
        }
        process.exit(1);
      }
    });

  // help 命令显示额外信息
  program
    .command('help-format')
    .description('显示 CSV 文件格式说明')
    .action(() => {
      console.log(`
========== CSV 文件格式说明 ==========

【医嘱 CSV 文件 (orders-file)】
必需列：
  - patientId: 患者ID
  - admissionId: 入院ID
  - orderType: 医嘱类型 (long-term/temporary/operation/examination)
  - content: 医嘱内容
  - startTime: 开始时间 (ISO 8601 格式)
  - endTime: 结束时间（可选，ISO 8601 格式）
  - department: 开嘱科室

示例：
patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,long-term,注射用头孢唑林钠 1g q8h,2024-01-15T08:00:00,2024-01-22T08:00:00,内科
P001,A001,temporary,急查血常规,2024-01-15T10:00:00,,内科

【护理记录 CSV 文件 (records-file)】
必需列：
  - patientId: 患者ID
  - admissionId: 入院ID
  - recordTime: 记录时间 (ISO 8601 格式)
  - content: 记录内容
  - nurseId: 护士ID

示例：
patientId,admissionId,recordTime,content,nurseId
P001,A001,2024-01-15T08:30:00,按医嘱执行注射用头孢唑林钠，无不良反应,N001
P001,A001,2024-01-15T09:00:00,患者主诉头晕，血压正常,N001

=========================================
      `);
    });

  await program.parseAsync(process.argv);
}

// 导出供测试使用
export { runAnalysis, saveReports, printSummary, main, setupGlobalErrorHandlers };

// 运行主函数
main().catch((error) => {
  console.error(formatErrorMessage(error));
  process.exit(1);
});
