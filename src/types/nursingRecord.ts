/**
 * 护理记录数据模型
 */
export interface NursingRecord {
  /** 患者ID */
  patientId: string;
  /** 入院ID */
  admissionId: string;
  /** 记录时间 */
  recordTime: Date;
  /** 记录内容 */
  content: string;
  /** 护士ID */
  nurseId: string;
}
