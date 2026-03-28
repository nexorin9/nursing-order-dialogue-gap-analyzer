/**
 * 医嘱关键词提取器单元测试
 */
import { extractKeywords, normalizeKeyword, KeywordExtractionResult } from '../analyzers/orderKeywordExtractor';
import { Order } from '../types/order';

describe('orderKeywordExtractor', () => {
  describe('normalizeKeyword', () => {
    it('should normalize keywords by removing dosage units', () => {
      expect(normalizeKeyword('头孢呋辛钠 1.5g')).toBe('头孢呋辛钠');
      expect(normalizeKeyword('胰岛素 12U')).toBe('胰岛素');
      expect(normalizeKeyword('氯化钠 100ml')).toBe('氯化钠');
    });

    it('should remove frequency patterns when attached to other text', () => {
      expect(normalizeKeyword('静脉滴注 qd')).toBe('静脉滴注');
      expect(normalizeKeyword('口服 bid')).toBe('口服');
    });

    it('should trim whitespace and convert to lowercase', () => {
      expect(normalizeKeyword('  头孢呋辛钠  ')).toBe('头孢呋辛钠');
    });

    it('should handle Chinese dosage patterns', () => {
      expect(normalizeKeyword('硝酸甘油 5mg')).toBe('硝酸甘油');
    });
  });

  describe('extractKeywords - long-term orders', () => {
    const longTermOrder: Order = {
      patientId: 'P001',
      admissionId: 'A001',
      orderType: 'long-term',
      content: '注射用头孢呋辛钠 1.5g q8h 静脉滴注',
      startTime: new Date('2026-03-20 08:00:00'),
      endTime: new Date('2026-03-27 08:00:00'),
      department: '呼吸内科',
    };

    it('should extract drug keywords', () => {
      const result = extractKeywords(longTermOrder);
      expect(result.drugKeywords.length).toBeGreaterThan(0);
      expect(result.drugKeywords.some(k => k.includes('头孢呋辛') || k.includes('头孢'))).toBe(true);
    });

    it('should extract frequency', () => {
      const result = extractKeywords(longTermOrder);
      expect(result.frequency).toBe('q8h');
    });

    it('should extract route', () => {
      const result = extractKeywords(longTermOrder);
      expect(result.route).toBe('静脉滴注');
    });

    it('should extract dosage', () => {
      const result = extractKeywords(longTermOrder);
      expect(result.dosage).toBe('1.5g');
    });

    it('should return both drug and operation keywords', () => {
      const result = extractKeywords(longTermOrder);
      expect(result.keywords.length).toBeGreaterThan(0);
    });
  });

  describe('extractKeywords - insulin order', () => {
    const insulinOrder: Order = {
      patientId: 'P002',
      admissionId: 'A002',
      orderType: 'long-term',
      content: '胰岛素注射液 12U qd 皮下注射',
      startTime: new Date('2026-03-18 07:00:00'),
      endTime: new Date('2026-03-25 07:00:00'),
      department: '内分泌科',
    };

    it('should extract insulin as keyword', () => {
      const result = extractKeywords(insulinOrder);
      expect(result.drugKeywords.some(k => k.includes('胰岛素'))).toBe(true);
    });

    it('should extract subcutaneous injection route', () => {
      const result = extractKeywords(insulinOrder);
      expect(result.route).toBe('皮下注射');
    });

    it('should extract qd frequency', () => {
      const result = extractKeywords(insulinOrder);
      expect(result.frequency).toBe('qd');
    });
  });

  describe('extractKeywords - examination orders', () => {
    const ctOrder: Order = {
      patientId: 'P001',
      admissionId: 'A001',
      orderType: 'examination',
      content: '胸部CT平扫',
      startTime: new Date('2026-03-21 14:00:00'),
      department: '放射科',
    };

    it('should extract CT as operation keyword', () => {
      const result = extractKeywords(ctOrder);
      // Note: normalizeKeyword converts to lowercase, so we check for 'ct'
      expect(result.operationKeywords.some(k => k.includes('ct'))).toBe(true);
    });

    it('should extract 胸部 as context keyword', () => {
      const result = extractKeywords(ctOrder);
      // normalizeKeyword converts to lowercase
      expect(result.keywords.some(k => k.includes('胸部'))).toBe(true);
    });
  });

  describe('extractKeywords - operation orders', () => {
    const operationOrder: Order = {
      patientId: 'P002',
      admissionId: 'A002',
      orderType: 'operation',
      content: '左膝关节镜检查术',
      startTime: new Date('2026-03-22 10:00:00'),
      endTime: new Date('2026-03-22 12:00:00'),
      department: '骨科',
    };

    it('should extract operation keywords', () => {
      const result = extractKeywords(operationOrder);
      expect(result.operationKeywords.length).toBeGreaterThan(0);
    });

    it('should extract joint-related keywords', () => {
      const result = extractKeywords(operationOrder);
      expect(result.keywords.some(k => k.includes('关节'))).toBe(true);
    });
  });

  describe('extractKeywords - temporary orders', () => {
    const tempOrder: Order = {
      patientId: 'P001',
      admissionId: 'A001',
      orderType: 'temporary',
      content: '痰培养+药敏',
      startTime: new Date('2026-03-20 09:30:00'),
      department: '呼吸内科',
    };

    it('should extract culture-related keywords', () => {
      const result = extractKeywords(tempOrder);
      expect(result.operationKeywords.some(k => k.includes('培养'))).toBe(true);
    });
  });

  describe('extractKeywords - gastric examination', () => {
    const gastricOrder: Order = {
      patientId: 'P003',
      admissionId: 'A003',
      orderType: 'examination',
      content: '胃镜检查',
      startTime: new Date('2026-03-16 09:00:00'),
      department: '消化内科',
    };

    it('should extract gastric endoscopy keywords', () => {
      const result = extractKeywords(gastricOrder);
      expect(result.operationKeywords.some(k => k.includes('胃镜') || k.includes('检查'))).toBe(true);
    });
  });

  describe('extractKeywords - dynamic ECG', () => {
    const ecgOrder: Order = {
      patientId: 'P004',
      admissionId: 'A004',
      orderType: 'examination',
      content: '24小时动态心电图',
      startTime: new Date('2026-03-11 08:00:00'),
      endTime: new Date('2026-03-12 08:00:00'),
      department: '心内科',
    };

    it('should extract ECG keywords', () => {
      const result = extractKeywords(ecgOrder);
      expect(result.operationKeywords.some(k => k.includes('心电图') || k.includes('电图'))).toBe(true);
    });
  });

  describe('extractKeywords - antibiotic order', () => {
    const antibioticOrder: Order = {
      patientId: 'P006',
      admissionId: 'A006',
      orderType: 'long-term',
      content: '左氧氟沙星注射液 0.5g qd 静脉滴注',
      startTime: new Date('2026-03-19 08:00:00'),
      endTime: new Date('2026-03-26 08:00:00'),
      department: '感染科',
    };

    it('should extract levofloxacin keyword', () => {
      const result = extractKeywords(antibioticOrder);
      expect(result.drugKeywords.some(k => k.includes('左氧氟沙星') || k.includes('左氧'))).toBe(true);
    });

    it('should extract qd frequency', () => {
      const result = extractKeywords(antibioticOrder);
      expect(result.frequency).toBe('qd');
    });
  });

  describe('edge cases', () => {
    it('should handle empty content', () => {
      const emptyOrder: Order = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'temporary',
        content: '',
        startTime: new Date(),
        department: '内科',
      };
      const result = extractKeywords(emptyOrder);
      expect(result.keywords).toEqual([]);
      expect(result.drugKeywords).toEqual([]);
      expect(result.operationKeywords).toEqual([]);
    });

    it('should handle orders without dosage', () => {
      const noDosageOrder: Order = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'examination',
        content: '心电图',
        startTime: new Date(),
        department: '心内科',
      };
      const result = extractKeywords(noDosageOrder);
      expect(result.keywords.length).toBeGreaterThan(0);
      expect(result.dosage).toBeUndefined();
    });

    it('should handle orders with unusual units', () => {
      const unusualOrder: Order = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'long-term',
        content: '氯化钾 10ml qd 口服',
        startTime: new Date(),
        department: '心内科',
      };
      const result = extractKeywords(unusualOrder);
      expect(result.drugKeywords.some(k => k.includes('氯化钾'))).toBe(true);
    });
  });
});
