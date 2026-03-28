import * as fs from 'fs';
import { parse } from 'csv-parse';
import { NursingRecord } from '../types/nursingRecord';
import { validateNursingRecord, ValidationResult } from '../validators/nursingRecordValidator';

/**
 * 解析护理记录CSV文件
 * @param filePath CSV文件路径
 * @returns 护理记录数组
 */
export async function parseNursingRecordsFromCSV(filePath: string): Promise<NursingRecord[]> {
  return new Promise((resolve, reject) => {
    const records: NursingRecord[] = [];

    if (!fs.existsSync(filePath)) {
      reject(new Error(`文件不存在: ${filePath}`));
      return;
    }

    const parser = parse({
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
    });

    const stream = fs.createReadStream(filePath).pipe(parser);

    parser.on('readable', () => {
      let record: any;
      while ((record = parser.read()) !== null) {
        try {
          // 检查列名
          const columns = Object.keys(record);
          if (columns.length === 0) continue;

          // 转换日期
          const recordTime = new Date(record.recordTime);

          const nursingRecord: NursingRecord = {
            patientId: record.patientId,
            admissionId: record.admissionId,
            recordTime,
            content: record.content,
            nurseId: record.nurseId,
          };

          // 验证
          const validation = validateNursingRecord(nursingRecord);
          if (!validation.valid) {
            console.warn(`警告: 第 ${records.length + 1} 行验证失败: ${validation.errors.join(', ')}`);
          }

          records.push(nursingRecord);
        } catch (err) {
          console.warn(`警告: 解析第 ${records.length + 1} 行时出错:`, err);
        }
      }
    });

    parser.on('error', (err) => {
      reject(new Error(`CSV解析错误: ${err.message}`));
    });

    parser.on('end', () => {
      resolve(records);
    });
  });
}

/**
 * 从CSV内容字符串解析（不依赖文件）
 * @param csvContent CSV内容字符串
 * @returns 护理记录数组
 */
export async function parseNursingRecordsFromString(csvContent: string): Promise<NursingRecord[]> {
  return new Promise((resolve, reject) => {
    const records: NursingRecord[] = [];

    const parser = parse({
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
    });

    parser.on('readable', () => {
      let record: any;
      while ((record = parser.read()) !== null) {
        try {
          const recordTime = new Date(record.recordTime);

          const nursingRecord: NursingRecord = {
            patientId: record.patientId,
            admissionId: record.admissionId,
            recordTime,
            content: record.content,
            nurseId: record.nurseId,
          };

          const validation = validateNursingRecord(nursingRecord);
          if (!validation.valid) {
            console.warn(`警告: 第 ${records.length + 1} 行验证失败: ${validation.errors.join(', ')}`);
          }

          records.push(nursingRecord);
        } catch (err) {
          console.warn(`警告: 解析第 ${records.length + 1} 行时出错:`, err);
        }
      }
    });

    parser.on('error', (err) => {
      reject(new Error(`CSV解析错误: ${err.message}`));
    });

    parser.on('end', () => {
      resolve(records);
    });

    parser.write(csvContent);
    parser.end();
  });
}
