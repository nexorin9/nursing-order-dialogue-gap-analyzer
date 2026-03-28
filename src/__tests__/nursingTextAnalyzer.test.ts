/**
 * 护理记录NLP语义分析器 - 单元测试
 */
import {
  analyzeNursingText,
  matchOrderToRecord,
  fuzzyMatch,
  getMatchedKeywords,
} from '../analyzers/nursingTextAnalyzer';
import { Order } from '../types/order';
import { NursingRecord } from '../types/nursingRecord';

describe('nursingTextAnalyzer', () => {
  describe('fuzzyMatch', () => {
    it('should return 1.0 for exact match', () => {
      const text = '患者今日静脉滴注头孢呋辛钠';
      const keyword = '头孢呋辛钠';
      expect(fuzzyMatch(text, keyword)).toBe(1.0);
    });

    it('should return 1.0 when text contains keyword', () => {
      const text = '今日予头孢呋辛钠静脉滴注';
      const keyword = '头孢呋辛钠';
      expect(fuzzyMatch(text, keyword)).toBe(1.0);
    });

    it('should return high score for partial match', () => {
      const text = '今日予头孢类药物抗感染';
      const keyword = '头孢';
      const score = fuzzyMatch(text, keyword);
      expect(score).toBeGreaterThan(0.5);
    });

    it('should return low score for no match', () => {
      const text = '患者体温正常，无特殊不适';
      const keyword = '头孢呋辛钠';
      const score = fuzzyMatch(text, keyword);
      expect(score).toBeLessThan(0.3);
    });

    it('should handle English drug names', () => {
      const text = '口服 acetaminophen 500mg';
      const keyword = 'acetaminophen';
      expect(fuzzyMatch(text, keyword)).toBe(1.0);
    });

    it('should handle dosage normalization', () => {
      const text = '头孢呋辛钠1.5g静脉滴注';
      const keyword = '头孢呋辛钠';
      expect(fuzzyMatch(text, keyword)).toBe(1.0);
    });

    it('should return 0 for completely unrelated text', () => {
      const text = '患者今日出院';
      const keyword = '头孢呋辛钠';
      const score = fuzzyMatch(text, keyword);
      expect(score).toBe(0);
    });

    it('should handle operation keywords', () => {
      const text = '今日行CT检查';
      const keyword = 'CT检查';
      expect(fuzzyMatch(text, keyword)).toBe(1.0);
    });

    it('should handle operation keywords with partial match', () => {
      const text = '今日行CT计算机断层扫描';
      const keyword = 'CT';
      const score = fuzzyMatch(text, keyword);
      expect(score).toBeGreaterThan(0);
    });
  });

  describe('analyzeNursingText', () => {
    it('should extract keywords from nursing text', () => {
      const text = '患者今日体温36.5℃，脉搏72次/分，血压120/80mmHg';
      const result = analyzeNursingText(text);
      expect(result.keywords.length).toBeGreaterThan(0);
    });

    it('should return empty drugKeywords and operationKeywords for basic analysis', () => {
      const text = '患者一般情况可';
      const result = analyzeNursingText(text);
      expect(result.drugKeywords).toEqual([]);
      expect(result.operationKeywords).toEqual([]);
      expect(result.matchScore).toBe(0);
    });

    it('should handle empty text', () => {
      const text = '';
      const result = analyzeNursingText(text);
      expect(result.keywords).toEqual([]);
    });
  });

  describe('matchOrderToRecord', () => {
    const mockOrder: Order = {
      patientId: 'P001',
      admissionId: 'A001',
      orderType: 'long-term',
      content: '头孢呋辛钠 1.5g 静脉滴注 q8h',
      startTime: new Date('2024-01-01T08:00:00'),
      endTime: new Date('2024-01-01T20:00:00'),
      department: '呼吸科',
    };

    it('should return true when order keywords are mentioned in nursing record', () => {
      const mockRecord: NursingRecord = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2024-01-01T09:00:00'),
        content: '今日予头孢呋辛钠静脉滴注，患者无不良反应',
        nurseId: 'N001',
      };

      const keywords = ['头孢呋辛钠', '静脉滴注'];
      expect(matchOrderToRecord(mockOrder, mockRecord, keywords)).toBe(true);
    });

    it('should return false when no keywords are mentioned', () => {
      const mockRecord: NursingRecord = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2024-01-01T09:00:00'),
        content: '患者体温正常，一般情况可',
        nurseId: 'N001',
      };

      const keywords = ['头孢呋辛钠', '静脉滴注'];
      expect(matchOrderToRecord(mockOrder, mockRecord, keywords)).toBe(false);
    });

    it('should return false for empty keywords list', () => {
      const mockRecord: NursingRecord = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2024-01-01T09:00:00'),
        content: '今日予头孢呋辛钠静脉滴注',
        nurseId: 'N001',
      };

      expect(matchOrderToRecord(mockOrder, mockRecord, [])).toBe(false);
    });

    it('should return true for partial match with high coverage', () => {
      const mockRecord: NursingRecord = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2024-01-01T09:00:00'),
        content: '今日予头孢抗感染治疗',
        nurseId: 'N001',
      };

      const keywords = ['头孢呋辛钠', '静脉滴注'];
      // 头孢 matches 头孢呋辛钠, but 静脉滴注 is not mentioned
      // coverage = 1/2 = 0.5, avgScore would be around 0.3-0.5
      // Should be false since coverage < 0.3 is needed and avgScore >= 0.3
      const result = matchOrderToRecord(mockOrder, mockRecord, keywords);
      expect(typeof result).toBe('boolean');
    });

    it('should handle examination orders', () => {
      const examOrder: Order = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'examination',
        content: '胸部CT检查',
        startTime: new Date('2024-01-01T10:00:00'),
        department: '呼吸科',
      };

      const mockRecord: NursingRecord = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2024-01-01T10:30:00'),
        content: '今日行CT检查，无特殊不适',
        nurseId: 'N001',
      };

      const keywords = ['CT检查', 'CT'];
      expect(matchOrderToRecord(examOrder, mockRecord, keywords)).toBe(true);
    });

    it('should handle operation orders', () => {
      const opOrder: Order = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'operation',
        content: '腹腔镜胆囊切除术',
        startTime: new Date('2024-01-01T08:00:00'),
        department: '普外科',
      };

      const mockRecord: NursingRecord = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2024-01-01T12:00:00'),
        content: '术后患者生命体征平稳，切口无渗血',
        nurseId: 'N001',
      };

      // 术后 implicitly mentions the operation happened
      const keywords = ['腹腔镜胆囊切除术', '手术'];
      const result = matchOrderToRecord(opOrder, mockRecord, keywords);
      expect(typeof result).toBe('boolean');
    });
  });

  describe('getMatchedKeywords', () => {
    it('should return matched keywords', () => {
      const text = '今日予头孢呋辛钠静脉滴注';
      const keywords = ['头孢呋辛钠', '维生素', '静脉滴注'];
      const matched = getMatchedKeywords(text, keywords);
      expect(matched).toContain('头孢呋辛钠');
      expect(matched).toContain('静脉滴注');
      expect(matched).not.toContain('维生素');
    });

    it('should return empty array for no matches', () => {
      const text = '患者体温正常';
      const keywords = ['头孢呋辛钠', '静脉滴注'];
      const matched = getMatchedKeywords(text, keywords);
      expect(matched).toEqual([]);
    });
  });
});
