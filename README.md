# 护理-医嘱对话缺口分析器

> NLP对比护理记录与医嘱文本，检测护理记录中从未提及的「沉默医嘱」，识别执行/记录缺口，输出对话缺口报告和HTML可视化。

## 项目背景

在日常护理工作中，护士需要根据医嘱执行各项护理操作并记录在护理记录中。然而在实际工作中，可能存在以下情况：

- **执行了但未记录**：护士执行了医嘱但忘记书写护理记录
- **记录了其他内容**：护理记录书写了与医嘱无关的内容
- **完全未执行**：医嘱被遗漏执行

本工具通过NLP技术对比护理记录与医嘱文本，自动检测「沉默医嘱」（在时间窗口内护理记录从未提及的医嘱），帮助护士长和质控科发现护理记录与医嘱执行之间的语义不一致问题。

## 核心功能

- **医嘱关键词提取**：从医嘱内容中提取可匹配的关键词（药品名、操作名称、剂量等）
- **护理记录NLP语义分析**：从护理记录文本中提取已提及的医嘱关键词
- **对话缺口检测**：对齐医嘱和护理记录时间窗口，检测沉默医嘱
- **缺口原因推断**：基于缺口特征推断可能的原因（执行了未记录 vs 未执行 vs 记录了其他内容）
- **统计汇总分析**：按科室、按时间段、按医嘱类型汇总缺口分布
- **HTML可视化报告**：使用ECharts展示缺口分布图、科室对比、时间线等
- **JSON结构化输出**：便于后续系统集成

## 技术栈

- **Node.js / TypeScript**：主开发语言
- **CSV-parse**：医嘱和护理记录CSV文件解析
- **ECharts**：可视化图表
- **Commander.js**：CLI命令行接口

## 目录结构

```
nursing-order-dialogue-gap-analyzer/
├── data/                      # 示例数据目录
├── templates/                 # HTML报告模板
├── src/
│   ├── analyzers/             # 分析器模块
│   ├── parsers/              # CSV解析器
│   ├── reporters/            # 报告生成器
│   ├── types/                # TypeScript类型定义
│   └── utils/                # 工具函数
├── .gitignore
├── README.md
└── buymeacoffee.png
```

## 输入数据格式

### 医嘱CSV格式

```csv
patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,长期医嘱,测血压 bid,2024-01-01 08:00,2024-01-01 18:00,心内科
P001,A001,临时医嘱,地西泮 5mg 肌注,2024-01-01 10:00,,心内科
```

### 护理记录CSV格式

```csv
patientId,admissionId,recordTime,content,nurseId
P001,A001,2024-01-01 08:30,患者血压 130/85，遵医嘱予以口服降压药,NS001
P001,A001,2024-01-01 09:00,患者诉失眠，遵医嘱予以安定 5mg 口服,NS001
```

## 使用方法

### 安装

```bash
npm install
npm run build
```

### CLI基本用法

```bash
# 安装依赖并构建
npm install
npm run build

# 分析医嘱和护理记录（同时输出HTML和JSON）
npm run analyze -- orders.csv records.csv

# 指定输出目录
npm run analyze -- orders.csv records.csv --output ./output

# 仅输出HTML报告
npm run analyze -- orders.csv records.csv --format html

# 仅输出JSON报告
npm run analyze -- orders.csv records.csv --format json

# 自定义时间窗口（小时）
npm run analyze -- orders.csv records.csv --window-hours 24

# 仅检测高等级缺口
npm run analyze -- orders.csv records.csv --high-gap-only

# 显示详细调试信息
npm run analyze -- orders.csv records.csv --verbose

# 静默模式（只显示关键信息）
npm run analyze -- orders.csv records.csv --quiet

# 自定义日志级别
npm run analyze -- orders.csv records.csv --log-level debug

# 控制大数据批处理大小
npm run analyze -- orders.csv records.csv --chunk-size 500

# 查看CSV格式说明
nursing-order-gap-analyzer help-format
```

### CLI选项

| 选项 | 说明 |
|------|------|
| `analyze <orders-file> <records-file>` | 分析医嘱与护理记录之间的对话缺口 |
| `--output, -o <dir>` | 输出目录（默认 output） |
| `--format, -f <format>` | 输出格式：html, json, both（默认 both） |
| `--threshold, -t <number>` | 关键词匹配阈值 0-1（默认 0.3） |
| `--window-hours, -w <number>` | 临时医嘱时间窗口（小时，默认 24） |
| `--long-term-days, -l <number>` | 长期医嘱时间窗口（天，默认 7） |
| `--high-gap-only` | 仅检测高等级缺口 |
| `--chunk-size, -c <number>` | 批处理大小，用于大数据量优化（默认 1000） |
| `--verbose, -v` | 显示详细输出（包括调试信息） |
| `--quiet, -q` | 静默模式，只显示关键信息 |
| `--log-level <level>` | 日志级别：debug, info, warn, error, quiet |
| `--no-summary` | 不显示摘要信息 |
| `--help, -h` | 显示帮助信息 |
| `--version, -V` | 显示版本号 |
| `help-format` | 显示 CSV 文件格式说明 |

## 输出报告解读

### 缺口等级说明

- **高危缺口（high）**：该医嘱时间窗口内有多条护理记录，但均未提及该医嘱
- **中危缺口（medium）**：该医嘱时间窗口内有一条护理记录，但未提及该医嘱
- **低危缺口（low）**：该医嘱时间窗口内有一条护理记录部分提及该医嘱

### 缺口原因推断

| 推断原因 | 说明 |
|----------|------|
| 执行了未记录 | 同时段有其他护理记录但未提及该医嘱 |
| 未执行 | 该时间段无护理记录 |
| 漏记录 | 护理记录提及了部分内容但未完整记录 |

## 示例数据

项目提供了示例数据集，位于 `data/` 目录：

- `sample-orders.csv`：示例医嘱数据
- `sample-nursing-records.csv`：示例护理记录数据
- `sample-report.html`：示例HTML报告

运行示例分析：

```bash
npm run analyze -- data/sample-orders.csv data/sample-nursing-records.csv --output ./data
```

## 常见问题FAQ

**Q1: 如何理解缺口等级？**
- **高缺口（high）**：该医嘱时间窗口内有多条护理记录，但均未提及该医嘱。这是最值得关注的缺口，可能意味着执行了未记录。
- **中缺口（medium）**：该医嘱时间窗口内有一条护理记录，但未提及该医嘱。
- **低缺口（low）**：该医嘱时间窗口内有一条护理记录部分提及该医嘱。

**Q2: 关键词匹配阈值有什么用？**
`--threshold` 控制匹配的严格程度。值越低（接近0）越宽松，只要护理记录中有部分关键词匹配即算提及；值越高（接近1）越严格，需要更高比例的关键词匹配。

**Q3: 时间窗口如何计算？**
- 临时医嘱：从 `startTime` 开始往后推 `window-hours` 小时（默认24小时）
- 长期医嘱：从 `startTime` 到 `endTime`，最大不超过 `long-term-days` 天（默认7天）

**Q4: 大数据量场景下如何优化性能？**
使用 `--chunk-size` 选项控制批处理大小，默认1000条。对于数万条记录的大医院数据，建议设置为500-1000。

**Q5: 为什么有些医嘱被标记为高缺口？**
高缺口表示：该医嘱时间窗口内有多条护理记录，但这些记录中都没有提及该医嘱。这可能是：① 执行了但未记录；② 记录了其他内容；③ 确实未执行。工具会给出可能的原因推断供参考。

**Q6: 如何只关注高风险科室？**
使用 `--high-gap-only` 选项可以只检测高等级缺口，减少噪音，更专注于问题最大的医嘱。

**Q7: HTML报告中的图表有什么含义？**
- **科室缺口率柱状图**：各科室的缺口率对比，红色越高代表问题越严重
- **医嘱类型缺口饼图**：不同类型医嘱的缺口分布
- **缺口等级玫瑰图**：高/中/低缺口的比例
- **时间热力图**：缺口随时间分布的密度

**Q8: 支持哪些语言的医嘱和护理记录？**
目前主要支持中文和英文的医嘱/护理记录。关键词提取器内置了常见药品词库（600+）和操作词库（500+）。

## 开发指南

```bash
# 运行测试
npm test

# 构建项目
npm run build

# 开发模式（构建+运行）
npm run dev
```

## 许可证

MIT License

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
