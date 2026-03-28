import { parseNursingRecordsFromString } from '../parsers/nursingRecordParser';
import { validateNursingRecord } from '../validators/nursingRecordValidator';
import { NursingRecord } from '../types/nursingRecord';

describe('NursingRecordParser', () => {
  describe('parseNursingRecordsFromString', () => {
    it('应该正确解析有效的护理记录CSV', async () => {
      const csvContent = `patientId,admissionId,recordTime,content,nurseId
P001,A001,2026-03-20 08:30:00,患者今日开始静脉抗感染治疗,N001
P002,A002,2026-03-20 09:00:00,遵医嘱监测血糖,N002`;

      const records = await parseNursingRecordsFromString(csvContent);

      expect(records).toHaveLength(2);
      expect(records[0].patientId).toBe('P001');
      expect(records[0].admissionId).toBe('A001');
      expect(records[0].nurseId).toBe('N001');
      expect(records[0].content).toBe('患者今日开始静脉抗感染治疗');
      expect(records[0].recordTime).toBeInstanceOf(Date);

      expect(records[1].patientId).toBe('P002');
      expect(records[1].nurseId).toBe('N002');
    });

    it('应该处理空CSV内容', async () => {
      const csvContent = `patientId,admissionId,recordTime,content,nurseId`;

      const records = await parseNursingRecordsFromString(csvContent);

      expect(records).toHaveLength(0);
    });

    it('应该跳过空行', async () => {
      const csvContent = `patientId,admissionId,recordTime,content,nurseId
P001,A001,2026-03-20 08:30:00,患者今日开始治疗,N001

P002,A002,2026-03-20 09:00:00,遵医嘱监测,N002`;

      const records = await parseNursingRecordsFromString(csvContent);

      expect(records).toHaveLength(2);
    });

    it('应该处理带BOM的CSV', async () => {
      const csvContent = `\uFEFFpatientId,admissionId,recordTime,content,nurseId
P001,A001,2026-03-20 08:30:00,患者今日开始治疗,N001`;

      const records = await parseNursingRecordsFromString(csvContent);

      expect(records).toHaveLength(1);
      expect(records[0].patientId).toBe('P001');
    });

    it('应该处理trim空白字符', async () => {
      const csvContent = `patientId,admissionId,recordTime,content,nurseId
  P001  ,  A001  ,2026-03-20 08:30:00,  患者今日开始治疗  ,  N001  `;

      const records = await parseNursingRecordsFromString(csvContent);

      expect(records).toHaveLength(1);
      expect(records[0].patientId).toBe('P001');
      expect(records[0].admissionId).toBe('A001');
      expect(records[0].nurseId).toBe('N001');
    });
  });
});

describe('NursingRecordValidator', () => {
  describe('validateNursingRecord', () => {
    it('应该验证有效的护理记录', () => {
      const record: Partial<NursingRecord> = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2026-03-20 08:30:00'),
        content: '患者今日开始治疗',
        nurseId: 'N001',
      };

      const result = validateNursingRecord(record);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('应该拒绝缺少patientId的记录', () => {
      const record: Partial<NursingRecord> = {
        patientId: '',
        admissionId: 'A001',
        recordTime: new Date('2026-03-20 08:30:00'),
        content: '患者今日开始治疗',
        nurseId: 'N001',
      };

      const result = validateNursingRecord(record);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('patientId 为必填字段');
    });

    it('应该拒绝缺少admissionId的记录', () => {
      const record: Partial<NursingRecord> = {
        patientId: 'P001',
        admissionId: '',
        recordTime: new Date('2026-03-20 08:30:00'),
        content: '患者今日开始治疗',
        nurseId: 'N001',
      };

      const result = validateNursingRecord(record);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('admissionId 为必填字段');
    });

    it('应该拒绝缺少recordTime的记录', () => {
      const record: Partial<NursingRecord> = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: undefined as any,
        content: '患者今日开始治疗',
        nurseId: 'N001',
      };

      const result = validateNursingRecord(record);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('recordTime 为必填字段');
    });

    it('应该拒绝无效的recordTime格式', () => {
      const record: Partial<NursingRecord> = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: 'invalid-date' as any,
        content: '患者今日开始治疗',
        nurseId: 'N001',
      };

      const result = validateNursingRecord(record);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('recordTime 必须是有效的日期格式');
    });

    it('应该拒绝缺少content的记录', () => {
      const record: Partial<NursingRecord> = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2026-03-20 08:30:00'),
        content: '',
        nurseId: 'N001',
      };

      const result = validateNursingRecord(record);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('content 为必填字段');
    });

    it('应该拒绝缺少nurseId的记录', () => {
      const record: Partial<NursingRecord> = {
        patientId: 'P001',
        admissionId: 'A001',
        recordTime: new Date('2026-03-20 08:30:00'),
        content: '患者今日开始治疗',
        nurseId: '',
      };

      const result = validateNursingRecord(record);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('nurseId 为必填字段');
    });

    it('应该收集多个验证错误', () => {
      const record: Partial<NursingRecord> = {
        patientId: '',
        admissionId: '',
        recordTime: undefined as any,
        content: '',
        nurseId: '',
      };

      const result = validateNursingRecord(record);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(1);
    });
  });
});
