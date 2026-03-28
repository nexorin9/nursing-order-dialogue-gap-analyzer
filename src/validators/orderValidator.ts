import { Order } from '../types/order';

/**
 * 验证医嘱必填字段
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * 验证单条医嘱
 */
export function validateOrder(order: Partial<Order>): ValidationResult {
  const errors: string[] = [];

  if (!order.patientId || order.patientId.trim() === '') {
    errors.push('patientId 为必填字段');
  }

  if (!order.admissionId || order.admissionId.trim() === '') {
    errors.push('admissionId 为必填字段');
  }

  if (!order.orderType) {
    errors.push('orderType 为必填字段');
  } else if (!['long-term', 'temporary', 'operation', 'examination'].includes(order.orderType)) {
    errors.push(`orderType 值无效: ${order.orderType}`);
  }

  if (!order.content || order.content.trim() === '') {
    errors.push('content 为必填字段');
  }

  if (!order.startTime) {
    errors.push('startTime 为必填字段');
  } else if (!(order.startTime instanceof Date) && isNaN(Date.parse(order.startTime as any))) {
    errors.push('startTime 必须是有效的日期格式');
  }

  if (order.endTime) {
    if (!(order.endTime instanceof Date) && isNaN(Date.parse(order.endTime as any))) {
      errors.push('endTime 必须是有效的日期格式');
    } else if (order.startTime && new Date(order.endTime) < new Date(order.startTime)) {
      errors.push('endTime 不能早于 startTime');
    }
  }

  if (!order.department || order.department.trim() === '') {
    errors.push('department 为必填字段');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * 验证医嘱数组，返回无效的医嘱及其错误
 */
export function validateOrders(orders: Partial<Order>[]): Map<number, ValidationResult> {
  const results = new Map<number, ValidationResult>();

  orders.forEach((order, index) => {
    const result = validateOrder(order);
    if (!result.valid) {
      results.set(index, result);
    }
  });

  return results;
}
