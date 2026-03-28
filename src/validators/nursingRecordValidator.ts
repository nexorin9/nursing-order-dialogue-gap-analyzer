import { NursingRecord } from '../types/nursingRecord';

/**
 * 验证护理记录必填字段
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * 验证单条护理记录
 */
export function validateNursingRecord(record: Partial<NursingRecord>): ValidationResult {
  const errors: string[] = [];

  if (!record.patientId || record.patientId.trim() === '') {
    errors.push('patientId 为必填字段');
  }

  if (!record.admissionId || record.admissionId.trim() === '') {
    errors.push('admissionId 为必填字段');
  }

  if (!record.recordTime) {
    errors.push('recordTime 为必填字段');
  } else if (!(record.recordTime instanceof Date) && isNaN(Date.parse(record.recordTime as any))) {
    errors.push('recordTime 必须是有效的日期格式');
  }

  if (!record.content || record.content.trim() === '') {
    errors.push('content 为必填字段');
  }

  if (!record.nurseId || record.nurseId.trim() === '') {
    errors.push('nurseId 为必填字段');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * 验证护理记录数组，返回无效的记录及其错误
 */
export function validateNursingRecords(records: Partial<NursingRecord>[]): Map<number, ValidationResult> {
  const results = new Map<number, ValidationResult>();

  records.forEach((record, index) => {
    const result = validateNursingRecord(record);
    if (!result.valid) {
      results.set(index, result);
    }
  });

  return results;
}
