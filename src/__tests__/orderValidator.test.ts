import { validateOrder, validateOrders } from '../validators/orderValidator';
import { Order } from '../types/order';

describe('orderValidator', () => {
  describe('validateOrder', () => {
    it('should pass for valid order', () => {
      const validOrder: Partial<Order> = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'long-term',
        content: '注射用头孢呋辛钠 1.5g q8h',
        startTime: new Date('2026-03-20 08:00:00'),
        department: '呼吸内科',
      };
      const result = validateOrder(validOrder);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail when patientId is missing', () => {
      const order: Partial<Order> = {
        admissionId: 'A001',
        orderType: 'long-term',
        content: 'test',
        startTime: new Date(),
        department: '内科',
      };
      const result = validateOrder(order);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('patientId 为必填字段');
    });

    it('should fail when admissionId is missing', () => {
      const order: Partial<Order> = {
        patientId: 'P001',
        orderType: 'long-term',
        content: 'test',
        startTime: new Date(),
        department: '内科',
      };
      const result = validateOrder(order);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('admissionId 为必填字段');
    });

    it('should fail for invalid orderType', () => {
      const order: Partial<Order> = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'invalid-type' as any,
        content: 'test',
        startTime: new Date(),
        department: '内科',
      };
      const result = validateOrder(order);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('orderType 值无效'))).toBe(true);
    });

    it('should fail when content is missing', () => {
      const order: Partial<Order> = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'long-term',
        content: '',
        startTime: new Date(),
        department: '内科',
      };
      const result = validateOrder(order);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('content 为必填字段');
    });

    it('should fail when startTime is missing', () => {
      const order: Partial<Order> = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'long-term',
        content: 'test',
        department: '内科',
      };
      const result = validateOrder(order);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('startTime 为必填字段');
    });

    it('should fail when endTime is before startTime', () => {
      const order: Partial<Order> = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'long-term',
        content: 'test',
        startTime: new Date('2026-03-20 08:00:00'),
        endTime: new Date('2026-03-19 08:00:00'),
        department: '内科',
      };
      const result = validateOrder(order);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('endTime 不能早于 startTime');
    });

    it('should pass when only startTime is provided (no endTime)', () => {
      const order: Partial<Order> = {
        patientId: 'P001',
        admissionId: 'A001',
        orderType: 'temporary',
        content: '一次性检查',
        startTime: new Date(),
        department: '检查科',
      };
      const result = validateOrder(order);
      expect(result.valid).toBe(true);
    });
  });

  describe('validateOrders', () => {
    it('should return empty map for all valid orders', () => {
      const orders: Partial<Order>[] = [
        {
          patientId: 'P001',
          admissionId: 'A001',
          orderType: 'long-term',
          content: 'test1',
          startTime: new Date(),
          department: '内科',
        },
        {
          patientId: 'P002',
          admissionId: 'A002',
          orderType: 'temporary',
          content: 'test2',
          startTime: new Date(),
          department: '外科',
        },
      ];
      const results = validateOrders(orders);
      expect(results.size).toBe(0);
    });

    it('should contain errors for invalid orders', () => {
      const orders: Partial<Order>[] = [
        {
          patientId: 'P001',
          admissionId: 'A001',
          orderType: 'long-term',
          content: 'test1',
          startTime: new Date(),
          department: '内科',
        },
        {
          patientId: '',
          admissionId: 'A002',
          orderType: 'temporary',
          content: 'test2',
          startTime: new Date(),
          department: '外科',
        },
      ];
      const results = validateOrders(orders);
      expect(results.size).toBe(1);
      expect(results.has(1)).toBe(true);
    });
  });
});
