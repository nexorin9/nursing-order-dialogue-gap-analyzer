/**
 * HTML 报告生成器
 * 使用 ECharts 生成可视化缺口分析报告
 */
import { AnalysisResult } from '../types/analysisResult';
import * as fs from 'fs';
import * as path from 'path';

/**
 * 科室缺口率柱状图配置
 */
function createDepartmentGapChart(result: AnalysisResult): object {
  const departments = result.departmentSummaries.map(d => d.department);
  const gapRates = result.departmentSummaries.map(d => (d.gapRate * 100).toFixed(1));
  const mentionRates = result.departmentSummaries.map(d => (d.mentionRate * 100).toFixed(1));

  return {
    title: {
      text: '各科室缺口率对比',
      left: 'center',
      textStyle: { fontSize: 16, fontWeight: 'bold' },
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const dept = params[0].name;
        const gapRate = params[0].value;
        const mentionRate = params[1].value;
        return `<strong>${dept}</strong><br/>缺口率: ${gapRate}%<br/>提及率: ${mentionRate}%`;
      },
    },
    legend: {
      data: ['缺口率', '提及率'],
      top: 25,
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: 60,
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: departments,
      axisLabel: { rotate: 30, fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      max: 100,
      axisLabel: { formatter: '{value}%' },
    },
    series: [
      {
        name: '缺口率',
        type: 'bar',
        data: gapRates,
        itemStyle: { color: '#e74c3c' },
        label: { show: true, position: 'top', formatter: '{c}%', fontSize: 10 },
      },
      {
        name: '提及率',
        type: 'bar',
        data: mentionRates,
        itemStyle: { color: '#27ae60' },
        label: { show: true, position: 'top', formatter: '{c}%', fontSize: 10 },
      },
    ],
  };
}

/**
 * 医嘱类型缺口饼图配置
 */
function createOrderTypePieChart(result: AnalysisResult): object {
  const typeLabels: Record<string, string> = {
    'long-term': '长期医嘱',
    'temporary': '临时医嘱',
    'operation': '手术医嘱',
    'examination': '检查医嘱',
  };

  const data = result.orderTypeSummaries.map(s => ({
    name: typeLabels[s.orderType] || s.orderType,
    value: s.totalGaps,
  }));

  return {
    title: {
      text: '医嘱类型缺口分布',
      left: 'center',
      textStyle: { fontSize: 16, fontWeight: 'bold' },
    },
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} ({d}%)',
    },
    legend: {
      orient: 'vertical',
      right: '5%',
      top: 'center',
    },
    series: [
      {
        name: '缺口数量',
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['40%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 4,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: {
          show: true,
          formatter: '{b}: {c}',
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 14,
            fontWeight: 'bold',
          },
        },
        data,
      },
    ],
    color: ['#3498db', '#e74c3c', '#f39c12', '#9b59b6'],
  };
}

/**
 * 缺口等级分布配置
 */
function createGapLevelChart(result: AnalysisResult): object {
  const distribution = result.levelDistribution;

  return {
    title: {
      text: '缺口等级分布',
      left: 'center',
      textStyle: { fontSize: 16, fontWeight: 'bold' },
    },
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} ({d}%)',
    },
    legend: {
      orient: 'vertical',
      right: '5%',
      top: 'center',
    },
    series: [
      {
        name: '缺口等级',
        type: 'pie',
        radius: ['35%', '65%'],
        center: ['40%', '50%'],
        roseType: 'radius',
        itemStyle: {
          borderRadius: 5,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: {
          show: true,
          formatter: '{b}\n{c} ({d}%)',
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 14,
            fontWeight: 'bold',
          },
        },
        data: [
          { name: '高缺口', value: distribution.high, itemStyle: { color: '#e74c3c' } },
          { name: '中缺口', value: distribution.medium, itemStyle: { color: '#f39c12' } },
          { name: '低缺口', value: distribution.low, itemStyle: { color: '#27ae60' } },
        ],
      },
    ],
  };
}

/**
 * 时间线热力图配置
 */
function createTimelineHeatmapChart(result: AnalysisResult): object {
  // 按日期和科室统计缺口
  const dayDeptMap = new Map<string, Map<string, number>>();

  for (const gap of result.gaps) {
    const date = gap.orderStartTime.toISOString().split('T')[0];
    if (!dayDeptMap.has(date)) {
      dayDeptMap.set(date, new Map());
    }
    const deptMap = dayDeptMap.get(date)!;
    deptMap.set(gap.department, (deptMap.get(gap.department) || 0) + 1);
  }

  // 获取所有日期和科室
  const dates = Array.from(dayDeptMap.keys()).sort();
  const allDepts = new Set<string>();
  for (const deptMap of dayDeptMap.values()) {
    for (const dept of deptMap.keys()) {
      allDepts.add(dept);
    }
  }
  const departments = Array.from(allDepts);

  // 构建热力图数据
  const data: number[][] = [];
  for (let i = 0; i < dates.length; i++) {
    const deptMap = dayDeptMap.get(dates[i])!;
    for (let j = 0; j < departments.length; j++) {
      data.push([j, i, deptMap.get(departments[j]) || 0]);
    }
  }

  return {
    title: {
      text: '缺口时间分布热力图',
      left: 'center',
      textStyle: { fontSize: 16, fontWeight: 'bold' },
    },
    tooltip: {
      formatter: (params: any) => {
        const dept = departments[params.value[0]];
        const date = dates[params.value[1]];
        const count = params.value[2];
        return `${dept}<br/>${date}<br/>缺口数: ${count}`;
      },
    },
    grid: {
      left: '3%',
      right: '10%',
      bottom: '15%',
      top: 50,
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: departments,
      splitArea: { show: true },
      axisLabel: { rotate: 30, fontSize: 10 },
    },
    yAxis: {
      type: 'category',
      data: dates,
      splitArea: { show: true },
      axisLabel: { fontSize: 10 },
    },
    visualMap: {
      min: 0,
      max: Math.max(...data.map(d => d[2]), 1),
      calculable: true,
      orient: 'vertical',
      right: '1%',
      top: 'center',
      inRange: {
        color: ['#f8f9fa', '#ffeaa7', '#fdcb6e', '#e17055', '#d63031'],
      },
    },
    series: [
      {
        name: '缺口数',
        type: 'heatmap',
        data,
        label: {
          show: true,
          fontSize: 9,
          color: '#333',
        },
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowColor: 'rgba(0, 0, 0, 0.5)',
          },
        },
      },
    ],
  };
}

/**
 * 生成 HTML 报告
 */
export function generateHTMLReport(result: AnalysisResult): string {
  // 生成各图表配置
  const departmentChart = createDepartmentGapChart(result);
  const orderTypeChart = createOrderTypePieChart(result);
  const gapLevelChart = createGapLevelChart(result);
  const timelineChart = createTimelineHeatmapChart(result);

  // 读取模板文件
  const templatePath = path.join(__dirname, '..', '..', 'templates', 'report-template.html');
  let template: string;

  if (fs.existsSync(templatePath)) {
    template = fs.readFileSync(templatePath, 'utf-8');
  } else {
    // 如果模板不存在，使用内联模板
    template = getDefaultTemplate();
  }

  // 替换占位符
  const reportDate = result.analyzedAt.toLocaleString('zh-CN');
  const overallGapRate = (result.summary.overallGapRate * 100).toFixed(1);
  const overallMentionRate = (result.summary.overallMentionRate * 100).toFixed(1);

  // 生成缺口列表 HTML
  const gapsListHTML = result.gaps.slice(0, 50).map((gap, index) => {
    const levelColor = gap.gapLevel === 'high' ? '#e74c3c' : gap.gapLevel === 'medium' ? '#f39c12' : '#27ae60';
    const levelText = gap.gapLevel === 'high' ? '高' : gap.gapLevel === 'medium' ? '中' : '低';
    const reasonsHTML = gap.reasons.length > 0
      ? `<div class="gap-reasons"><strong>可能原因:</strong> ${gap.reasons.join('; ')}</div>`
      : '';

    return `
      <tr class="gap-row">
        <td>${index + 1}</td>
        <td>${gap.patientId}</td>
        <td>${gap.department}</td>
        <td>${gap.orderType === 'long-term' ? '长期' : gap.orderType === 'temporary' ? '临时' : gap.orderType === 'operation' ? '手术' : '检查'}</td>
        <td class="gap-content" title="${escapeHtml(gap.orderContent)}">${escapeHtml(truncate(gap.orderContent, 30))}</td>
        <td><span class="gap-level level-${gap.gapLevel}">${levelText}</span></td>
        <td>${gap.recordsInWindow}</td>
        <td>${gap.mentionedRecordsCount}</td>
        <td>${gap.orderStartTime.toLocaleString('zh-CN')}</td>
        <td class="gap-reasons-cell">${reasonsHTML}</td>
      </tr>
    `;
  }).join('');

  // 科室汇总 HTML
  const deptSummaryHTML = result.departmentSummaries.map(dept => `
    <tr>
      <td>${dept.department}</td>
      <td>${dept.highGapCount}</td>
      <td>${dept.mediumGapCount}</td>
      <td>${dept.lowGapCount}</td>
      <td>${dept.totalGaps}</td>
      <td>${(dept.gapRate * 100).toFixed(1)}%</td>
      <td>${(dept.mentionRate * 100).toFixed(1)}%</td>
    </tr>
  `).join('');

  // 医嘱类型汇总 HTML
  const orderTypeSummaryHTML = result.orderTypeSummaries.map(ot => {
    const typeLabels: Record<string, string> = {
      'long-term': '长期医嘱',
      'temporary': '临时医嘱',
      'operation': '手术医嘱',
      'examination': '检查医嘱',
    };
    return `
      <tr>
        <td>${typeLabels[ot.orderType] || ot.orderType}</td>
        <td>${ot.highGapCount}</td>
        <td>${ot.mediumGapCount}</td>
        <td>${ot.lowGapCount}</td>
        <td>${ot.totalGaps}</td>
        <td>${(ot.gapRate * 100).toFixed(1)}%</td>
      </tr>
    `;
  }).join('');

  let html = template
    .replace('{{REPORT_DATE}}', reportDate)
    .replace('{{TOTAL_ORDERS}}', String(result.totalOrders))
    .replace('{{TOTAL_RECORDS}}', String(result.totalRecords))
    .replace('{{TOTAL_GAPS}}', String(result.summary.totalGaps))
    .replace('{{OVERALL_GAP_RATE}}', overallGapRate)
    .replace('{{OVERALL_MENTION_RATE}}', overallMentionRate)
    .replace('{{DEPARTMENT_CHART}}', JSON.stringify(departmentChart))
    .replace('{{ORDER_TYPE_CHART}}', JSON.stringify(orderTypeChart))
    .replace('{{GAP_LEVEL_CHART}}', JSON.stringify(gapLevelChart))
    .replace('{{TIMELINE_CHART}}', JSON.stringify(timelineChart))
    .replace('{{GAPS_LIST}}', gapsListHTML)
    .replace('{{DEPT_SUMMARY}}', deptSummaryHTML)
    .replace('{{ORDER_TYPE_SUMMARY}}', orderTypeSummaryHTML);

  return html;
}

/**
 * 转义 HTML 特殊字符
 */
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return text.replace(/[&<>"']/g, char => map[char]);
}

/**
 * 截断字符串
 */
function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

/**
 * 获取默认 HTML 模板
 */
function getDefaultTemplate(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>护理-医嘱对话缺口分析报告</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background: #f5f6fa; color: #333; line-height: 1.6; }
    .container { max-width: 1400px; margin: 0 auto; padding: 20px; }
    h1 { text-align: center; color: #2c3e50; margin-bottom: 10px; font-size: 24px; }
    .subtitle { text-align: center; color: #7f8c8d; margin-bottom: 30px; font-size: 14px; }
    .summary-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin-bottom: 30px; }
    .card { background: white; border-radius: 8px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .card-title { font-size: 12px; color: #7f8c8d; text-transform: uppercase; letter-spacing: 0.5px; }
    .card-value { font-size: 28px; font-weight: bold; color: #2c3e50; margin-top: 5px; }
    .card-value.danger { color: #e74c3c; }
    .card-value.success { color: #27ae60; }
    .section { background: white; border-radius: 8px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .section-title { font-size: 16px; font-weight: bold; color: #2c3e50; margin-bottom: 15px; border-bottom: 2px solid #3498db; padding-bottom: 8px; }
    .charts-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; margin-bottom: 20px; }
    .chart-container { background: white; border-radius: 8px; padding: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); min-height: 400px; }
    .chart { width: 100%; height: 350px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 8px; text-align: left; border-bottom: 1px solid #ecf0f1; }
    th { background: #f8f9fa; font-weight: 600; color: #2c3e50; position: sticky; top: 0; }
    tr:hover { background: #f8f9fa; }
    .gap-level { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: bold; }
    .level-high { background: #fdedec; color: #e74c3c; }
    .level-medium { background: #fef5e7; color: #f39c12; }
    .level-low { background: #eafaf1; color: #27ae60; }
    .gap-content { max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .gap-reasons { font-size: 11px; color: #7f8c8d; margin-top: 4px; }
    .gap-reasons-cell { max-width: 300px; }
    .table-wrapper { max-height: 400px; overflow-y: auto; }
    .high-risk { background: #fdedec; }
    .footer { text-align: center; color: #7f8c8d; font-size: 12px; margin-top: 30px; padding-top: 20px; border-top: 1px solid #ecf0f1; }
  </style>
</head>
<body>
  <div class="container">
    <h1>护理-医嘱对话缺口分析报告</h1>
    <div class="subtitle">生成时间: {{REPORT_DATE}}</div>

    <div class="summary-cards">
      <div class="card">
        <div class="card-title">医嘱总数</div>
        <div class="card-value">{{TOTAL_ORDERS}}</div>
      </div>
      <div class="card">
        <div class="card-title">护理记录总数</div>
        <div class="card-value">{{TOTAL_RECORDS}}</div>
      </div>
      <div class="card">
        <div class="card-title">检测到的缺口</div>
        <div class="card-value danger">{{TOTAL_GAPS}}</div>
      </div>
      <div class="card">
        <div class="card-title">总体缺口率</div>
        <div class="card-value danger">{{OVERALL_GAP_RATE}}%</div>
      </div>
      <div class="card">
        <div class="card-title">总体提及率</div>
        <div class="card-value success">{{OVERALL_MENTION_RATE}}%</div>
      </div>
    </div>

    <div class="charts-grid">
      <div class="chart-container"><div id="departmentChart" class="chart"></div></div>
      <div class="chart-container"><div id="orderTypeChart" class="chart"></div></div>
      <div class="chart-container"><div id="gapLevelChart" class="chart"></div></div>
      <div class="chart-container"><div id="timelineChart" class="chart"></div></div>
    </div>

    <div class="section">
      <div class="section-title">科室缺口汇总</div>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>科室</th>
              <th>高缺口</th>
              <th>中缺口</th>
              <th>低缺口</th>
              <th>总计</th>
              <th>缺口率</th>
              <th>提及率</th>
            </tr>
          </thead>
          <tbody>{{DEPT_SUMMARY}}</tbody>
        </table>
      </div>
    </div>

    <div class="section">
      <div class="section-title">医嘱类型缺口汇总</div>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>医嘱类型</th>
              <th>高缺口</th>
              <th>中缺口</th>
              <th>低缺口</th>
              <th>总计</th>
              <th>缺口率</th>
            </tr>
          </thead>
          <tbody>{{ORDER_TYPE_SUMMARY}}</tbody>
        </table>
      </div>
    </div>

    <div class="section">
      <div class="section-title">缺口详情列表（显示前50条）</div>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>患者ID</th>
              <th>科室</th>
              <th>类型</th>
              <th>医嘱内容</th>
              <th>等级</th>
              <th>记录数</th>
              <th>提及数</th>
              <th>开嘱时间</th>
              <th>原因分析</th>
            </tr>
          </thead>
          <tbody>{{GAPS_LIST}}</tbody>
        </table>
      </div>
    </div>

    <div class="footer">
      <p>护理-医嘱对话缺口分析器 | 由 NLP 驱动</p>
    </div>
  </div>

  <script>
    document.addEventListener('DOMContentLoaded', function() {
      // 科室缺口率柱状图
      const departmentChart = echarts.init(document.getElementById('departmentChart'));
      departmentChart.setOption(JSON.parse('{{DEPARTMENT_CHART}}'));

      // 医嘱类型缺口饼图
      const orderTypeChart = echarts.init(document.getElementById('orderTypeChart'));
      orderTypeChart.setOption(JSON.parse('{{ORDER_TYPE_CHART}}'));

      // 缺口等级分布
      const gapLevelChart = echarts.init(document.getElementById('gapLevelChart'));
      gapLevelChart.setOption(JSON.parse('{{GAP_LEVEL_CHART}}'));

      // 时间线热力图
      const timelineChart = echarts.init(document.getElementById('timelineChart'));
      timelineChart.setOption(JSON.parse('{{TIMELINE_CHART}}'));

      // 响应式调整
      window.addEventListener('resize', function() {
        departmentChart.resize();
        orderTypeChart.resize();
        gapLevelChart.resize();
        timelineChart.resize();
      });
    });
  </script>
</body>
</html>`;
}

/**
 * 将 ECharts 配置嵌入 HTML
 */
export function embedECharts(chartConfig: object): string {
  return JSON.stringify(chartConfig);
}

/**
 * 保存 HTML 报告到文件
 */
export function saveHTMLReport(result: AnalysisResult, outputPath: string): void {
  const html = generateHTMLReport(result);
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(outputPath, html, 'utf-8');
}
