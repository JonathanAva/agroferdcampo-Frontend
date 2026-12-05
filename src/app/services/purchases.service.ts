import { apiRequest } from '../config/api';

export interface PurchaseItemDto {
  productId: number;
  quantity: number;
  unitCost: number;
  unitType?: string;
  unitFactor?: number;
}

export interface CreatePurchaseDto {
  supplierId: number;
  referenceDoc?: string;
  invoiceNumber?: string;
  purchaseNumber?: string | number;
  expectedDate?: string;
  notes?: string;
  applyrent?: boolean;
  items: PurchaseItemDto[];
}

export interface UpdatePurchaseDto extends Partial<CreatePurchaseDto> {
  changeReason?: string;
}

export interface PurchaseAuditLog {
  id: number;
  purchaseId: number;
  userId: number;
  reason: string;
  previousValues: any;
  modifiedValues: any;
  changesSummary?: any;
  createdAt: string;
  user?: {
    id: number;
    fullName: string;
    email: string;
  };
}

export interface ReceivePurchaseItemDto {
  productId: number;
  received: number;
  expirationDate?: string;
  lotCode?: string;
}

export interface ReceivePurchaseDto {
  notes?: string;
  items: ReceivePurchaseItemDto[];
  linkedCashEntryId?: number;
  /** URL devuelta por uploadsService.uploadSupplierInvoice */
  invoiceUrl?: string;
  invoiceNumber?: string;
}

/** Recepción de mercadería de una orden, con la factura del proveedor si se adjuntó */
export interface PurchaseReceipt {
  id: number;
  receivedAt: string;
  notes?: string | null;
  invoiceUrl?: string | null;
  invoiceNumber?: string | null;
  items?: { productId: number; received: number | string }[];
}

export interface Lot {
  id: number;
  productId: number;
  branchId: number;
  lotCode: string | null;
  quantity: number;
  unitCost: number | null;
  expirationDate: string | null;
  purchaseReceiptItemId: number | null;
  createdAt: string;
}

// Desglose de unidades por costo (lotes activos agrupados por unitCost), del más viejo al más nuevo.
export interface LotCostSummary {
  unitCost: number | null;
  quantity: number;
  oldestExpirationDate: string | null;
  firstReceivedAt: string;
}

export async function getLotCostSummary(productId: number): Promise<LotCostSummary[]> {
  return apiRequest<LotCostSummary[]>(`/inventory/lots/${productId}/cost-summary`);
}

export interface PayPurchaseDto {
  paymentMethod: 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';
  cashSource: 'CAJA_GENERAL' | 'CAJA_CHICA';
  paymentRef?: string;
  transferReceiptUrl?: string;
}

export interface UnlinkedPayment {
  id: number;
  amount: number;
  description: string;
  date: string;
  reference?: string;
}

export interface PurchaseResponse {
  id: number;
  branchId: number;
  userId: number;
  supplierId: number;
  referenceDoc?: string;
  invoiceNumber?: string;
  purchaseNumber?: string | number;
  status: 'BORRADOR' | 'CONFIRMADA' | 'RECIBIDA' | 'CANCELADA';
  paymentStatus: 'PENDIENTE' | 'PARCIAL' | 'PAGADO';
  totalAmount: string | number;
  paidAmount: string | number;
  expectedDate?: string;
  dueDate?: string;
  receivedAt?: string;
  notes?: string;
  applyrent?: boolean;
  isPaid: boolean;
  paymentMethod?: string;
  createdAt: string;
  supplier?: {
    id: number;
    name: string;
    email?: string;
    phone?: string;
    nit?: string;
  };
  user?: {
    id: number;
    fullName: string;
  };
  items: Array<{
    id: number;
    productId: number;
    quantity: number;
    receivedQuantity: number;
    unitCost: string | number;
    totalCost: string | number;
    product?: {
      id: number;
      name: string;
      internalCode?: string;
    };
  }>;
  receipts?: PurchaseReceipt[];
  auditLogs?: PurchaseAuditLog[];
  _count?: {
    auditLogs: number;
  };
}

export interface PaginatedPurchases {
  data: PurchaseResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PurchaseFilters {
  page?: number;
  limit?: number;
  status?: string;
  supplierId?: number;
  startDate?: string;
  endDate?: string;
  isPaid?: string;
}

export const purchasesService = {
  createPurchase: async (payload: CreatePurchaseDto): Promise<PurchaseResponse> => {
    return await apiRequest<PurchaseResponse>('/purchases', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getUnlinkedPayments: async (): Promise<UnlinkedPayment[]> => {
    return await apiRequest<UnlinkedPayment[]>('/purchases/unlinked-payments');
  },

  getPurchases: async (filters: PurchaseFilters = {}): Promise<PaginatedPurchases> => {
    const params = new URLSearchParams();
    if (filters.page) params.set('page', String(filters.page));
    if (filters.limit) params.set('limit', String(filters.limit));
    if (filters.status && filters.status !== 'TODOS') params.set('status', filters.status);
    if (filters.supplierId) params.set('supplierId', String(filters.supplierId));
    if (filters.startDate) params.set('startDate', filters.startDate);
    if (filters.endDate) params.set('endDate', filters.endDate);
    if (filters.isPaid) params.set('isPaid', filters.isPaid);

    return await apiRequest<PaginatedPurchases>(`/purchases?${params.toString()}`);
  },

  getPurchaseDetail: async (id: number): Promise<PurchaseResponse> => {
    return await apiRequest<PurchaseResponse>(`/purchases/${id}`);
  },

  updatePurchase: async (id: number, payload: UpdatePurchaseDto): Promise<PurchaseResponse> => {
    return await apiRequest<PurchaseResponse>(`/purchases/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getPurchaseAuditLogs: async (id: number): Promise<PurchaseAuditLog[]> => {
    return await apiRequest<PurchaseAuditLog[]>(`/purchases/${id}/audit`);
  },

  confirmPurchase: async (id: number): Promise<PurchaseResponse> => {
    return await apiRequest<PurchaseResponse>(`/purchases/${id}/confirm`, {
      method: 'POST',
    });
  },

  cancelPurchase: async (id: number): Promise<PurchaseResponse> => {
    return await apiRequest<PurchaseResponse>(`/purchases/${id}/cancel`, {
      method: 'POST',
    });
  },

  receivePurchase: async (id: number, payload: ReceivePurchaseDto): Promise<PurchaseResponse> => {
    return await apiRequest<PurchaseResponse>(`/purchases/${id}/receive`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /** Adjunta o reemplaza la factura del proveedor de una recepción ya registrada */
  attachReceiptInvoice: async (purchaseId: number, receiptId: number, payload: { invoiceUrl: string; invoiceNumber?: string }): Promise<PurchaseReceipt> => {
    return await apiRequest<PurchaseReceipt>(`/purchases/${purchaseId}/receipts/${receiptId}/invoice`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  payPurchase: async (id: number, payload: PayPurchaseDto): Promise<PurchaseResponse> => {
    return await apiRequest<PurchaseResponse>(`/purchases/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getLastProductCost: async (
    productId: number,
    supplierId?: number,
  ): Promise<{
    productId: number;
    lastCost: number | null;
    rawUnitCost: number | null;
    unitType: string | null;
    unitFactor: number;
    source: string;
    lastPurchaseDate: string | null;
    supplierName: string | null;
  }> => {
    const qs = supplierId ? `?supplierId=${supplierId}` : '';
    return await apiRequest(`/purchases/last-cost/${productId}${qs}`);
  },
};

export const getSuppliers = async (name?: string, isActive?: string) => {
  const params = new URLSearchParams();
  if (name) params.set('name', name);
  if (isActive) params.set('isActive', isActive);
  return await apiRequest(`/suppliers?${params.toString()}`);
};

export const createSupplier = async (data: any) => {
  return await apiRequest('/suppliers', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export const updateSupplier = async (id: number, data: any) => {
  return await apiRequest(`/suppliers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
};

