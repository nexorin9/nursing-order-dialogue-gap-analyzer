/**
 * 医嘱数据模型
 */
export interface Order {
  /** 患者ID */
  patientId: string;
  /** 入院ID */
  admissionId: string;
  /** 医嘱类型：long-term(长期)、temporary(临时)、operation(手术)、examination(检查) */
  orderType: 'long-term' | 'temporary' | 'operation' | 'examination';
  /** 医嘱内容 */
  content: string;
  /** 医嘱开始时间 */
  startTime: Date;
  /** 医嘱结束时间（可选，部分医嘱无结束时间） */
  endTime?: Date;
  /** 开嘱科室 */
  department: string;
}

export interface OrderTypeConfig {
  patterns: RegExp[];
  type: Order['orderType'];
}

/**
 * 医嘱类型识别配置
 */
export const ORDER_TYPE_CONFIGS: OrderTypeConfig[] = [
  { patterns: [/长期/, /长期医嘱/], type: 'long-term' },
  { patterns: [/临时/, /临时医嘱/], type: 'temporary' },
  { patterns: [/手术/, /术/], type: 'operation' },
  { patterns: [/检查/, /检验/, /化验/, /CT/, /MRI/, /X线/, /超声/, /心电图/], type: 'examination' },
];

/**
 * 根据医嘱内容推断类型
 */
export function inferOrderType(content: string): Order['orderType'] {
  for (const config of ORDER_TYPE_CONFIGS) {
    for (const pattern of config.patterns) {
      if (pattern.test(content)) {
        return config.type;
      }
    }
  }
  return 'temporary';
}
