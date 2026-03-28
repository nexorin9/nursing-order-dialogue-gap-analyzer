import { parseOrdersFromString } from '../parsers/orderParser';
import { Order } from '../types/order';

describe('orderParser', () => {
  describe('parseOrdersFromString', () => {
    it('should parse valid CSV content', async () => {
      const csv = `patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,long-term,注射用头孢呋辛钠 1.5g q8h,2026-03-20 08:00:00,2026-03-27 08:00:00,呼吸内科`;

      const orders = await parseOrdersFromString(csv);

      expect(orders).toHaveLength(1);
      expect(orders[0].patientId).toBe('P001');
      expect(orders[0].admissionId).toBe('A001');
      expect(orders[0].orderType).toBe('long-term');
      expect(orders[0].content).toBe('注射用头孢呋辛钠 1.5g q8h');
      expect(orders[0].department).toBe('呼吸内科');
      expect(orders[0].startTime).toBeInstanceOf(Date);
    });

    it('should parse multiple orders', async () => {
      const csv = `patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,long-term,医嘱1,2026-03-20 08:00:00,,内科
P002,A002,temporary,医嘱2,2026-03-21 08:00:00,,外科
P003,A003,operation,医嘱3,2026-03-22 08:00:00,,手术室`;

      const orders = await parseOrdersFromString(csv);

      expect(orders).toHaveLength(3);
      expect(orders[0].patientId).toBe('P001');
      expect(orders[1].patientId).toBe('P002');
      expect(orders[2].patientId).toBe('P003');
    });

    it('should handle empty endTime', async () => {
      const csv = `patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,temporary,一次性检查,2026-03-20 08:00:00,,检查科`;

      const orders = await parseOrdersFromString(csv);

      expect(orders).toHaveLength(1);
      expect(orders[0].endTime).toBeUndefined();
    });

    it('should infer orderType when empty', async () => {
      const csv = `patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,,长期注射用药,2026-03-20 08:00:00,,内科`;

      const orders = await parseOrdersFromString(csv);

      expect(orders).toHaveLength(1);
      expect(orders[0].orderType).toBe('long-term');
    });

    it('should infer operation type from content', async () => {
      const csv = `patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,,左膝关节镜检查术,2026-03-22 10:00:00,,骨科`;

      const orders = await parseOrdersFromString(csv);

      expect(orders).toHaveLength(1);
      expect(orders[0].orderType).toBe('operation');
    });

    it('should infer examination type from content', async () => {
      const csv = `patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,,胸部CT平扫,2026-03-21 14:00:00,,放射科`;

      const orders = await parseOrdersFromString(csv);

      expect(orders).toHaveLength(1);
      expect(orders[0].orderType).toBe('examination');
    });

    it('should handle CSV with BOM', async () => {
      const csvWithBom = '\uFEFFpatientId,admissionId,orderType,content,startTime,endTime,department\nP001,A001,long-term,测试医嘱,2026-03-20 08:00:00,,内科';

      const orders = await parseOrdersFromString(csvWithBom);

      expect(orders).toHaveLength(1);
      expect(orders[0].patientId).toBe('P001');
    });

    it('should skip empty lines', async () => {
      const csv = `patientId,admissionId,orderType,content,startTime,endTime,department
P001,A001,long-term,医嘱1,2026-03-20 08:00:00,,内科

P002,A002,temporary,医嘱2,2026-03-21 08:00:00,,外科`;

      const orders = await parseOrdersFromString(csv);

      expect(orders).toHaveLength(2);
    });
  });
});
