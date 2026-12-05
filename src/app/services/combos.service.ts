import { apiRequest } from '../config/api';

export type ComboLifecycleStatus = 'BORRADOR' | 'ACTIVA' | 'INACTIVA' | 'FINALIZADA';
export type ComboValidityStatus =
  | 'BORRADOR'
  | 'VIGENTE'
  | 'PROGRAMADO'
  | 'VENCIDO'
  | 'AGOTADO'
  | 'INACTIVO'
  | 'FINALIZADA';
export type ComboOfferType = 'OFERTA' | 'COMBO';

export interface ComboItemPayload {
  componentProductId: number;
  quantity: number;
  unitType?: string;
  unitFactor?: number;
  unitCost?: number;
  regularUnitPrice?: number;
  isBonus?: boolean;
}

export interface CreateComboPayload {
  offerType?: ComboOfferType;
  name: string;
  description?: string;
  internalCode?: string;
  barcode?: string;
  categoryId?: number;
  imageUrl?: string;
  promoPrice: number;
  regularPrice?: number;
  validFrom?: string | null;
  validUntil?: string | null;
  maxQuantity?: number | null;
  status?: ComboLifecycleStatus;
  isActive?: boolean;
  items: ComboItemPayload[];
}

export interface ComboComponentAvailability {
  productId: number;
  productName: string;
  unit: string;
  availableStock: number;
  requiredPerCombo: number;
  possibleCombos: number;
  missingForOne: number;
  isBonus: boolean;
}

export interface ProductComboItemResponse {
  id: number;
  comboId: number;
  componentProductId: number;
  quantity: number;
  unitType?: string | null;
  unitFactor: number;
  unitCost: number;
  regularUnitPrice: number;
  isBonus: boolean;
  availableStock?: number;
  possibleCombos?: number | null;
  isLimiting?: boolean;
  componentProduct?: {
    id: number;
    name: string;
    internalCode?: string | null;
    unit?: string;
    price?: string | number;
    costPrice?: string | number;
    trackStock?: boolean;
    isService?: boolean;
    imageUrl?: string | null;
    units?: Array<{
      id: number;
      unit: string;
      factor: string | number;
      priceDetalle?: string | number | null;
      priceMayorista?: string | number | null;
    }>;
  };
}

export interface ProductComboResponse {
  id: number;
  productId: number;
  offerType: ComboOfferType;
  description?: string | null;
  regularPrice: number;
  promoPrice: number;
  totalCost: number;
  bonusCostTotal?: number;
  marginPercent: number;
  validFrom?: string | null;
  validUntil?: string | null;
  maxQuantity?: number | null;
  soldQuantity?: number;
  remainingPromoQuota?: number | null;
  componentVirtualStock?: number;
  limitingComponent?: ComboComponentAvailability | null;
  shortages?: ComboComponentAvailability[];
  status?: ComboLifecycleStatus;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  virtualStock: number;
  validityStatus: ComboValidityStatus;
  savingsAmount: number;
  savingsPercent: number;
  profitAmount: number;
  product: {
    id: number;
    name: string;
    internalCode?: string | null;
    barcode?: string | null;
    imageUrl?: string | null;
    categoryId?: number | null;
    category?: { id: number; name: string } | null;
    isActive: boolean;
  };
  items: ProductComboItemResponse[];
}

export const combosService = {
  findAll: async (filters?: { search?: string; status?: string; offerType?: string }): Promise<ProductComboResponse[]> => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
    if (filters?.offerType && filters.offerType !== 'ALL') params.set('offerType', filters.offerType);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return await apiRequest<ProductComboResponse[]>(`/catalog/combos${qs}`);
  },

  findOne: async (id: number): Promise<ProductComboResponse> => {
    return await apiRequest<ProductComboResponse>(`/catalog/combos/${id}`);
  },

  create: async (payload: CreateComboPayload): Promise<ProductComboResponse> => {
    return await apiRequest<ProductComboResponse>('/catalog/combos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update: async (id: number, payload: Partial<CreateComboPayload>): Promise<ProductComboResponse> => {
    return await apiRequest<ProductComboResponse>(`/catalog/combos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  toggleActive: async (id: number, isActive: boolean): Promise<ProductComboResponse> => {
    return await apiRequest<ProductComboResponse>(`/catalog/combos/${id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  },

  updateStatus: async (id: number, status: ComboLifecycleStatus): Promise<ProductComboResponse> => {
    return await apiRequest<ProductComboResponse>(`/catalog/combos/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  remove: async (id: number): Promise<{ deleted: boolean; deactivated: boolean; message?: string }> => {
    return await apiRequest(`/catalog/combos/${id}`, {
      method: 'DELETE',
    });
  },
};
