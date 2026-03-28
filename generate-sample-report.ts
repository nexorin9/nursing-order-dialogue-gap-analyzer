/**
 * 生成示例报告脚本
 * 用于 Task #10 验证
 */
import { parseOrdersFromCSV } from './src/parsers/orderParser';
import { parseNursingRecordsFromCSV } from './src/parsers/nursingRecordParser';
import { detectGaps } from './src/analyzers/dialogueGapDetector';
import { inferReasonsForGaps } from './src/analyzers/gapReasonInferrer';
import { generateComprehensiveSummary, summarizeByDepartment, summarizeByOrderType, summarizeByTimeRange, getHighRiskDepartments, getTopGapReasons } from './src/analyzers/statisticsAnalyzer';
import { generateHTMLReport, saveHTMLReport } from './src/reporters/htmlReporter';
import { AnalysisResult } from './src/types/analysisResult';
import * as path from 'path';

async function main() {
  const dataDir = path.join(__dirname, 'data');

  console.log('正在加载医嘱数据...');
  const orders = await parseOrdersFromCSV(path.join(dataDir, 'sample-orders.csv'));
  console.log(`加载了 ${orders.length} 条医嘱`);

  console.log('正在加载护理记录...');
  const records = await parseNursingRecordsFromCSV(path.join(dataDir, 'sample-nursing-records.csv'));
  console.log(`加载了 ${records.length} 条护理记录`);

  console.log('正在检测对话缺口...');
  const gaps = detectGaps(orders, records);
  console.log(`检测到 ${gaps.length} 个缺口`);

  console.log('正在推断缺口原因...');
  const gapsWithReasons = inferReasonsForGaps(gaps, orders, records);
  console.log('原因推断完成');

  console.log('正在生成统计汇总...');
  const summary = generateComprehensiveSummary(gapsWithReasons, orders.length);
  const departmentSummaries = summarizeByDepartment(gapsWithReasons);
  const orderTypeSummaries = summarizeByOrderType(gapsWithReasons);
  const timeRangeSummaries = summarizeByTimeRange(gapsWithReasons);
  const highRiskDepartments = getHighRiskDepartments(departmentSummaries);
  const topGapReasons = getTopGapReasons(gapsWithReasons);
  console.log('统计汇总完成');

  // 构建分析结果
  const analysisResult: AnalysisResult = {
    analyzedAt: new Date(),
    totalOrders: orders.length,
    totalRecords: records.length,
    gaps: gapsWithReasons,
    summary,
    departmentSummaries,
    orderTypeSummaries,
    timeRangeSummaries,
    levelDistribution: summary.levelDistribution,
    highRiskDepartments,
    topGapReasons,
    options: {
      windowHours: 24,
      mentionThreshold: 0.3,
      longTermWindowDays: 7,
      highGapLevelOnly: false,
    },
  };

  // 生成 HTML 报告
  console.log('正在生成 HTML 报告...');
  const outputPath = path.join(dataDir, 'sample-report.html');
  saveHTMLReport(analysisResult, outputPath);
  console.log(`HTML 报告已生成: ${outputPath}`);

  // 同时在控制台输出 HTML 内容
  const html = generateHTMLReport(analysisResult);
  console.log('\n=== HTML 报告预览（前 2000 字符）===');
  console.log(html.substring(0, 2000));
  console.log('...\n');
  console.log('报告生成完成！');
}

main().catch(console.error);
