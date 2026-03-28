import * as fs from 'fs';
import { parse } from 'csv-parse';
import { Order, inferOrderType } from '../types/order';
import { validateOrder, ValidationResult } from '../validators/orderValidator';

/**
 * CSV列定义
 */
const CSV_COLUMNS = ['patientId', 'admissionId', 'orderType', 'content', 'startTime', 'endTime', 'department'];

/**
 * 解析医嘱CSV文件
 * @param filePath CSV文件路径
 * @returns 医嘱数组
 */
export async function parseOrdersFromCSV(filePath: string): Promise<Order[]> {
  return new Promise((resolve, reject) => {
    const orders: Order[] = [];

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
          const startTime = new Date(record.startTime);
          const endTime = record.endTime ? new Date(record.endTime) : undefined;

          // 如果orderType为空，根据内容推断
          const rawOrderType = record.orderType as string;
          let orderType: Order['orderType'];
          if (!rawOrderType || rawOrderType === '') {
            orderType = inferOrderType(record.content);
          } else {
            orderType = rawOrderType as Order['orderType'];
          }

          const order: Order = {
            patientId: record.patientId,
            admissionId: record.admissionId,
            orderType,
            content: record.content,
            startTime,
            endTime,
            department: record.department,
          };

          // 验证
          const validation = validateOrder(order);
          if (!validation.valid) {
            console.warn(`警告: 第 ${orders.length + 1} 行验证失败: ${validation.errors.join(', ')}`);
          }

          orders.push(order);
        } catch (err) {
          console.warn(`警告: 解析第 ${orders.length + 1} 行时出错:`, err);
        }
      }
    });

    parser.on('error', (err) => {
      reject(new Error(`CSV解析错误: ${err.message}`));
    });

    parser.on('end', () => {
      resolve(orders);
    });
  });
}

/**
 * 从CSV内容字符串解析（不依赖文件）
 * @param csvContent CSV内容字符串
 * @returns 医嘱数组
 */
export async function parseOrdersFromString(csvContent: string): Promise<Order[]> {
  return new Promise((resolve, reject) => {
    const orders: Order[] = [];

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
          const startTime = new Date(record.startTime);
          const endTime = record.endTime ? new Date(record.endTime) : undefined;

          // 如果orderType为空，根据内容推断
          const rawOrderType = record.orderType as string;
          let orderType: Order['orderType'];
          if (!rawOrderType || rawOrderType === '') {
            orderType = inferOrderType(record.content);
          } else {
            orderType = rawOrderType as Order['orderType'];
          }

          const order: Order = {
            patientId: record.patientId,
            admissionId: record.admissionId,
            orderType,
            content: record.content,
            startTime,
            endTime,
            department: record.department,
          };

          const validation = validateOrder(order);
          if (!validation.valid) {
            console.warn(`警告: 第 ${orders.length + 1} 行验证失败: ${validation.errors.join(', ')}`);
          }

          orders.push(order);
        } catch (err) {
          console.warn(`警告: 解析第 ${orders.length + 1} 行时出错:`, err);
        }
      }
    });

    parser.on('error', (err) => {
      reject(new Error(`CSV解析错误: ${err.message}`));
    });

    parser.on('end', () => {
      resolve(orders);
    });

    parser.write(csvContent);
    parser.end();
  });
}
