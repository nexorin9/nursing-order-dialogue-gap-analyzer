/**
 * 配置管理模块单元测试
 */
import {
  loadConfig,
  getDepartmentMappings,
  normalizeDepartmentName,
  saveConfig,
  generateConfigExample,
  DEFAULT_CONFIG,
} from '../config';
import * as fs from 'fs';
import * as path from 'path';

describe('config', () => {
  const testConfigPath = path.join(__dirname, 'test-config.json');
  const testEnvVarPrefix = 'TEST_NURSING_ORDER_';

  afterEach(() => {
    // 清理测试文件
    if (fs.existsSync(testConfigPath)) {
      fs.unlinkSync(testConfigPath);
    }
    // 清理环境变量
    delete process.env.TEST_NURSING_ORDER_WINDOW_HOURS;
    delete process.env.TEST_NURSING_ORDER_MENTION_THRESHOLD;
    delete process.env.TEST_NURSING_ORDER_LOG_LEVEL;
    delete process.env.TEST_NURSING_ORDER_VERBOSE;
  });

  describe('loadConfig', () => {
    it('应返回默认配置当没有配置文件和环境变量时', () => {
      const config = loadConfig({
        configPath: 'non-existent-config.json',
        loadEnvFile: false,
        ignoreMissingConfig: true,
      });

      expect(config.detection?.windowHours).toBe(24);
      expect(config.detection?.mentionThreshold).toBe(0.3);
      expect(config.detection?.longTermWindowDays).toBe(7);
      expect(config.report?.format).toBe('both');
      expect(config.report?.outputDir).toBe('output');
      expect(config.logLevel).toBe('info');
    });

    it('应从配置文件加载配置', () => {
      const testConfig = {
        detection: {
          windowHours: 48,
          mentionThreshold: 0.5,
        },
        logLevel: 'debug' as const,
      };
      fs.writeFileSync(testConfigPath, JSON.stringify(testConfig), 'utf-8');

      const config = loadConfig({
        configPath: testConfigPath,
        loadEnvFile: false,
      });

      expect(config.detection?.windowHours).toBe(48);
      expect(config.detection?.mentionThreshold).toBe(0.5);
      expect(config.logLevel).toBe('debug');
    });

    it('应从环境变量覆盖配置', () => {
      process.env.TEST_NURSING_ORDER_WINDOW_HOURS = '72';
      process.env.TEST_NURSING_ORDER_MENTION_THRESHOLD = '0.6';
      process.env.TEST_NURSING_ORDER_LOG_LEVEL = 'verbose';
      process.env.TEST_NURSING_ORDER_VERBOSE = 'true';

      const config = loadConfig({
        configPath: 'non-existent-config.json',
        envPrefix: testEnvVarPrefix,
        loadEnvFile: false,
        ignoreMissingConfig: true,
      });

      expect(config.detection?.windowHours).toBe(72);
      expect(config.detection?.mentionThreshold).toBe(0.6);
      expect(config.logLevel).toBe('verbose');
      expect(config.verbose).toBe(true);
    });

    it('环境变量应优先于配置文件', () => {
      const testConfig = {
        detection: {
          windowHours: 48,
        },
      };
      fs.writeFileSync(testConfigPath, JSON.stringify(testConfig), 'utf-8');
      process.env.TEST_NURSING_ORDER_WINDOW_HOURS = '96';

      const config = loadConfig({
        configPath: testConfigPath,
        envPrefix: testEnvVarPrefix,
        loadEnvFile: false,
      });

      expect(config.detection?.windowHours).toBe(96);
    });

    it('应验证配置有效性 - 无效时间窗口', () => {
      const testConfig = {
        detection: {
          windowHours: -5,
        },
      };
      fs.writeFileSync(testConfigPath, JSON.stringify(testConfig), 'utf-8');

      expect(() =>
        loadConfig({
          configPath: testConfigPath,
          loadEnvFile: false,
        })
      ).toThrow('无效的时间窗口');
    });

    it('应验证配置有效性 - 无效匹配阈值', () => {
      const testConfig = {
        detection: {
          mentionThreshold: 1.5,
        },
      };
      fs.writeFileSync(testConfigPath, JSON.stringify(testConfig), 'utf-8');

      expect(() =>
        loadConfig({
          configPath: testConfigPath,
          loadEnvFile: false,
        })
      ).toThrow('无效的匹配阈值');
    });

    it('应验证配置有效性 - 无效日志级别', () => {
      const testConfig = {
        logLevel: 'invalid',
      };
      fs.writeFileSync(testConfigPath, JSON.stringify(testConfig), 'utf-8');

      expect(() =>
        loadConfig({
          configPath: testConfigPath,
          loadEnvFile: false,
        })
      ).toThrow('无效的日志级别');
    });

    it('应验证配置有效性 - 无效报告格式', () => {
      const testConfig = {
        report: {
          format: 'invalid',
        },
      };
      fs.writeFileSync(testConfigPath, JSON.stringify(testConfig), 'utf-8');

      expect(() =>
        loadConfig({
          configPath: testConfigPath,
          loadEnvFile: false,
        })
      ).toThrow('无效的报告格式');
    });

    it('应验证配置有效性 - 科室映射字段检查', () => {
      const testConfig = {
        department: {
          mappings: [{ original: '内科' }],
        },
      };
      fs.writeFileSync(testConfigPath, JSON.stringify(testConfig), 'utf-8');

      expect(() =>
        loadConfig({
          configPath: testConfigPath,
          loadEnvFile: false,
        })
      ).toThrow('科室映射必须包含 original 和 normalized 字段');
    });

    it('应忽略不存在的配置文件当 ignoreMissingConfig 为 true', () => {
      const config = loadConfig({
        configPath: 'non-existent-config.json',
        loadEnvFile: false,
        ignoreMissingConfig: true,
      });

      expect(config.detection?.windowHours).toBe(24);
    });

    it('应支持高等级缺口过滤的环境变量', () => {
      process.env.TEST_NURSING_ORDER_HIGH_GAP_ONLY = 'true';

      const config = loadConfig({
        configPath: 'non-existent-config.json',
        envPrefix: testEnvVarPrefix,
        loadEnvFile: false,
        ignoreMissingConfig: true,
      });

      expect(config.detection?.highGapLevelOnly).toBe(true);
    });

    it('应支持输出目录的环境变量', () => {
      process.env.TEST_NURSING_ORDER_OUTPUT_DIR = 'custom-output';

      const config = loadConfig({
        configPath: 'non-existent-config.json',
        envPrefix: testEnvVarPrefix,
        loadEnvFile: false,
        ignoreMissingConfig: true,
      });

      expect(config.report?.outputDir).toBe('custom-output');
    });

    it('应支持最大缺口数的环境变量', () => {
      process.env.TEST_NURSING_ORDER_MAX_GAPS = '500';

      const config = loadConfig({
        configPath: 'non-existent-config.json',
        envPrefix: testEnvVarPrefix,
        loadEnvFile: false,
        ignoreMissingConfig: true,
      });

      expect(config.report?.maxGaps).toBe(500);
    });
  });

  describe('getDepartmentMappings', () => {
    it('应返回空的 Map 当没有配置映射时', () => {
      const mappings = getDepartmentMappings(DEFAULT_CONFIG);
      expect(mappings.size).toBe(0);
    });

    it('应返回配置中的科室映射 Map', () => {
      const config = {
        ...DEFAULT_CONFIG,
        department: {
          mappings: [
            { original: '内科一病区', normalized: '内科' },
            { original: '内科二病区', normalized: '内科' },
          ],
        },
      };

      const mappings = getDepartmentMappings(config);
      expect(mappings.size).toBe(2);
      expect(mappings.get('内科一病区')).toBe('内科');
      expect(mappings.get('内科二病区')).toBe('内科');
    });
  });

  describe('normalizeDepartmentName', () => {
    it('应返回原始名称当没有配置映射时', () => {
      const result = normalizeDepartmentName('内科', DEFAULT_CONFIG);
      expect(result).toBe('内科');
    });

    it('应返回映射后的名称当存在映射时', () => {
      const config = {
        ...DEFAULT_CONFIG,
        department: {
          mappings: [{ original: '内科一病区', normalized: '内科' }],
        },
      };

      const result = normalizeDepartmentName('内科一病区', config);
      expect(result).toBe('内科');
    });

    it('应返回原始名称当不存在映射时', () => {
      const config = {
        ...DEFAULT_CONFIG,
        department: {
          mappings: [{ original: '内科一病区', normalized: '内科' }],
        },
      };

      const result = normalizeDepartmentName('外科', config);
      expect(result).toBe('外科');
    });
  });

  describe('saveConfig', () => {
    it('应正确保存配置到文件', () => {
      const config = {
        ...DEFAULT_CONFIG,
        detection: {
          windowHours: 48,
          mentionThreshold: 0.5,
        },
      };

      saveConfig(config, testConfigPath);

      const saved = JSON.parse(fs.readFileSync(testConfigPath, 'utf-8'));
      expect(saved.detection.windowHours).toBe(48);
      expect(saved.detection.mentionThreshold).toBe(0.5);
    });

    it('保存时不应包含 env 字段', () => {
      const config = {
        ...DEFAULT_CONFIG,
        env: { SECRET: 'value' },
      };

      saveConfig(config, testConfigPath);

      const saved = JSON.parse(fs.readFileSync(testConfigPath, 'utf-8'));
      expect(saved.env).toBeUndefined();
    });
  });

  describe('generateConfigExample', () => {
    it('应生成有效的 JSON 配置示例', () => {
      const example = generateConfigExample();
      const parsed = JSON.parse(example);

      expect(parsed.version).toBe('1.0.0');
      expect(parsed.detection?.windowHours).toBe(24);
      expect(parsed.department?.mappings).toBeDefined();
      expect(Array.isArray(parsed.department?.mappings)).toBe(true);
    });

    it('生成的示例不应包含 env 字段', () => {
      const example = generateConfigExample();
      const parsed = JSON.parse(example);
      expect(parsed.env).toBeUndefined();
    });
  });

  describe('DEFAULT_CONFIG', () => {
    it('应包含所有必需的配置项', () => {
      expect(DEFAULT_CONFIG.detection).toBeDefined();
      expect(DEFAULT_CONFIG.detection?.windowHours).toBe(24);
      expect(DEFAULT_CONFIG.detection?.mentionThreshold).toBe(0.3);
      expect(DEFAULT_CONFIG.report).toBeDefined();
      expect(DEFAULT_CONFIG.report?.format).toBe('both');
      expect(DEFAULT_CONFIG.logLevel).toBe('info');
    });
  });
});
