import { apiRequest } from '../config/api';

export interface CreditSummary {
  totalCxC: number;
  totalVencido: number;
  totalPorVencer: number;
  totalClientes: number;
  totalSinFecha: number;
}

export interface CreditPayment {
  id: number;
  creditSaleId?: number;
  amount: number | string;
  paymentMethod: string;
  reference?: string;
  notes?: string;
  receiptUrl?: string;
  createdAt: string;
  user?: { id?: number; fullName: string };
  customer?: { id: number; name: string };
  creditSale?: {
    id: number;
    saleId?: number | null;
    originalAmount?: number | string | null;
    remainingAmount?: number | string | null;
    paidAmount?: number | string | null;
    status?: string | null;
    dueDate?: string | null;
    notes?: string | null;
    createdAt?: string | null;
    sale?: {
      id: number;
      createdAt?: string;
      totalAmount?: number | string;
      status?: string;
      dteResponse?: {
        numeroControl?: string | null;
        codigoGeneracion?: string | null;
        estado?: string | null;
      } | null;
    } | null;
  };
  /** ANULADO: el abono se conserva, pero su monto volvió al saldo del crédito */
  status?: 'ACTIVO' | 'ANULADO';
  paymentType?: 'ABONO' | 'PAGO_TOTAL' | string | null;
  balanceBefore?: number | string | null;
  balanceAfter?: number | string | null;
  voidedAt?: string | null;
  voidReason?: string | null;
  voidedBy?: { id?: number; fullName: string } | null;
}

export interface CreditSale {
  id: number;
  saleId?: number | null;
  customerId: number;
  branchId: number;
  originalAmount: number | string;
  paidAmount: number | string;
  remainingAmount: number | string;
  dueDate?: string | null;
  status: 'PENDIENTE' | 'VENCIDO' | 'PAGADO' | 'ANULADO';
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: number;
    name: string;
    phone?: string;
  };
  sale?: {
    id: number;
    totalAmount: string;
    createdAt: string;
    invoiceNumber?: string;
  };
  payments?: CreditPayment[];
}

export interface GroupedCreditCustomer {
  customer: {
    id: number;
    name: string;
    creditLimit: string | number;
    creditBalance: string | number;
  };
  creditSales: CreditSale[];
  totalDebt: number;
  totalPaid: number;
  totalRemaining: number;
  nearestDueDate: string | null;
  status: 'PENDIENTE' | 'VENCIDO' | 'PAGADO' | 'ANULADO';
}

export interface RegisterPaymentDto {
  amount: number;
  paymentMethod: string;
  reference?: string;
  notes?: string;
  receiptUrl?: string;
  cashRegisterId?: number | null;
}

export interface MultiPaymentItemDto {
  creditSaleId: number;
  amount: number;
}

export interface RegisterMultiPaymentDto {
  customerId: number;
  payments: MultiPaymentItemDto[];
  paymentMethod: string;
  reference?: string;
  notes?: string;
  receiptUrl?: string;
  cashRegisterId?: number | null;
}

export interface MultiPaymentResponse {
  batchId: string;
  totalAmount: number;
  paymentMethod: string;
  paymentCount: number;
  payments: CreditPayment[];
  customer: {
    id: number;
    name: string;
    creditBalance: number | string;
  };
  affectedSales: CreditSale[];
}

export interface CreateManualCreditDto {
  customerId: number;
  amount: number;
  dueDate: string;
  notes?: string;
}

export type CreditDocumentStatus = 'SOLICITADO' | 'RECIBIDO' | 'RECHAZADO';

export type CreditDocumentType =
  | 'DUI'
  | 'NIT'
  | 'COMPROBANTE_INGRESOS'
  | 'RECIBO_SERVICIOS'
  | 'CARTA_TRABAJO'
  | 'ESTADO_CUENTA_BANCO'
  | 'ESCRITURA_PROPIEDAD'
  | 'FIADOR'
  | 'REFERENCIA_COMERCIAL'
  | 'FOTO_NEGOCIO'
  | 'OTRO';

export interface CreditDocument {
  id: number;
  customerId: number;
  documentType: CreditDocumentType;
  documentName: string;
  status: CreditDocumentStatus;
  notes?: string;
  fileUrl?: string;
  requestedAt: string;
  receivedAt?: string;
  creator?: { fullName: string };
}

export interface CreateCreditDocumentDto {
  documentType: CreditDocumentType;
  documentName: string;
  status?: CreditDocumentStatus;
  notes?: string;
  fileUrl?: string;
}

export interface UpdateCreditDocumentDto {
  status?: CreditDocumentStatus;
  notes?: string;
  fileUrl?: string;
  receivedAt?: string;
}


export const creditService = {
  getCredits: (params?: { page?: number; limit?: number; status?: string; customerId?: number }) => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== '') {
          query.append(key, String(value));
        }
      });
    }
    return apiRequest<any>(`/credit?${query.toString()}`);
  },

  getGroupedCredits: (params?: { page?: number; limit?: number; status?: string; excludeCancelled?: boolean }) => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== '') {
          query.append(key, String(value));
        }
      });
    }
    return apiRequest<any>(`/credit/grouped?${query.toString()}`);
  },

  getSummary: () => {
    return apiRequest<CreditSummary>('/credit/summary');
  },

  createManualCredit: (data: CreateManualCreditDto) => {
    return apiRequest<CreditSale>('/credit', {
      method: 'POST',
      body: JSON.stringify({ ...data, amount: Number(data.amount) }),
    });
  },

  getAging: () => {
    return apiRequest<any>('/credit/aging');
  },

  getCreditDetail: (id: number) => {
    return apiRequest<CreditSale>(`/credit/${id}`);
  },

  getPayments: (id: number) => {
    return apiRequest<CreditPayment[]>(`/credit/${id}/payments`);
  },

  getAllPayments: (params?: { page?: number; limit?: number; customerId?: number; userId?: number; paymentMethod?: string; search?: string; startDate?: string; endDate?: string }) => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== '') {
          query.append(key, String(value));
        }
      });
    }
    return apiRequest<{ data: CreditPayment[]; total: number; page: number; limit: number; totalPages: number }>(`/credit/payments?${query.toString()}`);
  },

  /** Anula un abono: su monto vuelve al saldo del crédito y su movimiento de caja queda ANULADO */
  voidPayment: (paymentId: number, reason: string) => {
    return apiRequest<CreditPayment>(`/credit/payments/${paymentId}/void`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  registerPayment: (id: number, data: RegisterPaymentDto) => {
    return apiRequest<CreditPayment>(`/credit/${id}/payment`, {
      method: 'POST',
      body: JSON.stringify({ ...data, amount: Number(data.amount) }),
    });
  },

  registerMultiPayment: (data: RegisterMultiPaymentDto) => {
    return apiRequest<MultiPaymentResponse>('/credit/multi-payment', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        payments: data.payments.map((p) => ({
          creditSaleId: Number(p.creditSaleId),
          amount: Number(p.amount),
        })),
      }),
    });
  },

  getDocuments: (customerId: number) =>
    apiRequest<CreditDocument[]>(`/credit/customer/${customerId}/documents`),

  createDocument: (customerId: number, data: CreateCreditDocumentDto) =>
    apiRequest<CreditDocument>(`/credit/customer/${customerId}/documents`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateDocument: (documentId: number, data: UpdateCreditDocumentDto) =>
    apiRequest<CreditDocument>(`/credit/documents/${documentId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteDocument: (documentId: number) =>
    apiRequest<void>(`/credit/documents/${documentId}`, {
      method: 'DELETE',
    }),
};
