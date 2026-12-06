import { useState, useEffect, useRef, useMemo } from "react";
import logo from "../../assets/logo.png";
import { useNavigate } from "react-router";
import {
  Vault,
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  User,
  CreditCard,
  DollarSign,
  Printer,
  Package,
  UserPlus,
  X,
  CheckCircle2,
  AlertTriangle,
  RefreshCcw,
  FileText,
  Lock,
  Unlock,
  Save,
  Calendar as CalendarIcon,
  Upload,
  ImageIcon,
  Layers,
  Check,
  PlusCircle,
  Tag,
  Award,
  Info as InfoIcon,
} from "lucide-react";
import { usePOSTabs } from "../hooks/usePOSTabs";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Calendar } from "../components/ui/calendar";
import { apiRequest } from "../config/api";
import { createSale, sendFacturaConsumidor, sendCreditoFiscal, emitSaleDte } from "../services/sales.service";
import { createPreSale, PreSaleTicket } from "../services/pre-sales.service";
import { uploadsService } from "../services/uploads.service";
import { cashShiftsService, CashShift, BillsBreakdown, CoinsBreakdown, OpenShiftPayload, CloseShiftPayload } from "../services/cash-shifts.service";
import { quotesService } from "../services/quotes.service";
import { UNIVERSAL_PRODUCT_UNITS } from "../utils/universalProduct";
import { getLotCostSummary, LotCostSummary } from "../services/purchases.service";
import { toast } from "sonner";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { PaginationBar } from "../components/ui/pagination";
import { Input } from "../components/ui/input";
import { NumberInput } from "../components/ui/number-input";
import { SafeTransferDialog } from "../components/safe/SafeTransferDialog";
import { printSafePackageTicket } from "../utils/printSafeTicket";
import { formatSaleItemName, formatComboBonusLinesHtml } from "../utils/printSaleTicket";
import { CustomerDialog } from "../components/customers/CustomerDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../components/ui/dialog";
import { cn } from "../components/ui/utils";
import { useAuth } from "../context/AuthContext";
import { ScrollArea } from "../components/ui/scroll-area";
import { Label } from "../components/ui/label";
import { SystemConfigData } from "./SystemConfig";
import { calculateCardPrice } from "../utils/cardPricing";
import { TransportSelector, TransportData, validateTransport } from "../components/transport/TransportSelector";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "../components/ui/unsaved-changes-dialog";
import { ProductDescriptionPopover } from "../components/products/ProductDescriptionPopover";
import { ProductTechnicalSheetModal } from "../components/products/ProductTechnicalSheetModal";
import { PostSaleQuickBar, DteQuickKind } from "../components/pos/PostSaleQuickBar";

// --- Types ---
interface PriceOption {
  type: string;
  label: string;
  price: number;
}

interface POSBrand {
  id: number;
  name: string;
}

interface POSTag {
  id: number;
  name: string;
}

interface Product {
  id: number;
  internalCode: string;
  name: string;
  price: number;
  priceOptions: PriceOption[];
  stock: number;
  category: { name: string };
  subcategory?: { id: number; name: string } | null;
  brand?: { id: number; name: string } | null;
  brandId?: number | null;
  tags?: POSTag[];
  expirationDate?: string | null;
  imageUrl?: string | null;
  description?: string | null;
  unit: string;
  isUniversal?: boolean;
  isService?: boolean;
  isCombo?: boolean;
  combo?: {
    id: number;
    offerType?: 'OFERTA' | 'COMBO';
    description?: string | null;
    regularPrice: number;
    promoPrice: number;
    totalCost: number;
    marginPercent: number;
    validFrom?: string | null;
    validUntil?: string | null;
    validityStatus?: string;
    virtualStock?: number;
    items?: Array<{
      id: number;
      componentProductId: number;
      productName?: string;
      internalCode?: string | null;
      quantity: number;
      unitType?: string;
      unitFactor?: number;
      isBonus?: boolean;
    }>;
  } | null;
  activeOffer?: {
    comboId: number;
    comboProductId: number;
    name: string;
    regularPrice: number;
    promoPrice: number;
    virtualStock: number;
    maxQuantity?: number | null;
    soldQuantity?: number;
    validUntil?: string | null;
  } | null;
  serviceType?: string;
  fixedCommission?: number | string;
  units?: {
    id: number;
    unit: string;
    factor: number;
    priceDetalle?: number;
    priceMayorista?: number;
  }[];
  classification?: string | null;
  chemicalFamily?: string | null;
  agrochemicalType?: string | null;
  formulation?: string | null;
  dosage?: string | null;
  veterinaryType?: string | null;
  targetSpecies?: string | null;
  activeIngredients?: string | null;
  technicalNotes?: string | null;
  technicalData?: any;
}

interface POSSubcategory {
  id: number;
  name: string;
}

interface POSCategory {
  id: number;
  name: string;
  subcategories?: POSSubcategory[];
}

interface CartUnitSelection {
  id: string;
  unitType: string;
  unitFactor: number;
  quantity: number;
  price: number;
  originalPrice: number;
  cashPrice?: number;
  priceType: string;
  customName?: string;
  unitCost?: number;
}

const PRICE_TYPE_LABELS: Record<string, string> = {
  PUBLICO: "General",
  MAYOREO: "Mayoreo",
  ESPECIAL: "Especial",
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  EFECTIVO: "Efectivo",
  TARJETA: "Tarjeta",
  TRANSFERENCIA: "Transferencia",
  CREDITO: "Crédito",
  CONTRAENTREGA: "Contraentrega",
};

function formatExpirationDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("es-SV", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
}

function isNearExpiration(dateStr: string): boolean {
  const expDate = new Date(dateStr);
  const daysLeft = (expDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return daysLeft <= 30;
}

function cleanTicketNote(desc?: string | null): string {
  if (!desc) return "";
  return desc.replace(/\[STOCK_MODE:[^\]]+\]/g, "").trim();
}

interface CartItem extends Product {
  selections: CartUnitSelection[];
}

interface Customer {
  id: number;
  name: string;
  customerType: string;
  nit?: string;
  documentNumber?: string;
  creditLimit: string | number;
  creditBalance: string | number;
}

interface DatePickerProps {
  date?: Date;
  setDate: (date?: Date) => void;
  placeholder?: string;
}

function DatePicker({ date, setDate, placeholder }: DatePickerProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "w-full justify-start text-left font-normal bg-[var(--bg)] border-[var(--border)] h-10 px-3 hover:bg-[var(--primary)]/10 hover:border-[var(--primary)]/50 hover:text-[var(--text-main)] transition-all text-sm rounded-lg focus:ring-[var(--primary)]/20",
            !date ? "text-[var(--text-sec)]" : "text-[var(--text-main)]"
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4 text-[var(--primary)]" />
          {date ? (
            <span className="font-bold">
              {format(date, "dd/MM/yyyy")}
            </span>
          ) : (
            <span>{placeholder || "dd/mm/aaaa"}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 border-[var(--border)] shadow-2xl rounded-2xl overflow-hidden" align="start">
        <div className="bg-[var(--card)] p-1">
          <Calendar
            mode="single"
            selected={date}
            onSelect={setDate}
            initialFocus
            locale={es}
            className="p-3"
            captionLayout="dropdown-buttons"
            fromYear={new Date().getFullYear()}
            toYear={new Date().getFullYear() + 2}
            disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
          />
          <div className="flex items-center justify-between p-3 border-t border-[var(--border)] bg-[var(--bg)]/50">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setDate(undefined)} 
              className="text-[10px] font-black uppercase tracking-widest text-rose-500 hover:bg-rose-500/10 hover:text-rose-600"
            >
              Borrar
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setDate(new Date())} 
              className="text-[10px] font-black uppercase tracking-widest text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-600"
            >
              Hoy
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function calcBreakdownTotal(bills: BillsBreakdown, coins: CoinsBreakdown): number {
  let cents = 0;
  cents += bills.d100 * 10000;
  cents += bills.d50  * 5000;
  cents += bills.d20  * 2000;
  cents += bills.d10  * 1000;
  cents += bills.d5   * 500;
  cents += bills.d1   * 100;
  cents += coins.c25  * 25;
  cents += coins.c10  * 10;
  cents += coins.c5   * 5;
  cents += coins.c1   * 1;
  return cents / 100;
}

let isCheckoutSubmittingGlobal = false;
let isQuoteSubmittingGlobal = false;

function _enteroALetras(n: number): string {
  if (n === 0) return "Cero";
  const w29 = ["","Uno","Dos","Tres","Cuatro","Cinco","Seis","Siete","Ocho","Nueve",
    "Diez","Once","Doce","Trece","Catorce","Quince","Dieciséis","Diecisiete","Dieciocho","Diecinueve",
    "Veinte","Veintiuno","Veintidós","Veintitrés","Veinticuatro","Veinticinco",
    "Veintiséis","Veintisiete","Veintiocho","Veintinueve"];
  const dec = ["","","Veinte","Treinta","Cuarenta","Cincuenta","Sesenta","Setenta","Ochenta","Noventa"];
  const cen = ["","Ciento","Doscientos","Trescientos","Cuatrocientos","Quinientos",
    "Seiscientos","Setecientos","Ochocientos","Novecientos"];
  const w1  = ["","Uno","Dos","Tres","Cuatro","Cinco","Seis","Siete","Ocho","Nueve"];
  if (n <= 29) return w29[n];
  if (n < 100) return dec[Math.floor(n / 10)] + (n % 10 ? " Y " + w1[n % 10] : "");
  if (n === 100) return "Cien";
  if (n < 1000) return cen[Math.floor(n / 100)] + (n % 100 ? " " + _enteroALetras(n % 100) : "");
  if (n < 2000) return "Mil" + (n % 1000 ? " " + _enteroALetras(n % 1000) : "");
  if (n < 1_000_000) return _enteroALetras(Math.floor(n / 1000)) + " Mil" + (n % 1000 ? " " + _enteroALetras(n % 1000) : "");
  return n.toString();
}

function numerosALetras(n: number): string {
  const intPart = Math.floor(n);
  const cents = Math.round((n - intPart) * 100);
  return `${_enteroALetras(intPart)} dólares${cents > 0 ? ` con ${cents}/100` : ""}`;
}

export function POS() {
  const navigate = useNavigate();
  const isSubmittingRef = useRef(false);
  const checkoutBtnRef = useRef<HTMLButtonElement>(null);
  const quoteBtnRef = useRef<HTMLButtonElement>(null);
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  // Desglose de costo por lote, consultado bajo demanda (no viene con la búsqueda) y cacheado por producto.
  const [costSummaryByProduct, setCostSummaryByProduct] = useState<Record<number, LotCostSummary[]>>({});
  const [loadingCostSummaryId, setLoadingCostSummaryId] = useState<number | null>(null);
  const [technicalSheetProduct, setTechnicalSheetProduct] = useState<Product | null>(null);
  const [technicalSheetOpen, setTechnicalSheetOpen] = useState(false);
  const [recentCompletedSale, setRecentCompletedSale] = useState<any | null>(null);
  const [universalProduct, setUniversalProduct] = useState<Product | null>(null);
  const [showUniversalModal, setShowUniversalModal] = useState(false);
  const [universalForm, setUniversalForm] = useState({ nombre: "", medida: "UNIDAD", cantidad: "1", precio: "", costo: "" });

  // Servicios
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [serviceProduct, setServiceProduct] = useState<Product | null>(null);
  const [serviceForm, setServiceForm] = useState({ monto: "", comision: "", referencia: "" });

  const isServiceProduct = (p: Product) => p.isService || p.category?.name?.trim().toLowerCase() === "servicios";

  const handleServiceClick = (p: Product) => {
    setServiceProduct(p);
    setServiceForm({ monto: "", comision: p.fixedCommission ? String(p.fixedCommission) : "", referencia: "" });
    setShowServiceModal(true);
  };

  const addServiceToCart = () => {
    if (!serviceProduct) return;
    const monto = parseFloat(serviceForm.monto) || 0;
    const comision = parseFloat(serviceForm.comision) || 0;
    if (monto <= 0) {
      toast.error("El monto debe ser mayor a 0");
      return;
    }

    let total = 0;
    let customName = "";

    if (serviceProduct.serviceType === "SALIDA") {
      total = -monto; // Resta dinero de caja
      customName = `(SALIDA) ${serviceProduct.name} ${serviceForm.referencia ? `(${serviceForm.referencia})` : ""} - Monto: $${monto.toFixed(2)} / Com.: $${comision.toFixed(2)}`;
    } else {
      total = monto + comision; // Suma dinero a caja
      customName = `(INGRESO) ${serviceProduct.name} ${serviceForm.referencia ? `(${serviceForm.referencia})` : ""} - Monto: $${monto.toFixed(2)} / Com.: $${comision.toFixed(2)}`;
    }

    const newSelection: CartUnitSelection = {
      id: Math.random().toString(36).substring(2, 9),
      unitType: serviceProduct.unit,
      unitFactor: 1,
      quantity: 1,
      price: total,
      originalPrice: total,
      cashPrice: total,
      priceType: "PUBLICO",
      customName,
    };

    setCart((prev) => {
      const existing = prev.find((i) => i.id === serviceProduct.id);
      if (existing) {
        return prev.map((i) =>
          i.id === serviceProduct.id
            ? { ...i, selections: [...i.selections, newSelection] }
            : i
        );
      } else {
        return [...prev, { ...serviceProduct, selections: [newSelection] }];
      }
    });

    setShowServiceModal(false);
    toast.success("Servicio agregado al carrito");
  };
  const [categories, setCategories] = useState<POSCategory[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [selectedSubcategoryIds, setSelectedSubcategoryIds] = useState<number[]>([]);
  const [brands, setBrands] = useState<POSBrand[]>([]);
  const [selectedBrandIds, setSelectedBrandIds] = useState<number[]>([]);
  const [brandSearchTerm, setBrandSearchTerm] = useState("");
  const [tags, setTags] = useState<POSTag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [tagSearchTerm, setTagSearchTerm] = useState("");
  const [showExpiringSoonOnly, setShowExpiringSoonOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const posTabs = usePOSTabs();
  const cart = posTabs.activeTab.cart as CartItem[];
  const setCart = (val: CartItem[] | ((prev: CartItem[]) => CartItem[])) => {
    if (typeof val === 'function') {
      posTabs.updateTab({ cart: val(posTabs.activeTab.cart) });
    } else {
      posTabs.updateTab({ cart: val });
    }
  };
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const selectedPayment = (posTabs.activeTab?.selectedPayment || "EFECTIVO") as
    | "EFECTIVO"
    | "TARJETA"
    | "TRANSFERENCIA"
    | "CREDITO"
    | "MIXTO";
  const setSelectedPayment = (val: any) => posTabs.updateTab({ selectedPayment: val });
  
  // System Config
  const [sysConfig, setSysConfig] = useState<SystemConfigData | null>(null);
  const [branchPaymentConfig, setBranchPaymentConfig] = useState<any>(null);

  // Customer State
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState<Customer[]>([]);
  const selectedCustomer = posTabs.activeTab.selectedCustomer as Customer | null;
  const setSelectedCustomer = (val: any) => posTabs.updateTab({ selectedCustomer: val });
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [searchingCustomer, setSearchingCustomer] = useState(false);
  
  // Checkout Errors
  const [checkoutErrorAlert, setCheckoutErrorAlert] = useState<string | null>(null);

  // Advertencia de producto sin existencia
  const [zeroStockWarning, setZeroStockWarning] = useState<{
    product: Product;
    unitType?: string;
    unitFactor?: number;
    unitPrice?: number;
  } | null>(null);
  const [saleAllowNegativeStock, setSaleAllowNegativeStock] = useState<boolean | null>(null);
  const [showCheckoutZeroStockWarning, setShowCheckoutZeroStockWarning] = useState(false);

  // New Checkout States
  const [processingOverlay, setProcessingOverlay] = useState(false);
  const [showMixedPaymentModal, setShowMixedPaymentModal] = useState(false);
  const payments = posTabs.activeTab.payments;
  const setPayments = (val: any[] | ((prev: any[]) => any[])) => {
    if (typeof val === 'function') {
      posTabs.updateTab({ payments: val(posTabs.activeTab.payments) });
    } else {
      posTabs.updateTab({ payments: val });
    }
  };
  const [uploadingReceipt, setUploadingReceipt] = useState<Record<number, boolean>>({});

  // Cash Shift States
  const [activeShift, setActiveShift] = useState<CashShift | null>(null);
  const [loadingShift, setLoadingShift] = useState(true);
  const [availableRegisters, setAvailableRegisters] = useState<any[]>([]);
  const [selectedRegisterId, setSelectedRegisterId] = useState<string>("");
  const [showOpenShiftModal, setShowOpenShiftModal] = useState(false);
  const [openBills, setOpenBills] = useState<BillsBreakdown>({ d100:0, d50:0, d20:0, d10:0, d5:0, d1:0 });
  const [openCoins, setOpenCoins] = useState<CoinsBreakdown>({ c25:0, c10:0, c5:0, c1:0 });
  const [openNotes, setOpenNotes] = useState("");
  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);
  const [closeBills, setCloseBills] = useState<BillsBreakdown>({ d100:0, d50:0, d20:0, d10:0, d5:0, d1:0 });
  const [closeCoins, setCloseCoins] = useState<CoinsBreakdown>({ c25:0, c10:0, c5:0, c1:0 });
  const [closeNotes, setCloseNotes] = useState("");
  // Caja fuerte: entrega al cerrar y traslados durante el turno
  const [closeSafeDrop, setCloseSafeDrop] = useState<number | undefined>(undefined);
  const [safeTransferOpen, setSafeTransferOpen] = useState(false);
  const [closeSummary, setCloseSummary] = useState<{ expectedAmount: number; countedCash: number; difference: number } | null>(null);
  const [closeExpectedTotals, setCloseExpectedTotals] = useState<{ expectedAmount: number; expectedTarjeta: number; expectedTransferencia: number } | null>(null);

  const [showTransferSafeModal, setShowTransferSafeModal] = useState(false);
  const [transferBills, setTransferBills] = useState<BillsBreakdown>({ d100:0, d50:0, d20:0, d10:0, d5:0, d1:0 });
  const [transferCoins, setTransferCoins] = useState<CoinsBreakdown>({ c25:0, c10:0, c5:0, c1:0 });

  const canCloseDirectly = ["ADMINISTRADOR", "PROPIETARIO", "SUPERVISOR"].includes(user?.role || "");

  // Quote States
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [quoteValidDays, setQuoteValidDays] = useState<number | "">(15);
  const checkoutDueDate = posTabs.activeTab.checkoutDueDate;
  const setCheckoutDueDate = (val: any) => posTabs.updateTab({ checkoutDueDate: val });

  // Pre-venta (Ticket) States
  const [showPreSaleModal, setShowPreSaleModal] = useState(false);
  const preSaleDescription = posTabs.activeTab.preSaleDescription;
  const setPreSaleDescription = (val: any) => posTabs.updateTab({ preSaleDescription: val });
  const [preSaleLoading, setPreSaleLoading] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<PreSaleTicket | null>(null);

  // Transport State
  const transportData = posTabs.activeTab.transportData as TransportData | null;
  const setTransportData = (val: any) => posTabs.updateTab({ transportData: val });

  // Configuración y cálculo automático de precio según método de pago (Efectivo vs Tarjeta con comisión bancaria y redondeo comercial)
  const isCardFeeActive = Boolean(
    sysConfig?.enableCardFeeCalculation !== false &&
    sysConfig?.cardFeePercentage != null &&
    Number(sysConfig.cardFeePercentage) > 0
  );

  const resolveItemPriceByPayment = (
    baseCashPrice: number,
    paymentMethod: string = selectedPayment,
    isService: boolean = false
  ) => {
    if (isService) {
      return { activePrice: Number(baseCashPrice) || 0, cashPrice: Number(baseCashPrice) || 0 };
    }
    const isCard = paymentMethod === "TARJETA";
    const activePrice = (isCard && isCardFeeActive)
      ? calculateCardPrice(Number(baseCashPrice) || 0, sysConfig?.cardFeePercentage, sysConfig?.cardFeeRoundingTargets)
      : Number(baseCashPrice) || 0;
    return { activePrice, cashPrice: Number(baseCashPrice) || 0 };
  };

  const applyPaymentMethodToCart = (
    currentCart: CartItem[],
    targetPaymentMethod: string
  ): CartItem[] => {
    const isCard = targetPaymentMethod === "TARJETA";

    return currentCart.map((item) => {
      if (isServiceProduct(item)) return item;

      return {
        ...item,
        selections: item.selections.map((s) => {
          const baseCashPrice = Number(s.cashPrice ?? s.originalPrice ?? s.price) || 0;
          const targetPrice = (isCard && isCardFeeActive)
            ? calculateCardPrice(Number(baseCashPrice) || 0, sysConfig?.cardFeePercentage, sysConfig?.cardFeeRoundingTargets)
            : Number(baseCashPrice) || 0;

          return {
            ...s,
            cashPrice: baseCashPrice,
            originalPrice: Number(s.originalPrice ?? baseCashPrice) || 0,
            price: targetPrice,
          };
        }),
      };
    });
  };

  const handlePaymentMethodChange = (
    newMethod: "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "CREDITO"
  ) => {
    setSelectedPayment(newMethod);
    setCart((prevCart) => applyPaymentMethodToCart(prevCart, newMethod));
  };

  // Nota: "Apertura de Caja" (showOpenShiftModal) y "Cierre de Caja" (showCloseShiftModal)
  // tienen su propio flujo obligatorio y NO llevan este guard.
  const isDirty =
    (showUniversalModal && (
      !!universalForm.nombre.trim() ||
      !!universalForm.precio ||
      !!universalForm.costo ||
      universalForm.cantidad !== "1" ||
      universalForm.medida !== "UNIDAD"
    )) ||
    (showServiceModal && (
      !!serviceForm.monto ||
      !!serviceForm.comision ||
      !!serviceForm.referencia
    )) ||
    (showQuoteModal && quoteValidDays !== 15) ||
    (showMixedPaymentModal && (
      payments.length > 1 ||
      payments.some((p) => !!p.reference?.trim() || !!p.transferReceiptUrl)
    )) ||
    (showPreSaleModal && preSaleDescription.trim() !== "");
  const { confirmExit, isOpen: exitDialogOpen, handleConfirm: confirmDiscard, handleCancel: cancelDiscard } = useUnsavedChangesGuard(isDirty);

  const parseLocalDate = (dateStr: string) => {
    if (!dateStr) return undefined;
    const [year, month, day] = dateStr.split("-").map(Number);
    return new Date(year, month - 1, day);
  };

  const handleDateChange = (date?: Date) => {
    if (date) {
      setCheckoutDueDate(format(date, "yyyy-MM-dd"));
    } else {
      setCheckoutDueDate("");
    }
  };

  // Initial Load
  useEffect(() => {
    if (user) {
      checkActiveShift();
      searchProducts("");
      loadCategories();
      loadBrands();
      loadTags();
      loadSysConfig();
      loadBranchPaymentConfig();
      loadUniversalProduct();
    }
  }, [user]);

  const loadCategories = async () => {
    try {
      const data = await apiRequest<POSCategory[]>("/catalog/categories");
      setCategories(Array.isArray(data) ? data : []);
    } catch {
      // Silencioso: los filtros de categoría son un extra, no bloquean el POS
    }
  };

  const loadBrands = async () => {
    try {
      const data = await apiRequest<POSBrand[]>("/catalog/brands");
      setBrands(Array.isArray(data) ? data : []);
    } catch {
      // Silencioso: los filtros de marcas son un extra, no bloquean el POS
    }
  };

  const loadTags = async () => {
    try {
      const data = await apiRequest<POSTag[]>("/catalog/tags");
      setTags(Array.isArray(data) ? data : []);
    } catch {
      // Silencioso: los filtros de etiquetas son un extra, no bloquean el POS
    }
  };

  const loadUniversalProduct = async () => {
    try {
      const data = await apiRequest<any>("/catalog/products/universal");
      setUniversalProduct(
        data
          ? { id: data.id, internalCode: data.internalCode || "S/C", name: data.name, price: 0, priceOptions: [], stock: Infinity, category: { name: "General" }, unit: data.unit, isUniversal: true }
          : null
      );
    } catch {
      setUniversalProduct(null);
    }
  };

  // Persistir carrito en sessionStorage para sobrevivir recargas de página
  useEffect(() => {
    try {
      if (cart.length > 0) {
        sessionStorage.setItem('pos-cart', JSON.stringify(cart));
      } else {
        sessionStorage.removeItem('pos-cart');
      }
    } catch {
      // sessionStorage no disponible
    }
  }, [cart]);

  const loadBranchPaymentConfig = async () => {
    try {
      const branches = await apiRequest<any[]>("/branches");
      const current = branches.find(b => b.name === user?.branch);
      if (current) {
        setBranchPaymentConfig({
          acceptsCash: current.acceptsCash ?? true,
          acceptsCard: current.acceptsCard ?? true,
          acceptsTransfer: current.acceptsTransfer ?? true,
          acceptsCredit: current.acceptsCredit ?? true,
          phone: current.phone,
        });
      }
    } catch (err) {
      console.error("Error loading branch config:", err);
    }
  };

  const loadSysConfig = async () => {
    try {
      const data = await apiRequest<SystemConfigData>("/system-config");
      setSysConfig(data);
    } catch (err) {
      console.error("Error loading sys config in POS:", err);
    }
  };

  const checkActiveShift = async () => {
    setLoadingShift(true);
    try {
      const shift = await cashShiftsService.getActiveShift();
      if (shift) {
        setActiveShift(shift);
        setShowOpenShiftModal(false);
      } else {
        setActiveShift(null);
        try {
          const registers = await cashShiftsService.getAvailableRegisters();
          setAvailableRegisters(registers);
        } catch (err) {
          console.error("Error fetching registers:", err);
        }
        setShowOpenShiftModal(true);
      }
    } catch (error) {
      toast.error("Error al verificar turno de caja");
    } finally {
      setLoadingShift(false);
    }
  };

  const handleOpenShift = async () => {
    if (!selectedRegisterId) {
      toast.error("Debe seleccionar una caja para iniciar turno");
      return;
    }
    const total = calcBreakdownTotal(openBills, openCoins);
    if (total <= 0) {
      toast.error("El desglose debe sumar al menos $0.01");
      return;
    }

    try {
      setLoadingShift(true);
      const shift = await cashShiftsService.openShift({ 
        cashRegisterId: Number(selectedRegisterId),
        breakdown: { bills: openBills, coins: openCoins },
        notes: openNotes || undefined
      });
      setActiveShift(shift);
      setShowOpenShiftModal(false);
      // Reset breakdown state
      setOpenBills({ d100:0, d50:0, d20:0, d10:0, d5:0, d1:0 });
      setOpenCoins({ c25:0, c10:0, c5:0, c1:0 });
      setOpenNotes("");
      setSelectedRegisterId("");
      toast.success("Caja abierta exitosamente");
    } catch (error: any) {
      toast.error(error.message || "Error al abrir caja");
    } finally {
      setLoadingShift(false);
    }
  };

  const handleOpenCloseShiftModal = async () => {
    try {
      setLoadingShift(true);
      const totals = await cashShiftsService.getActiveShiftExpectedTotals();
      setCloseExpectedTotals(totals);
      setShowCloseShiftModal(true);
    } catch (error: any) {
      toast.error("Error al obtener totales esperados");
    } finally {
      setLoadingShift(false);
    }
  };

  const handleCloseShift = async () => {
    const total = calcBreakdownTotal(closeBills, closeCoins);
    if (total <= 0) {
      toast.error("El desglose debe sumar al menos $0.01");
      return;
    }
    if (closeSafeDrop && closeSafeDrop > total) {
      toast.error(`No puedes enviar a caja fuerte más del efectivo contado ($${total.toFixed(2)})`);
      return;
    }
    try {
      setLoadingShift(true);
      const res = await cashShiftsService.closeShift({
        breakdown: { bills: closeBills, coins: closeCoins },
        notes: closeNotes || undefined,
        ...(closeSafeDrop ? { safeDropAmount: Math.round(closeSafeDrop * 100) / 100 } : {}),
      });
      setCloseSummary(res.summary);
      setActiveShift(null);
      toast.success("Caja cerrada exitosamente");
      // Entrega a caja fuerte al cerrar: imprimir el ticket del paquete para firmar
      if (res.safePackage) {
        toast.success(`Paquete ${res.safePackage.code} enviado a caja fuerte`);
        try { printSafePackageTicket(res.safePackage, sysConfig); } catch (e: any) { toast.error(e.message); }
      }
      setCloseSafeDrop(undefined);
    } catch (error: any) {
      toast.error(error.message || "Error al cerrar caja");
    } finally {
      setLoadingShift(false);
    }
  };

  const handleRequestClose = async () => {
    if (activeShift?.closeRequested) return;
    const total = calcBreakdownTotal(closeBills, closeCoins);
    if (total <= 0) {
      toast.error("El desglose debe sumar al menos $0.01");
      return;
    }
    try {
      setLoadingShift(true);
      const updatedShift = await cashShiftsService.requestClose({
        breakdown: { bills: closeBills, coins: closeCoins },
        notes: closeNotes || undefined,
      });
      setActiveShift(updatedShift);
      toast.success("Solicitud de cierre enviada con el desglose de caja");
      setShowCloseShiftModal(false);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoadingShift(false);
    }
  };

  const printSafeTransferTicket = () => {
    const total = calcBreakdownTotal(transferBills, transferCoins);
    const date = new Date().toLocaleString();
    const branchName = user?.branch || 'Sucursal';
    const cashierName = user?.name || 'Cajero';

    const html = `
      <html>
        <head>
          <title>Ticket Caja Fuerte</title>
          <style>
            body { font-family: monospace; padding: 20px; max-width: 300px; margin: 0 auto; }
            h2 { text-align: center; margin-bottom: 5px; }
            p { margin: 2px 0; font-size: 14px; }
            .divider { border-top: 1px dashed #000; margin: 10px 0; }
            .table { width: 100%; border-collapse: collapse; }
            .table th, .table td { text-align: left; padding: 2px 0; font-size: 14px; }
            .table th:last-child, .table td:last-child { text-align: right; }
            .total { font-weight: bold; font-size: 18px; text-align: right; margin-top: 10px; }
            .center { text-align: center; }
          </style>
        </head>
        <body>
          <h2>TRANSFERENCIA A CAJA FUERTE</h2>
          <p class="center">${branchName}</p>
          <p class="center">${date}</p>
          <div class="divider"></div>
          <p><strong>Cajero:</strong> ${cashierName}</p>
          <p><strong>Caja:</strong> ${activeShift?.cashRegister?.name || 'Caja'}</p>
          <div class="divider"></div>
          <p><strong>DESGLOSE DE BILLETES</strong></p>
          <table class="table">
            ${transferBills.d100 > 0 ? `<tr><td>Billetes $100:</td><td>${transferBills.d100}</td><td>$${(transferBills.d100 * 100).toFixed(4)}</td></tr>` : ''}
            ${transferBills.d50 > 0 ? `<tr><td>Billetes $50:</td><td>${transferBills.d50}</td><td>$${(transferBills.d50 * 50).toFixed(4)}</td></tr>` : ''}
            ${transferBills.d20 > 0 ? `<tr><td>Billetes $20:</td><td>${transferBills.d20}</td><td>$${(transferBills.d20 * 20).toFixed(4)}</td></tr>` : ''}
            ${transferBills.d10 > 0 ? `<tr><td>Billetes $10:</td><td>${transferBills.d10}</td><td>$${(transferBills.d10 * 10).toFixed(4)}</td></tr>` : ''}
            ${transferBills.d5 > 0 ? `<tr><td>Billetes $5:</td><td>${transferBills.d5}</td><td>$${(transferBills.d5 * 5).toFixed(4)}</td></tr>` : ''}
            ${transferBills.d1 > 0 ? `<tr><td>Billetes $1:</td><td>${transferBills.d1}</td><td>$${(transferBills.d1 * 1).toFixed(4)}</td></tr>` : ''}
          </table>
          <div class="divider"></div>
          <p><strong>DESGLOSE DE MONEDAS</strong></p>
          <table class="table">
            ${transferCoins.c25 > 0 ? `<tr><td>Monedas $0.25:</td><td>${transferCoins.c25}</td><td>$${(transferCoins.c25 * 0.25).toFixed(4)}</td></tr>` : ''}
            ${transferCoins.c10 > 0 ? `<tr><td>Monedas $0.10:</td><td>${transferCoins.c10}</td><td>$${(transferCoins.c10 * 0.10).toFixed(4)}</td></tr>` : ''}
            ${transferCoins.c5 > 0 ? `<tr><td>Monedas $0.05:</td><td>${transferCoins.c5}</td><td>$${(transferCoins.c5 * 0.05).toFixed(4)}</td></tr>` : ''}
            ${transferCoins.c1 > 0 ? `<tr><td>Monedas $0.01:</td><td>${transferCoins.c1}</td><td>$${(transferCoins.c1 * 0.01).toFixed(4)}</td></tr>` : ''}
          </table>
          <div class="divider"></div>
          <div class="total">TOTAL: $${total.toFixed(4)}</div>
          <br><br><br>
          <div class="divider"></div>
          <p class="center">Firma Responsable</p>
          <script>
            window.onload = () => { window.print(); }
          </script>
        </body>
      </html>
    `;
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
    }
    setShowTransferSafeModal(false);
    setTransferBills({ d100:0, d50:0, d20:0, d10:0, d5:0, d1:0 });
    setTransferCoins({ c25:0, c10:0, c5:0, c1:0 });
  };

  const handleSaveQuote = async () => {
    if (cart.length === 0) return;
    if (isQuoteSubmittingGlobal) return;
    if (quoteValidDays === "" || quoteValidDays <= 0) {
      toast.error("Ingrese una validez en días correcta");
      return;
    }
    if (transportData?.requiresTransport) {
      const err = validateTransport(transportData);
      if (err) {
        toast.error(err);
        return;
      }
    }

    // Bloquear el botón a nivel DOM ANTES de cualquier código asíncrono
    isQuoteSubmittingGlobal = true;
    isSubmittingRef.current = true;
    if (quoteBtnRef.current) {
      quoteBtnRef.current.disabled = true;
    }
    setProcessingOverlay(true);
    setLoading(true);

    try {
      await quotesService.createQuote({
        customerId: selectedCustomer?.id,
        validDays: Number(quoteValidDays),
        items: cart.flatMap((i) =>
          i.selections.map((s) => ({
            productId: i.id,
            quantity: Number(s.quantity),
            unitPrice: Number(s.price),
            unitType: s.unitType,
            unitFactor: Number(s.unitFactor) || 1,
            ...(s.customName ? { customName: s.customName } : {}),
            ...(s.unitCost !== undefined ? { costPrice: Number(s.unitCost) } : {}),
          }))
        ),
        ...(transportData && transportData.requiresTransport ? {
          requiresTransport: true,
          isUrgent: transportData.isUrgent,
          recipientName: transportData.recipientName,
          recipientPhone: transportData.recipientPhone,
          requiresUrbaneo: transportData.requiresUrbaneo,
          urbaneoNotes: transportData.urbaneoNotes,
          vehicleId: transportData.vehicleId,
          driverId: transportData.driverId,
          deliveryAddress: transportData.deliveryAddress,
          deliveryAddressData: transportData.deliveryAddressData,
          scheduledAt: transportData.scheduledDeliveryAt,
        } : {})
      });

      toast.success("Cotización guardada exitosamente");
      setCart([]);
      setSearchTerm("");
      searchProducts("");
      setSelectedCustomer(null);
      setShowQuoteModal(false);
      setTransportData(null);
    } catch (error: any) {
      toast.error(error.message || "Error al guardar la cotización");
      // Si falla, rehabilitar el botón para que el cajero corrija y reintente
      if (quoteBtnRef.current) {
        quoteBtnRef.current.disabled = false;
      }
    } finally {
      // Siempre liberar el lock al terminar
      isQuoteSubmittingGlobal = false;
      isSubmittingRef.current = false;
      setProcessingOverlay(false);
      setLoading(false);
    }
  };

  // Volver a la página 1 cada vez que cambia el término de búsqueda o los filtros de categoría/etiquetas/marcas
  useEffect(() => {
    setPage(1);
  }, [searchTerm, selectedCategoryIds, selectedSubcategoryIds, selectedBrandIds, selectedTagIds]);

  // Debounce product search (también re-busca al cambiar filtros de categoría/subcategoría/marcas/etiquetas/página)
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchTerm.trim().length >= 2) {
        searchProducts(searchTerm);
      } else if (searchTerm.trim().length === 0) {
        searchProducts("");
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchTerm, selectedCategoryIds, selectedSubcategoryIds, selectedBrandIds, selectedTagIds, page]);

  // Debounce customer search
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (customerSearch.trim().length >= 2) {
        searchCustomers(customerSearch);
      } else {
        setCustomerResults([]);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [customerSearch]);

  const searchProducts = async (query: string) => {
    setLoading(true);
    try {
      const isSearch = !!query;
      const params = new URLSearchParams();
      if (isSearch) {
        params.set("q", query);
        params.set("limit", "100");
      } else {
        params.set("isActive", "true");
        params.set("limit", "30");
        params.set("page", String(page));
      }
      if (selectedCategoryIds.length > 0) {
        selectedCategoryIds.forEach(id => params.append("categoryIds", String(id)));
      }
      if (selectedSubcategoryIds.length > 0) {
        selectedSubcategoryIds.forEach(id => params.append("subcategoryIds", String(id)));
      }
      if (selectedBrandIds.length > 0) {
        selectedBrandIds.forEach(id => params.append("brandIds", String(id)));
      }
      if (selectedTagIds.length > 0) {
        selectedTagIds.forEach(id => params.append("tagIds", String(id)));
      }

      const endpoint = isSearch
        ? `/catalog/products/search?${params.toString()}`
        : `/catalog/products?${params.toString()}`;

      const response = await apiRequest<any>(endpoint);

      // The list endpoint returns { data: [...], totalPages }, while search returns [...] (sin paginar)
      const items = isSearch
        ? Array.isArray(response)
          ? response
          : []
        : response.data || [];

      setTotalPages(isSearch ? 1 : response.totalPages || 1);

      const visibleItems = items.filter((p: any) => {
        if (p.isCombo && p.combo) {
          if (p.combo.validityStatus && p.combo.validityStatus !== "VIGENTE") {
            return false;
          }
          // Ocultar oferta individual 1×1 porque ya aparece integrada en la tarjeta del producto original
          if (
            p.combo.offerType === "OFERTA" &&
            Array.isArray(p.combo.items) &&
            p.combo.items.length === 1 &&
            Number(p.combo.items[0].quantity) === 1 &&
            Number(p.combo.items[0].unitFactor || 1) === 1
          ) {
            return false;
          }
        }
        return true;
      });

      const mapped = visibleItems.map((p: any) => {
        // Handle inventory differences: findAll flattens it, search keeps it as array
        const inv = Array.isArray(p.inventory) ? p.inventory[0] : p.inventory;
        // sellableStock excluye lotes ya vencidos (lo que realmente se puede vender por POS)
        const stockValue = p.sellableStock ?? inv?.quantity ?? p.stock ?? 0;

        const resolveByType = (priceType: string) => {
          let val = p.prices?.find(
            (pr: any) => pr.priceType === priceType && pr.branchId === Number(user?.branchId)
          )?.price;
          if (val === undefined || val === null) {
            val = p.prices?.find(
              (pr: any) => pr.priceType === priceType && !pr.branchId
            )?.price;
          }
          return val === undefined || val === null ? null : Number(val);
        };

        let publicPrice = resolveByType("PUBLICO");
        if (publicPrice === null) {
          publicPrice = Number(p.prices?.[0]?.price || p.price || 0);
        }
        const mayoreoPrice = resolveByType("MAYOREO");
        const especialPrice = resolveByType("ESPECIAL");

        const activeOffer = !p.isCombo && p.activeOffer ? p.activeOffer : null;
        const effectivePrice = activeOffer ? Number(activeOffer.promoPrice) : Number(publicPrice);

        const priceOptions: PriceOption[] = [
          ...(activeOffer ? [{ type: "OFERTA", label: "Oferta", price: Number(activeOffer.promoPrice) }] : []),
          { type: "PUBLICO", label: PRICE_TYPE_LABELS.PUBLICO, price: publicPrice },
          ...(mayoreoPrice !== null ? [{ type: "MAYOREO", label: PRICE_TYPE_LABELS.MAYOREO, price: mayoreoPrice }] : []),
          ...(especialPrice !== null ? [{ type: "ESPECIAL", label: PRICE_TYPE_LABELS.ESPECIAL, price: especialPrice }] : []),
        ];

        return {
          id: p.id,
          internalCode: p.internalCode || p.barcode || "S/C",
          name: p.name,
          description: p.description || null,
          price: effectivePrice,
          priceOptions,
          stock: Number(stockValue),
          category: p.category || { name: "General" },
          subcategory: p.subcategory || null,
          brand: p.brand || null,
          brandId: p.brandId || null,
          tags: p.tags || [],
          expirationDate: p.nearestExpirationDate || null,
          imageUrl: p.imageUrl || null,
          unit: p.unit,
          units: Array.isArray(p.units) ? p.units.map((u: any) => ({ ...u, factor: Number(u.factor) || 1, priceDetalle: u.priceDetalle != null ? Number(u.priceDetalle) : undefined, priceMayorista: u.priceMayorista != null ? Number(u.priceMayorista) : undefined })) : [],
          classification: p.classification || null,
          chemicalFamily: p.chemicalFamily || null,
          agrochemicalType: p.agrochemicalType || null,
          formulation: p.formulation || null,
          dosage: p.dosage || null,
          veterinaryType: p.veterinaryType || null,
          targetSpecies: p.targetSpecies || null,
          activeIngredients: p.activeIngredients || null,
          technicalNotes: p.technicalNotes || null,
          technicalData: p.technicalData || null,
          isCombo: Boolean(p.isCombo),
          combo: p.combo || null,
          activeOffer,
        };
      });
      setProducts(mapped);
    } catch (error) {
      toast.error("Error al obtener productos");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCostSummary = async (productId: number) => {
    if (costSummaryByProduct[productId]) return; // ya cacheado, no repetir la llamada
    setLoadingCostSummaryId(productId);
    try {
      const data = await getLotCostSummary(productId);
      setCostSummaryByProduct((prev) => ({ ...prev, [productId]: data }));
    } catch (error) {
      toast.error("Error al cargar el desglose de costos del producto");
    } finally {
      setLoadingCostSummaryId(null);
    }
  };

  const searchCustomers = async (query: string) => {
    setSearchingCustomer(true);
    try {
      // Usamos el endpoint específico de búsqueda rápida para POS
      // apiRequest ya desempaqueta el { success: true, data: [...] }
      const data = await apiRequest<Customer[]>(
        `/customers/search?q=${encodeURIComponent(query)}`,
      );
      setCustomerResults(data || []);
    } catch (error) {
      // Silencioso para no molestar mientras escribe
    } finally {
      setSearchingCustomer(false);
    }
  };

  const addToCart = (
    product: Product,
    unitType?: string,
    unitFactor?: number,
    unitPrice?: number,
    forceAllowZeroStock: boolean = false
  ) => {
    const isService = isServiceProduct(product);
    const resolvedUnit = unitType || product.unit;
    const resolvedFactor = unitFactor || 1;
    const baseCashPrice = unitPrice || product.price;
    const defaultPriceType = product.activeOffer && resolvedFactor === 1 ? "OFERTA" : "PUBLICO";
    const { activePrice } = resolveItemPriceByPayment(baseCashPrice, selectedPayment, isService);

    const existingCartItem = cart.find((i) => i.id === product.id);
    const currentlyUsedStock = existingCartItem
      ? existingCartItem.selections.reduce((sum, s) => sum + s.quantity * s.unitFactor, 0)
      : 0;

    const isOutOfStock = !isService && (product.stock <= 0 || currentlyUsedStock + resolvedFactor > product.stock);

    if (isOutOfStock && !forceAllowZeroStock) {
      setZeroStockWarning({
        product,
        unitType: resolvedUnit,
        unitFactor: resolvedFactor,
        unitPrice: baseCashPrice,
      });
      return;
    }

    if (existingCartItem) {
      const existingSel = existingCartItem.selections.find((s) => s.unitType === resolvedUnit);
      if (existingSel) {
        setCart(cart.map((item) => {
          if (item.id === product.id) {
            return {
              ...item,
              selections: item.selections.map((s) =>
                s.unitType === resolvedUnit
                  ? { ...s, quantity: s.quantity + 1 }
                  : s
              )
            };
          }
          return item;
        }));
      } else {
        setCart(cart.map((item) => {
          if (item.id === product.id) {
            return {
              ...item,
              selections: [
                ...item.selections,
                {
                  id: Math.random().toString(36).substring(2, 9),
                  unitType: resolvedUnit,
                  unitFactor: resolvedFactor,
                  quantity: 1,
                  price: activePrice,
                  originalPrice: baseCashPrice,
                  cashPrice: baseCashPrice,
                  priceType: defaultPriceType,
                }
              ]
            };
          }
          return item;
        }));
      }
    } else {
      setCart([...cart, {
        ...product,
        selections: [
          {
            id: Math.random().toString(36).substring(2, 9),
            unitType: resolvedUnit,
            unitFactor: resolvedFactor,
            quantity: 1,
            price: activePrice,
            originalPrice: baseCashPrice,
            cashPrice: baseCashPrice,
            priceType: defaultPriceType,
          }
        ]
      }]);
    }
  };

  /**
   * Agrega una línea configurada a mano del producto universal. A diferencia de addToCart,
   * nunca fusiona con una selección existente — cada clic es una línea nueva e independiente
   * (mismo producto, distinto nombre/medida/precio), reusando updateQuantity/updatePrice/
   * removeSelection tal cual porque ya operan por selection.id, no por producto.
   */
  const addUniversalToCart = (nombre: string, medida: string, cantidad: number, precio: number, costo: number) => {
    if (!universalProduct) return;

    const baseCashPrice = precio;
    const { activePrice } = resolveItemPriceByPayment(baseCashPrice, selectedPayment, false);

    const newSelection: CartUnitSelection = {
      id: Math.random().toString(36).substring(2, 9),
      unitType: medida,
      unitFactor: 1,
      quantity: cantidad,
      price: activePrice,
      originalPrice: baseCashPrice,
      cashPrice: baseCashPrice,
      priceType: "PUBLICO",
      customName: nombre,
      unitCost: costo,
    };

    setCart((prev) => {
      const existing = prev.find((i) => i.id === universalProduct.id);
      if (existing) {
        return prev.map((i) =>
          i.id === universalProduct.id ? { ...i, selections: [...i.selections, newSelection] } : i
        );
      }
      return [...prev, { ...universalProduct, selections: [newSelection] }];
    });
  };

  const updateQuantity = (productId: number, selectionId: string, newQty: number) => {
    const item = cart.find((i) => i.id === productId);
    if (!item) return;
    if (newQty <= 0) {
      removeSelection(productId, selectionId);
      return;
    }

    const targetSel = item.selections.find((s) => s.id === selectionId);
    if (!targetSel) return;

    const otherUsedStock = item.selections
      .filter((s) => s.id !== selectionId)
      .reduce((sum, s) => sum + s.quantity * s.unitFactor, 0);

    if (!isServiceProduct(item) && item.stock > 0 && otherUsedStock + newQty * targetSel.unitFactor > item.stock) {
      toast.warning("Vendiendo unidades por encima de la existencia disponible", { id: `stock-warn-${productId}` });
    }

    setCart(cart.map((i) => {
      if (i.id === productId) {
        return {
          ...i,
          selections: i.selections.map((s) =>
            s.id === selectionId ? { ...s, quantity: newQty } : s
          )
        };
      }
      return i;
    }));
  };

  const updatePrice = (productId: number, selectionId: string, newPrice: number | undefined) => {
    setCart(cart.map((item) => {
      if (item.id === productId) {
        return {
          ...item,
          selections: item.selections.map((s) => {
            if (s.id === selectionId) {
              const val = newPrice === undefined || isNaN(newPrice) ? 0 : newPrice;
              const isCard = selectedPayment === "TARJETA";
              return {
                ...s,
                price: val,
                cashPrice: (!isCard || !isCardFeeActive) ? val : (s.cashPrice !== undefined ? Number(s.cashPrice) : val),
              };
            }
            return s;
          })
        };
      }
      return item;
    }));
  };

  const removeSelection = (productId: number, selectionId: string) => {
    setCart(cart.map((item) => {
      if (item.id === productId) {
        return {
          ...item,
          selections: item.selections.filter((s) => s.id !== selectionId)
        };
      }
      return item;
    }).filter((item) => item.selections.length > 0));
  };

  const updateSelectionUnit = (productId: number, selectionId: string, newUnitType: string) => {
    const item = cart.find((i) => i.id === productId);
    if (!item) return;

    let newFactor = 1;
    let baseCashPrice = item.price; // product base price

    if (newUnitType !== item.unit) {
      const u = item.units?.find((x) => x.unit === newUnitType);
      if (!u) return;
      newFactor = Number(u.factor) || 1;
      baseCashPrice = Number(u.priceDetalle) || (Number(item.price) * newFactor);
    }

    const isService = isServiceProduct(item);
    const { activePrice } = resolveItemPriceByPayment(baseCashPrice, selectedPayment, isService);

    const existingSel = item.selections.find((s) => s.unitType === newUnitType && s.id !== selectionId);
    const targetSel = item.selections.find((s) => s.id === selectionId);
    if (!targetSel) return;

    const otherUsedStock = item.selections
      .filter((s) => s.id !== selectionId && s.id !== existingSel?.id)
      .reduce((sum, s) => sum + s.quantity * s.unitFactor, 0);

    const combinedQty = existingSel ? existingSel.quantity + targetSel.quantity : targetSel.quantity;

    if (!isServiceProduct(item) && item.stock > 0 && otherUsedStock + combinedQty * newFactor > item.stock) {
      toast.warning("La unidad seleccionada supera la existencia disponible", { id: `unit-stock-warn-${productId}` });
    }

    if (existingSel) {
      setCart(cart.map((i) => {
        if (i.id === productId) {
          return {
            ...i,
            selections: i.selections
              .map((s) => {
                if (s.id === existingSel.id) {
                  return {
                    ...s,
                    quantity: combinedQty,
                    price: activePrice,
                    originalPrice: baseCashPrice,
                    cashPrice: baseCashPrice,
                  };
                }
                return s;
              })
              .filter((s) => s.id !== selectionId)
          };
        }
        return i;
      }).filter((i) => i.selections.length > 0));
    } else {
      setCart(cart.map((i) => {
        if (i.id === productId) {
          return {
            ...i,
            selections: i.selections.map((s) =>
              s.id === selectionId
                ? {
                    ...s,
                    unitType: newUnitType,
                    unitFactor: newFactor,
                    price: activePrice,
                    originalPrice: baseCashPrice,
                    cashPrice: baseCashPrice,
                  }
                : s
            )
          };
        }
        return i;
      }));
    }
  };

  const addSelectionRow = (productId: number) => {
    const item = cart.find((i) => i.id === productId);
    if (!item) return;

    const usedStock = item.selections.reduce((sum, s) => sum + s.quantity * s.unitFactor, 0);
    if (!isServiceProduct(item) && item.stock > 0 && usedStock + 1 > item.stock) {
      toast.warning("Unidades adicionales superan la existencia disponible", { id: `row-stock-warn-${productId}` });
    }

    const isService = isServiceProduct(item);
    const baseCashPrice = item.price;
    const { activePrice } = resolveItemPriceByPayment(baseCashPrice, selectedPayment, isService);

    setCart(cart.map((i) => {
      if (i.id === productId) {
        return {
          ...i,
          selections: [
            ...i.selections,
            {
              id: Math.random().toString(36).substring(2, 9),
              unitType: i.unit,
              unitFactor: 1,
              quantity: 1,
              price: activePrice,
              originalPrice: baseCashPrice,
              cashPrice: baseCashPrice,
              priceType: "PUBLICO",
            }
          ]
        };
      }
      return i;
    }));
  };

  const updateSelectionPriceType = (productId: number, selectionId: string, newPriceType: string) => {
    const item = cart.find((i) => i.id === productId);
    if (!item) return;

    const option = item.priceOptions?.find((o) => o.type === newPriceType);
    if (!option) return;

    const targetSel = item.selections.find((s) => s.id === selectionId);
    if (!targetSel) return;

    let baseCashPrice = option.price;
    if (targetSel.unitType !== item.unit) {
      const u = item.units?.find((x) => x.unit === targetSel.unitType);
      if (u) {
        baseCashPrice = newPriceType === "PUBLICO" && Number(u.priceDetalle) ? Number(u.priceDetalle) : newPriceType === "MAYOREO" && Number(u.priceMayorista) ? Number(u.priceMayorista) : Number(option.price) * (Number(u.factor) || 1);
      }
    }

    const isService = isServiceProduct(item);
    const { activePrice } = resolveItemPriceByPayment(baseCashPrice, selectedPayment, isService);

    setCart(cart.map((i) => {
      if (i.id === productId) {
        return {
          ...i,
          selections: i.selections.map((s) =>
            s.id === selectionId
              ? {
                  ...s,
                  priceType: newPriceType,
                  price: activePrice,
                  originalPrice: baseCashPrice,
                  cashPrice: baseCashPrice,
                }
              : s
          )
        };
      }
      return i;
    }));
  };

  const total = cart.reduce(
    (sum, item) => sum + item.selections.reduce((sub, s) => sub + s.quantity * s.price, 0),
    0
  );
  const vatRate = parseFloat(String(sysConfig?.vatRate ?? 0.13));
  const isVatIncluded = sysConfig?.vatIncluded !== false; // Default to true if not set
  
  let subtotal = 0;
  let iva = 0;

  if (isVatIncluded) {
    subtotal = isNaN(total) ? 0 : total / (1 + vatRate);
    iva = isNaN(total) ? 0 : total - subtotal;
  } else {
    subtotal = isNaN(total) ? 0 : total;
    iva = subtotal * vatRate;
  }

  const zeroStockItems = cart.filter(
    (item) => !isServiceProduct(item) && (
      item.stock <= 0 ||
      item.selections.reduce((sum, s) => sum + s.quantity * s.unitFactor, 0) > item.stock
    )
  );
  const hasZeroStockItems = zeroStockItems.length > 0;

  const handleCheckoutClick = () => {
    if (cart.length === 0) return;

    if (transportData?.requiresTransport) {
      const err = validateTransport(transportData);
      if (err) {
        toast.error(err);
        return;
      }
    }

    if (selectedPayment === "CREDITO") {
      if (!selectedCustomer) {
        toast.error("Debe seleccionar un cliente para ventas al crédito.");
        return;
      }
      const limit = Number(selectedCustomer.creditLimit) || 0;
      const balance = Number(selectedCustomer.creditBalance) || 0;

      if (limit === 0) {
        setCheckoutErrorAlert("El cliente no tiene crédito autorizado ($0.00).");
        return;
      }

      if (sysConfig?.blockOnOverLimit && (balance + total) > limit) {
        setCheckoutErrorAlert(`CRÉDITO INSUFICIENTE. El cliente superaría su límite de crédito (Límite: $${limit.toFixed(4)}, Saldo: $${balance.toFixed(4)}, Venta: $${total.toFixed(4)})`);
        return;
      }
    }

    setPayments([{ paymentMethod: selectedPayment, amount: total }]);
    setShowMixedPaymentModal(true);
  };

  // #34 — Cálculo de efectivo recibido, vuelto y validación de cobro (solo efectivo permite vuelto)
  const checkoutPaymentSummary = useMemo(() => {
    const totalEntered = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const cashEntered = payments
      .filter((p) => p.paymentMethod === "EFECTIVO")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const nonCashEntered = totalEntered - cashEntered;
    const hasCash = payments.some((p) => p.paymentMethod === "EFECTIVO");
    const shortfall = Math.max(0, Number((total - totalEntered).toFixed(4)));
    const excessNonCash = !hasCash
      ? Math.max(0, Number((totalEntered - total).toFixed(4)))
      : Math.max(0, Number((nonCashEntered - total).toFixed(4)));
    const changeDue =
      hasCash && excessNonCash <= 0.01 && totalEntered > total + 0.001
        ? Number((totalEntered - total).toFixed(2))
        : 0;
    const canConfirm =
      totalEntered >= total - 0.01 &&
      excessNonCash <= 0.01 &&
      (hasCash || Math.abs(totalEntered - total) <= 0.01);

    return {
      totalEntered,
      cashEntered,
      nonCashEntered,
      hasCash,
      shortfall,
      excessNonCash,
      changeDue,
      canConfirm,
    };
  }, [payments, total]);

  const buildNormalizedPaymentsForSale = () => {
    const { changeDue } = checkoutPaymentSummary;
    if (changeDue <= 0) {
      return payments.map((p) => ({ ...p, amount: Number(p.amount || 0) }));
    }
    // Restar el vuelto únicamente del(los) pago(s) en EFECTIVO para registrar como ingreso solo el total de la venta
    let remainingChange = changeDue;
    return payments.map((p) => {
      const amt = Number(p.amount || 0);
      if (p.paymentMethod === "EFECTIVO" && remainingChange > 0) {
        const deduct = Math.min(amt, remainingChange);
        remainingChange = Number((remainingChange - deduct).toFixed(2));
        return { ...p, amount: Number((amt - deduct).toFixed(2)) };
      }
      return { ...p, amount: amt };
    }).filter((p) => p.amount > 0 || payments.length === 1);
  };

  const executeProcessSale = async () => {
    if (cart.length === 0) return;
    if (!checkoutPaymentSummary.canConfirm) {
      if (checkoutPaymentSummary.shortfall > 0.01) {
        toast.error(`El monto recibido es menor al total. Faltan $${checkoutPaymentSummary.shortfall.toFixed(2)}.`);
      } else {
        toast.error(`Solo los pagos en efectivo permiten recibir un monto mayor al total y dar vuelto.`);
      }
      return;
    }

    // Bloquear el botón a nivel DOM ANTES de cualquier código asíncrono
    isCheckoutSubmittingGlobal = true;
    isSubmittingRef.current = true;
    if (checkoutBtnRef.current) {
      checkoutBtnRef.current.disabled = true;
    }
    setProcessingOverlay(true);
    setLoading(true);

    // Registrar en backend y caja únicamente el total real de la venta (el vuelto no entra ni es gasto)
    const normalizedPayments = buildNormalizedPaymentsForSale();
    const cashReceiptMeta =
      checkoutPaymentSummary.hasCash && checkoutPaymentSummary.changeDue > 0
        ? {
            cashReceived: checkoutPaymentSummary.cashEntered,
            changeDue: checkoutPaymentSummary.changeDue,
          }
        : undefined;

    const hasBackorderItem = cart.some(
      (i) => !isServiceProduct(i) && (
        i.stock <= 0 ||
        i.selections.reduce((sum, s) => sum + s.quantity * s.unitFactor, 0) > i.stock
      )
    );

    try {
      const sale = await createSale({
        customerId: selectedCustomer?.id,
        cashRegisterId: activeShift?.cashRegisterId ? Number(activeShift.cashRegisterId) : undefined,
        paymentMethod: normalizedPayments[0]?.paymentMethod || 'EFECTIVO',
        payments: normalizedPayments,
        totalAmount: total,
        taxAmount: iva,
        allowBackorder: hasBackorderItem,
        allowNegativeStock: saleAllowNegativeStock !== null ? saleAllowNegativeStock : sysConfig?.allowNegativeStock,
        dueDate: normalizedPayments.some(p => p.paymentMethod === "CREDITO") && checkoutDueDate ? checkoutDueDate : undefined,
        items: cart.flatMap((i) =>
          i.selections.map((s) => ({
            productId: s.priceType === "OFERTA" && i.activeOffer ? i.activeOffer.comboProductId : i.id,
            quantity: Number(s.quantity),
            unitPrice: Number(s.price),
            unitType: s.unitType,
            unitFactor: Number(s.unitFactor),
              ...(s.customName ? { customName: s.customName } : {}),
              ...(s.unitCost !== undefined ? { unitCost: Number(s.unitCost) } : {}),
          }))
        ),
        ...(transportData && transportData.requiresTransport ? {
          requiresTransport: true,
          isUrgent: transportData.isUrgent,
          recipientName: transportData.recipientName,
          recipientPhone: transportData.recipientPhone,
          requiresUrbaneo: transportData.requiresUrbaneo,
          urbaneoNotes: transportData.urbaneoNotes,
          vehicleId: transportData.vehicleId,
          driverId: transportData.driverId,
          deliveryAddress: transportData.deliveryAddress,
          deliveryAddressData: transportData.deliveryAddressData,
          scheduledDeliveryAt: transportData.scheduledDeliveryAt,
        } : {})
      });

      toast.success(
        cashReceiptMeta
          ? `Venta registrada — Vuelto: $${cashReceiptMeta.changeDue.toFixed(2)}`
          : "Venta registrada exitosamente",
      );
      printSaleReceipt(sale, normalizedPayments, cashReceiptMeta);
      setRecentCompletedSale(sale);
      if (transportData?.requiresTransport) {
        toast.success('Albarán de entrega generado automáticamente', {
          description: transportData.deliveryAddress 
            ? `Entrega en: ${transportData.deliveryAddress}` 
            : 'Revisa la página de Albaranes para gestionar el despacho',
          duration: 5000,
        });
      }
      setCart([]);
      setSearchTerm("");
      searchProducts("");
      setSelectedCustomer(null);
      setCheckoutDueDate("");
      setTransportData(null);
      setShowMixedPaymentModal(false);
      setUploadingReceipt({});

    } catch (error: any) {
      const msg = error.message || "Error al procesar la venta. Verifique el stock.";
      
      // Si el error parece ser una restricción de crédito / método inactivo (400 Bad Request)
      if (msg.toLowerCase().includes("crédito") || msg.toLowerCase().includes("tarjeta") || msg.toLowerCase().includes("límite") || msg.toLowerCase().includes("mora") || msg.toLowerCase().includes("sucursal no acepta")) {
        setCheckoutErrorAlert(msg);
      } else {
        toast.error(msg);
      }

      // Si falla, rehabilitar el botón para que el cajero corrija y reintente
      if (checkoutBtnRef.current) {
        checkoutBtnRef.current.disabled = false;
      }
    } finally {
      // Siempre liberar el lock al terminar
      isCheckoutSubmittingGlobal = false;
      isSubmittingRef.current = false;
      setProcessingOverlay(false);
      setLoading(false);
    }
  };

  // #33 — Cobro directo al presionar "Confirmar Venta" (sin ventana adicional "Confirmación Requerida")
  const processSale = async () => {
    await executeProcessSale();
  };

  const handlePreSale = async () => {
    if (cart.length === 0) return;
    setPreSaleLoading(true);
    try {
      const stockTag = hasZeroStockItems
        ? ((saleAllowNegativeStock !== null ? saleAllowNegativeStock : sysConfig?.allowNegativeStock)
            ? '[STOCK_MODE:NEGATIVE]'
            : '[STOCK_MODE:ZERO]')
        : '';
      const finalDescription = [preSaleDescription.trim(), stockTag].filter(Boolean).join(' ') || undefined;

      const ticket = await createPreSale({
        customerId: selectedCustomer?.id,
        totalAmount: total,
        taxAmount: iva,
        description: finalDescription,
        paymentMethod: selectedPayment === "MIXTO" ? undefined : (selectedPayment as any),
        items: cart.flatMap((i) =>
          i.selections.map((s) => ({
            productId: i.id,
            quantity: Number(s.quantity),
            unitPrice: Number(s.price),
            unitType: s.unitType,
            unitFactor: Number(s.unitFactor),
            ...(s.customName ? { customName: s.customName } : {}),
          }))
        ),
      });
      setCreatedTicket(ticket);
      setCart([]);
      setSearchTerm("");
      setSelectedCustomer(null);
      setPreSaleDescription("");
      setShowPreSaleModal(false);
      toast.success(`Ticket ${ticket.ticketNumber} creado — entrégalo en caja`);
    } catch (error: any) {
      toast.error(error.message || "Error al crear el ticket");
    } finally {
      setPreSaleLoading(false);
    }
  };

  const printTicket = (ticket: PreSaleTicket) => {
    const fmt = (n: number) => `$${n.toFixed(2)}`;
    const vatRate  = parseFloat(String(sysConfig?.vatRate ?? 0.13));
    const totalNum = Number(ticket.totalAmount);
    const taxNum   = Number(ticket.taxAmount);
    const subtotal = totalNum - taxNum;
    const createdAt = new Date(ticket.createdAt);

    const companyName     = sysConfig?.companyName     || "AGROFERRETERÍA D'CAMPO";
    const companyAddress  = sysConfig?.companyAddress  || "";
    const companyNit      = sysConfig?.companyNit      || "";
    const companyNrc      = sysConfig?.companyNrc      || "";
    const companyPhone    = sysConfig?.companyPhone || "";
    const companyActivity = sysConfig?.companyActivity || "";

    const customerName     = ticket.customer?.name || "CONSUMIDOR FINAL";
    const customerAddress  = (ticket.customer as any)?.address  || "Ciudad";
    const customerPhone    = (ticket.customer as any)?.phone    || "";
    const customerEmail    = (ticket.customer as any)?.email    || "";
    const customerActivity = (ticket.customer as any)?.activityDescription || "";

    const totalInWords = numerosALetras(totalNum);
    const dateStr = createdAt.toLocaleDateString("es-SV");
    const timeStr = createdAt.toLocaleTimeString("es-SV", { hour: "2-digit", minute: "2-digit" });

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Ticket ${ticket.ticketNumber}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Courier New',monospace;font-size:12px;font-weight:bold;width:80mm;padding:8px;color:#000}
  h1{font-size:15px;text-align:center;font-weight:bold;margin-bottom:2px}
  .center{text-align:center} .bold{font-weight:bold}
  hr{border:none;border-top:1px solid #000;margin:5px 0}
  hr.d{border-top:1px dashed #000}
  table{width:100%;border-collapse:collapse;font-size:11px}
  th{font-weight:bold;text-align:left;padding:1px 2px}
  td{padding:1px 2px;vertical-align:top}
  .tr{text-align:right}
  .row{display:flex;justify-content:space-between;gap:4px;margin:1px 0;font-size:11.5px}
  .stitle{font-weight:bold;margin:3px 0 1px}
  .badge{text-align:center;border:2px solid #000;padding:3px 8px;font-weight:bold;font-size:13px;margin:4px 0}
  @media print{@page{margin:0;size:80mm auto}body{margin:0;padding:4px}}
</style></head><body>

<div class="center"><img src="${window.location.origin}${logo}" style="width:72px;height:auto;margin-bottom:4px" alt="logo"></div>
<h1>${companyName}</h1>
<div class="center" style="font-size:9.5px">${companyAddress}</div>
<div class="center">NIT: ${companyNit}</div>
<div class="center">NRC: ${companyNrc}</div>
<div class="center" style="font-size:10px">Actividad económica: ${companyActivity}</div>
<div class="center" style="font-size:10px">Tipo de establecimiento: Casa matriz</div>
${companyPhone ? `<div class="center">Tel: ${companyPhone}</div>` : ""}

<hr>

<div class="badge">PRE-VENTA — PENDIENTE DE COBRO</div>
<div class="center bold" style="font-size:13px">${ticket.ticketNumber}</div>

<hr>

<div class="stitle">Información</div>
<div class="row"><span>Fecha y hora:</span><span>${dateStr} ${timeStr}</span></div>
<div class="row"><span>Atendido por:</span><span>${ticket.user?.fullName || "-"}</span></div>

<hr>

<div class="stitle">Datos del receptor</div>
<div class="row"><span>Nombre:</span><span>${customerName}</span></div>
<div class="row"><span>Dirección:</span><span>${customerAddress}</span></div>
<div class="row"><span>Correo:</span><span>${customerEmail}</span></div>
<div class="row"><span>Teléfono:</span><span>${customerPhone}</span></div>
<div class="row"><span>Actividad económica:</span><span>${customerActivity}</span></div>
<div class="row"><span>Descripción:</span><span>${cleanTicketNote(ticket.description)}</span></div>

<hr>

<table>
  <thead><tr>
    <th style="width:14px"></th><th>Cant</th><th>Descripción</th><th class="tr">Precio</th><th class="tr">Monto</th>
  </tr></thead>
  <tbody>
    ${ticket.items.map(i => `<tr>
      <td><span style="display:inline-block;width:11px;height:11px;border:1.5px solid #000;vertical-align:middle"></span></td>
      <td>${Number(i.quantity)}</td>
      <td>${formatSaleItemName(i as any)}</td>
      <td class="tr">${fmt(Number(i.unitPrice))}</td>
      <td class="tr">${fmt(Number(i.totalPrice))}</td>
    </tr>`).join("")}
    <tr style="border-top:1px solid #000">
      <td colspan="5" style="padding-top:4px">
        <span style="display:inline-block;width:13px;height:13px;border:2px solid #000;vertical-align:middle;margin-right:5px"></span>
        <span style="font-weight:bold;font-size:10px">Todos los productos fueron entregados en su totalidad</span>
      </td>
    </tr>
  </tbody>
</table>

<hr>

<div class="row"><span>Subtotal:</span><span>${fmt(subtotal)}</span></div>
<div class="row"><span>IVA (${(vatRate * 100).toFixed(0)}%):</span><span>${fmt(taxNum)}</span></div>
<div class="row bold" style="font-size:13px"><span>Total a pagar:</span><span>${fmt(totalNum)}</span></div>
<div class="row"><span class="bold">Total en letras:</span><span>${totalInWords}</span></div>

<hr class="d">
<div class="center bold" style="margin-top:6px;font-size:12px">PRESENTE ESTE TICKET EN CAJA</div>
<script>window.onload=function(){window.print();setTimeout(function(){window.close()},1500)}</script>
</body></html>`;

    const win = window.open("", "_blank", "width=520,height=820");
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const printSaleReceipt = (
    sale: any,
    paymentsUsed: { paymentMethod: string; amount: number }[],
    cashMeta?: { cashReceived: number; changeDue: number },
  ) => {
    const fmt = (n: number) => `$${n.toFixed(2)}`;
    const totalNum = Number(sale.totalAmount);
    // El ticket impreso muestra el precio del producto tal cual, sin descomponer el IVA
    // (el cálculo fiscal real para el DTE sigue intacto en el backend, esto es solo visual).
    const subtotal = totalNum;
    const createdAt = sale.createdAt ? new Date(sale.createdAt) : new Date();

    const companyName     = sysConfig?.companyName     || "AGROFERRETERÍA D'CAMPO";
    const companyAddress  = sysConfig?.companyAddress  || "";
    const companyNit      = sysConfig?.companyNit      || "";
    const companyNrc      = sysConfig?.companyNrc      || "";
    const companyPhone    = sysConfig?.companyPhone    || branchPaymentConfig?.phone || "";
    const companyActivity = sysConfig?.companyActivity || "";

    const customerName     = sale.customer?.name || "CONSUMIDOR FINAL";
    const customerAddress  = (sale.customer as any)?.address  || "Ciudad";
    const customerPhone    = (sale.customer as any)?.phone    || "";
    const customerEmail    = (sale.customer as any)?.email    || "";
    const customerActivity = (sale.customer as any)?.activityDescription || "";

    const saleNumber = String(sale?.id || "").padStart(6, "0");
    const totalInWords = numerosALetras(totalNum);
    const dateStr = createdAt.toLocaleDateString("es-SV");
    const timeStr = createdAt.toLocaleTimeString("es-SV", { hour: "2-digit", minute: "2-digit" });

    const isMixed = paymentsUsed.length > 1;
    const paymentConditionHtml = isMixed
      ? `<div class="row"><span class="bold">Condición de la operación:</span><span>Mixto</span></div>
         ${paymentsUsed.map((p) => `<div class="row sm"><span>${PAYMENT_METHOD_LABEL[p.paymentMethod] || p.paymentMethod}:</span><span>${fmt(p.amount)}</span></div>`).join("")}`
      : `<div class="row"><span class="bold">Condición de la operación:</span><span>${PAYMENT_METHOD_LABEL[paymentsUsed[0]?.paymentMethod] || paymentsUsed[0]?.paymentMethod || "Efectivo"}</span></div>`;

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Venta ${saleNumber}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Courier New',monospace;font-size:12px;font-weight:bold;width:80mm;padding:8px;color:#000}
  h1{font-size:15px;text-align:center;font-weight:bold;margin-bottom:2px}
  .center{text-align:center} .bold{font-weight:bold} .right{text-align:right}
  hr{border:none;border-top:1px solid #000;margin:5px 0}
  hr.d{border-top:1px dashed #000}
  table{width:100%;border-collapse:collapse;font-size:11px}
  th{font-weight:bold;text-align:left;padding:1px 2px}
  td{padding:1px 2px;vertical-align:top}
  .tr{text-align:right}
  .row{display:flex;justify-content:space-between;gap:4px;margin:1px 0;font-size:11.5px}
  .row.sm{font-size:10.5px}
  .stitle{font-weight:bold;margin:3px 0 1px}
  @media print{@page{margin:0;size:80mm auto}body{margin:0;padding:4px}}
</style></head><body>

<div class="center"><img src="${window.location.origin}${logo}" style="width:72px;height:auto;margin-bottom:4px" alt="logo"></div>
<h1>${companyName}</h1>
<div class="center" style="font-size:9.5px">${companyAddress}</div>
<div class="center">NIT: ${companyNit}</div>
<div class="center">NRC: ${companyNrc}</div>
<div class="center" style="font-size:10px">Actividad económica: ${companyActivity}</div>
<div class="center" style="font-size:10px">Tipo de establecimiento: Casa matriz</div>
${companyPhone ? `<div class="center">Tel: ${companyPhone}</div>` : ""}

<hr>

<div class="stitle">Envío</div>
<div class="row"><span>Fecha y hora de generación:</span><span>${dateStr} ${timeStr}</span></div>
<div class="row"><span>Emisor:</span><span>${sale.user?.fullName || "-"}</span></div>
<div class="row"><span>Cajero/a:</span><span>${user?.name || "-"}</span></div>

<hr>

<div class="stitle">Datos del receptor</div>
<div class="row"><span>Nombre:</span><span>${customerName}</span></div>
<div class="row"><span>Dirección:</span><span>${customerAddress}</span></div>
<div class="row"><span>Correo:</span><span>${customerEmail}</span></div>
<div class="row"><span>Teléfono:</span><span>${customerPhone}</span></div>
<div class="row"><span>Actividad económica:</span><span>${customerActivity}</span></div>
<div class="row"><span>No. de Venta:</span><span>${saleNumber}</span></div>

<hr>

<table>
  <thead><tr>
    <th style="width:14px"></th><th>Cant</th><th>Descripción</th><th class="tr">Precio</th><th class="tr">Monto</th>
  </tr></thead>
  <tbody>
    ${(sale.items || []).map((i: any) => `<tr>
      <td><span style="display:inline-block;width:11px;height:11px;border:1.5px solid #000;vertical-align:middle"></span></td>
      <td>${Number(i.quantity)}</td>
      <td>${formatSaleItemName(i)}${formatComboBonusLinesHtml(i)}</td>
      <td class="tr">${fmt(Number(i.unitPrice))}</td>
      <td class="tr">${fmt(Number(i.totalPrice))}</td>
    </tr>`).join("")}
    <tr style="border-top:1px solid #000">
      <td colspan="5" style="padding-top:4px">
        <span style="display:inline-block;width:13px;height:13px;border:2px solid #000;vertical-align:middle;margin-right:5px"></span>
        <span style="font-weight:bold;font-size:10px">Todos los productos fueron entregados en su totalidad</span>
      </td>
    </tr>
  </tbody>
</table>

<hr>

<div class="row"><span>Subtotal:</span><span>${fmt(subtotal)}</span></div>
<div class="row"><span>Descuentos:</span><span>${fmt(0)}</span></div>
<div class="row"><span>Subtotal:</span><span>${fmt(subtotal)}</span></div>
<div class="row sm"><span>Monto global Desc., Rebajas y otros a ventas no sujetas:</span><span>${fmt(0)}</span></div>
<div class="row sm"><span>Monto global Desc., Rebajas y otros a ventas exentas:</span><span>${fmt(0)}</span></div>
<div class="row sm"><span>Monto global Desc., Rebajas y otros a ventas gravadas:</span><span>${fmt(0)}</span></div>
<div class="row"><span>Sub-Total:</span><span>${fmt(subtotal)}</span></div>
<div class="row"><span>IVA retenido:</span><span>${fmt(0)}</span></div>
<div class="row"><span>IVA percibido:</span><span>${fmt(0)}</span></div>
<div class="row"><span>Retención renta:</span><span>${fmt(0)}</span></div>
<div class="row bold"><span>Monto total de la operación:</span><span>${fmt(totalNum)}</span></div>
<div class="row"><span>Total otros montos no afectos:</span><span>${fmt(0)}</span></div>
<div class="row bold" style="font-size:13px"><span>Total a pagar:</span><span>${fmt(totalNum)}</span></div>

<hr>

<div class="row"><span class="bold">Total en letras:</span><span>${totalInWords}</span></div>
${paymentConditionHtml}
${cashMeta && cashMeta.changeDue > 0 ? `<div class="row"><span>Efectivo recibido:</span><span>${fmt(cashMeta.cashReceived)}</span></div>
<div class="row bold"><span>Vuelto:</span><span>${fmt(cashMeta.changeDue)}</span></div>` : ""}

<hr class="d">
<div class="center bold" style="margin-top:6px">Gracias por su compra</div>
<script>window.onload=function(){window.print();setTimeout(function(){window.close()},1500)}</script>
</body></html>`;

    const win = window.open("", "_blank", "width=520,height=820");
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="h-[calc(100vh-140px)] flex flex-col gap-3 animate-in fade-in duration-300 overflow-hidden">
      {/* Header Compacto */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-[var(--text-main)]">Punto de Venta</h1>
          <Badge variant="outline" className="border-[var(--primary)]/30 text-[var(--primary)] bg-[var(--primary)]/5 font-bold">
            <Package size={14} className="mr-1" /> {user?.branch || "Sucursal"}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          {/* {activeShift && (
            <Button
              variant="outline" size="sm"
              className="border-emerald-200 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 font-bold hover:border-emerald-300"
              onClick={() => setShowTransferSafeModal(true)}
            >
              <DollarSign size={14} className="mr-2 hidden sm:inline" /> Transferir a Caja Fuerte
            </Button>
          )} */}
          {activeShift && !activeShift.closeRequested && (
            <Button
              variant="outline"
              className="font-bold"
              onClick={() => setSafeTransferOpen(true)}
              title="Trasladar efectivo de tu caja a caja fuerte (genera paquete y ticket)"
            >
              <Vault size={14} className="mr-2" /> <span className="hidden sm:inline">Enviar a </span>caja fuerte
            </Button>
          )}
          {activeShift && (
            <Button
              disabled={activeShift.closeRequested}
              variant="outline"
              className={cn(
                "font-bold",
                activeShift.closeRequested 
                  ? "border-amber-200 text-amber-600 bg-amber-50" 
                  : "border-red-200 text-red-500 hover:bg-red-50 hover:text-red-600 hover:border-red-300"
              )}
              onClick={handleOpenCloseShiftModal}
            >
              <Lock size={14} className="mr-2" /> 
              {activeShift.closeRequested ? "Cierre Solicitado" : (canCloseDirectly ? "Cerrar Caja" : "Solicitar Cierre")} 
              <span className="hidden sm:inline ml-1">({activeShift.cashRegister?.name || 'Caja Activa'})</span>
            </Button>
          )}
        </div>
      </div>

      
      {/* TABS MULTI-CARRITO */}
      <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar">
        {posTabs.tabs.map((tab, idx) => (
          <div 
            key={tab.id}
            onClick={() => posTabs.setActiveTabId(tab.id)}
            className={`group relative flex items-center gap-2 px-4 py-2 rounded-t-xl border-t border-x cursor-pointer transition-all ${
              posTabs.activeTabId === tab.id 
                ? 'bg-[var(--card)] border-[var(--primary)] shadow-[0_-4px_10px_-5px_var(--primary)] text-[var(--primary)] z-10' 
                : 'bg-[var(--bg)] border-[var(--border)] text-[var(--text-sec)] hover:bg-[var(--card)] hover:text-[var(--text-main)]'
            }`}
          >
            <div className="flex items-center gap-2">
              <ShoppingCart size={14} className={posTabs.activeTabId === tab.id ? "text-[var(--primary)]" : "opacity-50"} />
              <span className="text-sm font-bold whitespace-nowrap">
                {tab.selectedCustomer ? tab.selectedCustomer.name.split(' ')[0] : tab.name}
              </span>
              {tab.cart.length > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-black w-4 h-4 flex items-center justify-center rounded-full ml-1">
                  {tab.cart.length}
                </span>
              )}
            </div>
            
            <button 
              onClick={(e) => { e.stopPropagation(); posTabs.removeTab(tab.id); }}
              className={`ml-2 w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                posTabs.tabs.length === 1 ? 'opacity-0 pointer-events-none' : 'hover:bg-red-500 hover:text-white text-gray-400'
              }`}
            >
              <X size={12} />
            </button>
          </div>
        ))}
        
        {posTabs.tabs.length < 5 && (
          <button 
            onClick={() => posTabs.addTab()}
            className="flex items-center gap-1 px-3 py-2 rounded-t-xl border border-dashed border-[var(--border)] text-[var(--text-sec)] hover:bg-[var(--card)] hover:text-[var(--primary)] hover:border-[var(--primary)] transition-all mb-1"
          >
            <Plus size={16} />
            <span className="text-xs font-bold uppercase tracking-wider">Nueva Venta</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* PANEL IZQUIERDO: PRODUCTOS */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0 bg-[var(--card)] rounded-xl border border-[var(--border)] shadow-sm overflow-hidden">
          {/* Buscador Compacto */}
          <div className="p-3 border-b border-[var(--border)] bg-[var(--bg)]/50">
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--text-sec)]" />
              <Input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="F1: Buscar productos, código, categoría, marca o etiquetas..."
                className="pl-9 h-10 bg-[var(--bg)] border-[var(--border)] rounded-lg w-full text-sm"
              />
              {loading && <div className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin h-4 w-4 border-2 border-[var(--primary)] border-t-transparent rounded-full" />}
            </div>

            {/* Filtro visual por Categoría / Subcategoría / Marcas / Etiquetas - MULTI SELECT */}
            {(categories.length > 0 || brands.length > 0 || tags.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 mt-2">
                
                {/* Categorías Multi Select */}
                {categories.length > 0 && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="border-dashed h-9 bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:border-[var(--primary)] text-xs rounded-xl">
                        <PlusCircle className="mr-2 h-4 w-4 text-emerald-500" />
                        Categorías
                        {selectedCategoryIds.length > 0 && (
                          <>
                            <div className="mx-2 h-4 w-[1px] bg-[var(--border)]" />
                            <Badge variant="secondary" className="rounded-sm px-1 font-normal bg-emerald-500 text-white">
                              {selectedCategoryIds.length} sel.
                            </Badge>
                          </>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0 bg-[var(--card)] border-[var(--border)]" style={{ width: 'max-content', minWidth: '200px', maxWidth: '350px' }} align="start">
                      <div className="p-2 space-y-1">
                        {categories.map(cat => (
                          <Button
                            key={cat.id}
                            variant="ghost"
                            className="w-full justify-start font-normal h-8 px-2 gap-3 hover:bg-[var(--bg)]"
                            onClick={() => {
                              setSelectedCategoryIds(prev => 
                                prev.includes(cat.id) ? prev.filter(id => id !== cat.id) : [...prev, cat.id]
                              );
                              // Clear subcategories if its parent category is unchecked
                              if (selectedCategoryIds.includes(cat.id)) {
                                 const subIds = cat.subcategories?.map(s => s.id) || [];
                                 setSelectedSubcategoryIds(prev => prev.filter(id => !subIds.includes(id)));
                              }
                            }}
                          >
                            <div className={cn("w-4 h-4 rounded border flex items-center justify-center shrink-0", selectedCategoryIds.includes(cat.id) ? "bg-emerald-500 border-emerald-500 text-white" : "border-input")}>
                              {selectedCategoryIds.includes(cat.id) && <Check className="h-3 w-3" />}
                            </div>
                            <span className="truncate text-left text-[var(--text-main)] text-sm">{cat.name}</span>
                          </Button>
                        ))}
                        {selectedCategoryIds.length > 0 && (
                          <div className="pt-2 mt-2 border-t border-[var(--border)]">
                            <Button variant="ghost" size="sm" className="w-full h-8 text-xs text-[var(--text-sec)]" onClick={() => { setSelectedCategoryIds([]); setSelectedSubcategoryIds([]); }}>
                              Limpiar
                            </Button>
                          </div>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}

                {/* Subcategorías Multi Select (Only visible if a category with subcategories is selected) */}
                {selectedCategoryIds.length > 0 && categories.some(c => selectedCategoryIds.includes(c.id) && c.subcategories && c.subcategories.length > 0) && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="border-dashed h-9 bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:border-[var(--primary)] text-xs rounded-xl">
                        <PlusCircle className="mr-2 h-4 w-4 text-emerald-500" />
                        Subcategorías
                        {selectedSubcategoryIds.length > 0 && (
                          <>
                            <div className="mx-2 h-4 w-[1px] bg-[var(--border)]" />
                            <Badge variant="secondary" className="rounded-sm px-1 font-normal bg-emerald-500 text-white">
                              {selectedSubcategoryIds.length} sel.
                            </Badge>
                          </>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0 bg-[var(--card)] border-[var(--border)]" style={{ width: 'max-content', minWidth: '200px', maxWidth: '350px' }} align="start">
                      <div className="p-2 space-y-1">
                        {categories
                          .filter(c => selectedCategoryIds.includes(c.id))
                          .flatMap(c => c.subcategories || [])
                          .map(sub => (
                          <Button
                            key={sub.id}
                            variant="ghost"
                            className="w-full justify-start font-normal h-8 px-2 gap-3 hover:bg-[var(--bg)]"
                            onClick={() => {
                              setSelectedSubcategoryIds(prev => 
                                prev.includes(sub.id) ? prev.filter(id => id !== sub.id) : [...prev, sub.id]
                              );
                            }}
                          >
                            <div className={cn("w-4 h-4 rounded border flex items-center justify-center shrink-0", selectedSubcategoryIds.includes(sub.id) ? "bg-emerald-500 border-emerald-500 text-white" : "border-input")}>
                              {selectedSubcategoryIds.includes(sub.id) && <Check className="h-3 w-3" />}
                            </div>
                            <span className="truncate text-left text-[var(--text-main)] text-sm">{sub.name}</span>
                          </Button>
                        ))}
                        {selectedSubcategoryIds.length > 0 && (
                          <div className="pt-2 mt-2 border-t border-[var(--border)]">
                            <Button variant="ghost" size="sm" className="w-full h-8 text-xs text-[var(--text-sec)]" onClick={() => setSelectedSubcategoryIds([])}>
                              Limpiar
                            </Button>
                          </div>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}

                {/* Marcas Multi Select */}
                {brands.length > 0 && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="border-dashed h-9 bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:border-amber-500 text-xs rounded-xl">
                        <Award className="mr-2 h-4 w-4 text-amber-500" />
                        Marcas
                        {selectedBrandIds.length > 0 && (
                          <>
                            <div className="mx-2 h-4 w-[1px] bg-[var(--border)]" />
                            <Badge variant="secondary" className="rounded-sm px-1 font-normal bg-amber-500 text-white">
                              {selectedBrandIds.length} sel.
                            </Badge>
                          </>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0 bg-[var(--card)] border-[var(--border)]" style={{ width: 'max-content', minWidth: '220px', maxWidth: '350px' }} align="start">
                      <div className="p-2 space-y-1">
                        {brands.length > 5 && (
                          <div className="px-1 pb-1">
                            <Input
                              type="text"
                              value={brandSearchTerm}
                              onChange={(e) => setBrandSearchTerm(e.target.value)}
                              placeholder="Buscar marca..."
                              className="h-7 text-xs bg-[var(--bg)] border-[var(--border)] px-2"
                            />
                          </div>
                        )}
                        <div className="max-h-60 overflow-y-auto space-y-1 custom-scrollbar">
                          {brands
                            .filter(b => !brandSearchTerm || b.name.toLowerCase().includes(brandSearchTerm.toLowerCase()))
                            .map(brand => (
                              <Button
                                key={brand.id}
                                variant="ghost"
                                className="w-full justify-start font-normal h-8 px-2 gap-3 hover:bg-[var(--bg)]"
                                onClick={() => {
                                  setSelectedBrandIds(prev => 
                                    prev.includes(brand.id) ? prev.filter(id => id !== brand.id) : [...prev, brand.id]
                                  );
                                }}
                              >
                                <div className={cn("w-4 h-4 rounded border flex items-center justify-center shrink-0", selectedBrandIds.includes(brand.id) ? "bg-amber-500 border-amber-500 text-white" : "border-input")}>
                                  {selectedBrandIds.includes(brand.id) && <Check className="h-3 w-3" />}
                                </div>
                                <span className="truncate text-left text-[var(--text-main)] text-sm">{brand.name}</span>
                              </Button>
                            ))}
                          {brands.filter(b => !brandSearchTerm || b.name.toLowerCase().includes(brandSearchTerm.toLowerCase())).length === 0 && (
                            <p className="text-xs text-[var(--text-sec)] text-center py-2">No hay marcas</p>
                          )}
                        </div>
                        {selectedBrandIds.length > 0 && (
                          <div className="pt-2 mt-2 border-t border-[var(--border)]">
                            <Button variant="ghost" size="sm" className="w-full h-8 text-xs text-[var(--text-sec)]" onClick={() => setSelectedBrandIds([])}>
                              Limpiar
                            </Button>
                          </div>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}

                {/* Etiquetas Multi Select */}
                {tags.length > 0 && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="border-dashed h-9 bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:border-[var(--primary)] text-xs rounded-xl">
                        <Tag className="mr-2 h-4 w-4 text-emerald-500" />
                        Etiquetas
                        {selectedTagIds.length > 0 && (
                          <>
                            <div className="mx-2 h-4 w-[1px] bg-[var(--border)]" />
                            <Badge variant="secondary" className="rounded-sm px-1 font-normal bg-emerald-500 text-white">
                              {selectedTagIds.length} sel.
                            </Badge>
                          </>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0 bg-[var(--card)] border-[var(--border)]" style={{ width: 'max-content', minWidth: '220px', maxWidth: '350px' }} align="start">
                      <div className="p-2 space-y-1">
                        {tags.length > 5 && (
                          <div className="px-1 pb-1">
                            <Input
                              type="text"
                              value={tagSearchTerm}
                              onChange={(e) => setTagSearchTerm(e.target.value)}
                              placeholder="Buscar etiqueta..."
                              className="h-7 text-xs bg-[var(--bg)] border-[var(--border)] px-2"
                            />
                          </div>
                        )}
                        <div className="max-h-60 overflow-y-auto space-y-1 custom-scrollbar">
                          {tags
                            .filter(t => !tagSearchTerm || t.name.toLowerCase().includes(tagSearchTerm.toLowerCase()))
                            .map(tag => (
                              <Button
                                key={tag.id}
                                variant="ghost"
                                className="w-full justify-start font-normal h-8 px-2 gap-3 hover:bg-[var(--bg)]"
                                onClick={() => {
                                  setSelectedTagIds(prev => 
                                    prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id]
                                  );
                                }}
                              >
                                <div className={cn("w-4 h-4 rounded border flex items-center justify-center shrink-0", selectedTagIds.includes(tag.id) ? "bg-emerald-500 border-emerald-500 text-white" : "border-input")}>
                                  {selectedTagIds.includes(tag.id) && <Check className="h-3 w-3" />}
                                </div>
                                <span className="truncate text-left text-[var(--text-main)] text-sm">#{tag.name}</span>
                              </Button>
                            ))}
                          {tags.filter(t => !tagSearchTerm || t.name.toLowerCase().includes(tagSearchTerm.toLowerCase())).length === 0 && (
                            <p className="text-xs text-[var(--text-sec)] text-center py-2">No hay etiquetas</p>
                          )}
                        </div>
                        {selectedTagIds.length > 0 && (
                          <div className="pt-2 mt-2 border-t border-[var(--border)]">
                            <Button variant="ghost" size="sm" className="w-full h-8 text-xs text-[var(--text-sec)]" onClick={() => setSelectedTagIds([])}>
                              Limpiar
                            </Button>
                          </div>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}

                {/* Por Vencer Toggle (keeping this one as a simple button but styling it consistent) */}
                <button
                  type="button"
                  onClick={() => setShowExpiringSoonOnly((v) => !v)}
                  className={cn(
                    "px-3 h-9 rounded-xl text-xs font-medium border transition-colors flex items-center gap-1.5",
                    showExpiringSoonOnly
                      ? "bg-amber-500 text-white border-amber-500"
                      : "bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:border-amber-500"
                  )}
                >
                  <CalendarIcon size={14} className={showExpiringSoonOnly ? "text-white" : "text-amber-500"} />
                  Por Vencer
                </button>

                {/* Limpiar todos los filtros si alguno está activo */}
                {(selectedCategoryIds.length > 0 || selectedSubcategoryIds.length > 0 || selectedBrandIds.length > 0 || selectedTagIds.length > 0) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 px-2 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 rounded-xl"
                    onClick={() => {
                      setSelectedCategoryIds([]);
                      setSelectedSubcategoryIds([]);
                      setSelectedBrandIds([]);
                      setSelectedTagIds([]);
                    }}
                  >
                    <X className="h-3.5 w-3.5 mr-1" />
                    Limpiar filtros
                  </Button>
                )}
              </div>
            )}
          </div>
          
{/* Grid Compacto */}
          <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
              {universalProduct && (
                <div
                  onClick={() => {
                    setUniversalForm({ nombre: "", medida: "UNIDAD", cantidad: "1", precio: "", costo: "" });
                    setShowUniversalModal(true);
                  }}
                  className="group relative rounded-xl border-2 border-dashed border-[var(--primary)] overflow-hidden transition-all flex flex-col cursor-pointer bg-[var(--primary)]/5 hover:bg-[var(--primary)]/10 hover:shadow-md"
                >
                  <div className="p-2.5 flex flex-col flex-1 items-center justify-center min-h-[180px] text-center gap-2">
                    <div className="size-12 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
                      <Plus size={22} />
                    </div>
                    <h3 className="w-full font-black text-sm leading-tight text-[var(--primary)]">
                      {universalProduct.name}
                    </h3>
                    <p className="text-[9px] font-bold uppercase text-[var(--text-sec)]">
                      Venta rápida — nombre, medida y precio libres
                    </p>
                  </div>
                </div>
              )}
              {products
                .filter((product) => !showExpiringSoonOnly || (product.expirationDate && isNearExpiration(product.expirationDate)))
                .map((product) => {
                  const isOutOfStock = product.stock <= 0 && !isServiceProduct(product);
                  return (
                    <div
                      key={product.id}
                      onClick={() => isServiceProduct(product) ? handleServiceClick(product) : addToCart(product)}
                      className={cn(
                        "group relative rounded-xl border overflow-hidden transition-all flex flex-col cursor-pointer",
                        isOutOfStock
                          ? "bg-[var(--card)] border-amber-500/30 hover:border-amber-500 hover:shadow-md"
                          : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)] hover:shadow-md"
                      )}
                    >
                      <div className="p-2.5 flex flex-col flex-1 items-center">
                        <div className="w-full flex items-center justify-between gap-1 mb-2 min-w-0">
                          {product.category?.name !== 'Sin categoría' ? (
                            <span
                              className="text-[9px] font-bold uppercase text-[var(--text-sec)] bg-[var(--bg)] px-1.5 py-0.5 rounded border border-[var(--border)] truncate min-w-0 max-w-[80px] shrink"
                              title={product.category.name}
                            >
                              {product.category.name}
                            </span>
                          ) : (
                            <span className="shrink-0" />
                          )}
                          <div className="flex items-center gap-1 shrink-0 ml-auto">
                            <Popover onOpenChange={(open) => open && handleOpenCostSummary(product.id)}>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  onClick={(e) => e.stopPropagation()}
                                  className="size-5 rounded flex items-center justify-center text-[var(--text-sec)] hover:text-[var(--primary)] hover:bg-[var(--bg)] border border-[var(--border)] shrink-0"
                                  title="Ver costo por lote"
                                >
                                  <Layers size={11} />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent
                                className="w-56 p-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <p className="text-[10px] font-bold uppercase text-[var(--text-sec)] mb-1.5">
                                  Costo por lote
                                </p>
                                {loadingCostSummaryId === product.id ? (
                                  <p className="text-xs opacity-60">Cargando...</p>
                                ) : costSummaryByProduct[product.id]?.length ? (
                                  <ul className="space-y-1">
                                    {costSummaryByProduct[product.id].map((group, idx) => (
                                      <li key={idx} className="flex items-center justify-between text-xs">
                                        <span>{Number(group.quantity)} {product.unit}</span>
                                        <span className="font-bold">
                                          {group.unitCost != null ? `$${Number(group.unitCost).toFixed(2)}` : "—"}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-xs opacity-60">Sin lotes activos.</p>
                                )}
                              </PopoverContent>
                            </Popover>
                            <ProductDescriptionPopover product={product} className="shrink-0" />
                            {(product.classification === "AGROQUIMICO" ||
                              product.classification === "VETERINARIO" ||
                              !!product.agrochemicalType ||
                              !!product.veterinaryType ||
                              !!product.activeIngredients ||
                              !!product.targetSpecies ||
                              !!product.chemicalFamily) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTechnicalSheetProduct(product);
                                  setTechnicalSheetOpen(true);
                                }}
                                className="size-5 rounded flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 shrink-0 transition-colors"
                                title="Ficha Técnica (Agroservicio / Veterinaria)"
                              >
                                <InfoIcon size={11} />
                              </button>
                            )}
                            <Badge
                              variant={product.stock <= 0 ? "outline" : product.stock < 10 ? "destructive" : "secondary"}
                              className={cn(
                                "text-[9px] px-1.5 py-0.5 tracking-normal whitespace-nowrap shrink-0",
                                product.stock <= 0 && "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 font-bold"
                              )}
                            >
                              {product.stock <= 0 ? "Sin stock" : product.stock}
                            </Badge>
                          </div>
                        </div>

                    <div className="w-24 h-24 rounded-lg overflow-hidden bg-[var(--bg)] border border-[var(--border)] mb-2 flex-shrink-0">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center opacity-25">
                          <Package size={24} />
                        </div>
                      )}
                    </div>

                    <h3 className="w-full font-bold text-sm leading-tight text-[var(--text-main)] line-clamp-2 mb-0.5">
                      {product.name}
                    </h3>
                    <div className="w-full flex items-center gap-1.5 flex-wrap mb-1">
                      <p className="text-[10px] font-mono text-[var(--text-sec)]">
                        {product.internalCode}
                      </p>
                      {product.activeOffer && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 text-[9px] font-black"
                          title={`Oferta vigente: ${product.activeOffer.name}${product.activeOffer.maxQuantity ? ` (quedan ${product.activeOffer.virtualStock} en oferta)` : ''}`}
                        >
                          <Tag size={9} />
                          OFERTA{product.activeOffer.maxQuantity ? ` (${product.activeOffer.virtualStock})` : ''}
                        </span>
                      )}
                      {product.isCombo && product.combo && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              onClick={(e) => e.stopPropagation()}
                              className={cn(
                                "inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-black cursor-pointer",
                                product.combo.offerType === "OFERTA"
                                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25"
                                  : "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/25"
                              )}
                              title="Ver productos incluidos en esta promoción"
                            >
                              {product.combo.offerType === "OFERTA" ? (
                                <><Tag size={9} /> OFERTA</>
                              ) : (
                                <><Layers size={9} /> COMBO ({product.combo.items?.length || 0})</>
                              )}
                            </button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-72 p-3 bg-[var(--card)] border-[var(--border)] shadow-xl z-50"
                            align="start"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <p className="text-xs font-black text-[var(--text-main)] mb-1 flex items-center gap-1.5">
                              <Layers size={13} className="text-amber-500" />
                              Contenido del Combo
                            </p>
                            {product.combo.description && (
                              <p className="text-[11px] text-[var(--text-sec)] mb-2">{product.combo.description}</p>
                            )}
                            <div className="space-y-1 text-xs">
                              {(product.combo.items || []).map((ci) => (
                                <div key={ci.id} className="flex items-center justify-between gap-2">
                                  <span className="truncate text-[var(--text-main)]">
                                    <strong className="text-[var(--primary)]">{ci.quantity}×</strong> {ci.productName}
                                  </span>
                                  {ci.isBonus && (
                                    <span className="text-[9px] px-1 py-0.5 rounded bg-amber-500/15 text-amber-600 font-bold shrink-0">
                                      BONIF.
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}
                    </div>
                    {product.expirationDate && (
                      <p className={cn(
                        "w-full text-[9px] font-bold mb-1 flex items-center gap-1",
                        isNearExpiration(product.expirationDate) ? "text-red-500" : "text-[var(--text-sec)]"
                      )}>
                        <CalendarIcon size={10} />
                        Vence: {formatExpirationDate(product.expirationDate)}
                      </p>
                    )}
                    {product.brand && (
                      <div className="w-full mb-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBrandIds((prev) =>
                              prev.includes(product.brand!.id)
                                ? prev.filter((id) => id !== product.brand!.id)
                                : [...prev, product.brand!.id]
                            );
                          }}
                          className={cn(
                            "text-[9px] px-1.5 py-0.5 rounded-md border transition-all inline-flex items-center gap-1 font-semibold",
                            selectedBrandIds.includes(product.brand.id)
                              ? "bg-amber-500 text-white border-amber-500 shadow-xs"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20 hover:border-amber-500"
                          )}
                          title={selectedBrandIds.includes(product.brand.id) ? `Quitar filtro: ${product.brand.name}` : `Filtrar por marca: ${product.brand.name}`}
                        >
                          <Award size={10} />
                          {product.brand.name}
                        </button>
                      </div>
                    )}
                    {product.tags && product.tags.length > 0 && (
                      <div className="w-full flex flex-wrap gap-1 mb-1.5">
                        {product.tags.map((t) => {
                          const isTagSelected = selectedTagIds.includes(t.id);
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTagIds((prev) =>
                                  prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                                );
                              }}
                              className={cn(
                                "text-[9px] px-1.5 py-0.5 rounded-md border transition-all inline-flex items-center gap-0.5 font-medium",
                                isTagSelected
                                  ? "bg-emerald-500 text-white border-emerald-500 shadow-xs"
                                  : "bg-[var(--bg)] text-[var(--text-sec)] border-[var(--border)] hover:border-emerald-500/50 hover:text-emerald-600"
                              )}
                              title={isTagSelected ? `Quitar filtro: #${t.name}` : `Filtrar por: #${t.name}`}
                            >
                              #{t.name}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="w-full mt-auto flex items-center justify-between pt-2 border-t border-[var(--border)]">
                      <div className="flex flex-col">
                        {product.activeOffer && (
                          <span className="text-[10px] font-semibold text-[var(--text-sec)] line-through leading-none">
                            Normal: ${Number(product.priceOptions.find((o) => o.type === "PUBLICO")?.price ?? product.activeOffer.regularPrice).toFixed(2)}
                          </span>
                        )}
                        {!product.activeOffer && product.isCombo && product.combo && product.combo.regularPrice > product.price && (
                          <span className="text-[10px] font-semibold text-[var(--text-sec)] line-through leading-none">
                            Normal: ${Number(product.combo.regularPrice).toFixed(2)}
                          </span>
                        )}
                        <span className="text-base font-black text-[var(--primary)]">
                          ${product.price.toFixed(4)} <span className="text-[10px] font-normal text-[var(--text-sec)]">/ {product.unit}</span>
                        </span>
                        {product.priceOptions.length > 1 && (
                          <span className="text-[8px] font-bold uppercase text-[var(--text-sec)]">
                            +{product.priceOptions.slice(1).map((o) => o.label).join(" / ")} disponible
                          </span>
                        )}
                      </div>
                      <div className="size-6 rounded bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center group-hover:bg-[var(--primary)] group-hover:text-white transition-colors">
                        <Plus size={14} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          </div>

          {/* Paginación (solo aplica cuando se navega el catálogo completo, no en búsqueda por texto) */}
          {!searchTerm && (
            <PaginationBar
              page={page}
              totalPages={totalPages || 1}
              itemName="productos"
              className="p-2 border-t border-[var(--border)] bg-[var(--bg)]/50"
              onPageChange={(newPage) => setPage(newPage)}
            />
          )}
        </div>

        {/* PANEL DERECHO: CARRITO */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col min-h-0 bg-[var(--card)] rounded-xl border border-[var(--border)] shadow-sm overflow-hidden flex-shrink-0">
          
          {/* Header Carrito / Cliente (Compacto) */}
          <div className="p-3 border-b border-[var(--border)] bg-[var(--bg)]/50 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <ShoppingCart size={16} className="text-[var(--primary)]" /> Venta Actual
              </h2>
              <Badge className="bg-[var(--primary)] text-white text-[10px] px-2 rounded-md">
                {cart.reduce((sum, item) => sum + item.selections.length, 0)} items
              </Badge>
            </div>

            {/* Selector Cliente Compacto */}
            <div>
              {selectedCustomer ? (
                <div className="flex items-center justify-between p-2 rounded-lg bg-[var(--primary)]/10 border border-[var(--primary)]/20">
                  <div className="flex items-center gap-2">
                    <div className="size-7 rounded bg-[var(--primary)] text-white flex items-center justify-center font-bold text-xs">
                      {selectedCustomer.name.charAt(0)}
                    </div>
                    <div>
                      <p className="text-xs font-bold leading-none text-[var(--text-main)] truncate max-w-[150px]">{selectedCustomer.name}</p>
                      <p className="text-[9px] font-bold opacity-70 mt-0.5 text-[var(--text-sec)]">
                        {selectedCustomer.customerType} • {selectedCustomer.nit || selectedCustomer.documentNumber || "FINAL"}
                      </p>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="size-6 text-red-500 hover:bg-red-100" onClick={() => setSelectedCustomer(null)}>
                    <X size={12} />
                  </Button>
                </div>
              ) : (
                <div className="relative flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-sec)]" size={14} />
                    <Input
                      placeholder="Cliente (Nombre o NIT)..."
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      className="pl-8 h-9 text-xs bg-[var(--bg)] border-[var(--border)]"
                    />
                    {searchingCustomer && (
                      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin size-3 border-2 border-[var(--primary)] border-t-transparent rounded-full" />
                    )}
                  </div>
                  <Button variant="outline" size="icon" className="size-9 shrink-0 text-[var(--primary)]" onClick={() => setIsQuickCreateOpen(true)} title="Nuevo">
                    <UserPlus size={14} />
                  </Button>

                  {customerResults.length > 0 && (
                    <div className="absolute top-[calc(100%+4px)] left-0 right-0 z-50 rounded-lg border bg-[var(--card)] shadow-lg max-h-48 overflow-y-auto p-1">
                      {customerResults.map((c) => (
                        <button
                          key={c.id}
                          className="w-full text-left p-2 rounded hover:bg-[var(--primary)]/10 flex flex-col"
                          onClick={() => { setSelectedCustomer(c); setCustomerResults([]); setCustomerSearch(""); }}
                        >
                          <span className="text-xs font-bold text-[var(--text-main)]">{c.name}</span>
                          <span className="text-[9px] text-[var(--text-sec)]">{c.customerType} • {c.nit || c.documentNumber || "FINAL"}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Lista Items + Selector Transporte (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-3 custom-scrollbar bg-[var(--bg)]/10">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center opacity-40">
                <ShoppingCart size={32} className="mb-2" />
                <p className="text-sm font-bold">Carrito vacío</p>
              </div>
            ) : (
              <div className="space-y-2">
                {cart.map((item) => (
                  <div key={item.id} className="relative p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-xs leading-tight text-[var(--text-main)]">{item.name}</p>
                        {!item.isUniversal && (
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <p className="text-[9px] font-bold text-[var(--text-sec)]">Stock: {item.stock} {item.unit}</p>
                            {item.stock <= 0 && (
                              <span className="text-[8px] font-semibold px-1 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                Sin stock disponible
                              </span>
                            )}
                          </div>
                        )}
                        {item.expirationDate && (
                          <p className={cn(
                            "text-[9px] font-bold",
                            isNearExpiration(item.expirationDate) ? "text-red-500" : "text-[var(--text-sec)]"
                          )}>
                            Vence: {formatExpirationDate(item.expirationDate)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <ProductDescriptionPopover product={item} side="left" />
                        {(item.classification === "AGROQUIMICO" ||
                          item.classification === "VETERINARIO" ||
                          !!item.agrochemicalType ||
                          !!item.veterinaryType ||
                          !!item.activeIngredients ||
                          !!item.targetSpecies ||
                          !!item.chemicalFamily) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTechnicalSheetProduct(item);
                              setTechnicalSheetOpen(true);
                            }}
                            className="size-5 rounded flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 shrink-0 transition-colors"
                            title="Ficha Técnica (Agroservicio / Veterinaria)"
                          >
                            <InfoIcon size={11} />
                          </button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6 text-red-400 hover:bg-red-50 hover:text-red-500"
                          onClick={() => setCart(cart.filter((c) => c.id !== item.id))}
                        >
                          <Trash2 size={12} />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {item.selections.map((sel) => (
                        <div key={sel.id} className="border-t border-[var(--border)]/50 pt-2 first:border-t-0 first:pt-0">
                        {sel.customName && (
                          <p className="text-[10px] font-black text-[var(--primary)] mb-1">{sel.customName}</p>
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 max-w-[100px] h-7 flex items-center">
                            {item.units && item.units.length > 0 ? (
                              <select
                                value={sel.unitType}
                                onChange={(e) => updateSelectionUnit(item.id, sel.id, e.target.value)}
                                className="text-[10px] font-black h-7 px-1.5 w-full bg-[var(--bg)] border border-[var(--border)] rounded text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
                              >
                                <option value={item.unit}>{item.unit}</option>
                                {item.units.map((u: any) => (
                                  <option key={u.unit} value={u.unit}>
                                    {u.unit}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-[10px] font-bold text-[var(--text-sec)] px-1">{sel.unitType}</span>
                            )}
                          </div>

                          <div className="flex items-center bg-[var(--bg)] rounded border border-[var(--border)] overflow-hidden h-7">
                            <Button variant="ghost" size="icon" className="size-7 rounded-none shrink-0" onClick={() => updateQuantity(item.id, sel.id, sel.quantity - 1)}>
                              <Minus size={12} />
                            </Button>
                            <NumberInput
                              value={sel.quantity}
                              onValueChange={(val) => val !== undefined && updateQuantity(item.id, sel.id, val)}
                              min={1}
                              step={1}
                              className="w-10 h-7 text-xs font-bold text-center border-none p-0 rounded-none bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus-visible:ring-0"
                              hideControls={true}
                            />
                            <Button variant="ghost" size="icon" className="size-7 rounded-none shrink-0 text-[var(--primary)]" onClick={() => updateQuantity(item.id, sel.id, sel.quantity + 1)}>
                              <Plus size={12} />
                            </Button>
                          </div>

                          <div className="flex flex-col items-end gap-1">
                            {item.priceOptions && item.priceOptions.length > 1 && (
                              <select
                                value={sel.priceType || "PUBLICO"}
                                onChange={(e) => updateSelectionPriceType(item.id, sel.id, e.target.value)}
                                className="text-[9px] font-bold h-5 px-1 w-20 bg-[var(--bg)] border border-[var(--border)] rounded text-[var(--text-sec)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
                                title="Tipo de precio"
                              >
                                {item.priceOptions.map((o) => (
                                  <option key={o.type} value={o.type}>{o.label}</option>
                                ))}
                              </select>
                            )}
                            <div className="relative flex items-center justify-end w-20">
                              <span className="absolute left-2 text-xs font-black text-[var(--primary)] pointer-events-none">$</span>
                              <NumberInput
                                value={sel.price === 0 ? "" : sel.price}
                                onValueChange={(val) => updatePrice(item.id, sel.id, val)}
                                onBlur={() => { if (!sel.price || sel.price <= 0) updatePrice(item.id, sel.id, sel.originalPrice); }}
                                step={0.01}
                                hideControls={true}
                                className="w-full h-7 bg-[var(--bg)] border border-[var(--border)] focus:border-[var(--primary)] rounded text-right pr-2 pl-4 font-black text-[var(--primary)] text-sm shadow-[inset_0_1px_2px_rgba(0,0,0,0.1)] transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus-visible:ring-0"
                              />
                            </div>
                            <span className="text-[9px] font-bold text-[var(--text-sec)]">Sub: ${(sel.quantity * sel.price).toFixed(4)}</span>
                            {selectedPayment === "TARJETA" && isCardFeeActive && sel.cashPrice !== undefined && Math.abs(Number(sel.price) - Number(sel.cashPrice)) > 0.001 && (
                              <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400" title="Precio preferencial con descuento en efectivo">
                                Contado: ${Number(sel.cashPrice).toFixed(2)}
                              </span>
                            )}
                          </div>
                          
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-red-400 hover:bg-red-50 hover:text-red-500 shrink-0"
                            onClick={() => removeSelection(item.id, sel.id)}
                            disabled={item.selections.length === 1}
                          >
                            <Trash2 size={12} />
                          </Button>
                        </div>
                        </div>
                      ))}
                    </div>

                    {item.units && item.units.length > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-6 text-[9px] font-bold border-dashed border-[var(--primary)]/30 text-[var(--primary)] bg-[var(--primary)]/5 hover:bg-[var(--primary)] hover:text-white"
                        onClick={() => addSelectionRow(item.id)}
                      >
                        <Plus size={10} className="mr-1" /> AGREGAR UNIDAD
                      </Button>
                    )}
                  </div>
                ))}

                {/* TRANSPORT SELECTOR DENTRO DEL SCROLL PARA NO QUITAR ESPACIO AL FOOTER */}
                <div className="pt-2">
                  <TransportSelector 
                    customerId={selectedCustomer?.id}
                    value={transportData}
                    onChange={setTransportData}
                    disabled={loading || cart.length === 0}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer Cobro Super Compacto */}
          <div className="p-3 border-t border-[var(--border)] bg-[var(--card)] flex-shrink-0 space-y-3 shadow-[0_-5px_15px_-10px_rgba(0,0,0,0.1)]">
            
            <div className="flex items-end justify-between px-1">
              <div className="text-xs font-bold text-[var(--text-sec)] flex flex-col">
                <span>Sub: ${subtotal.toFixed(4)}</span>
                <span>IVA: ${iva.toFixed(4)}</span>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black text-[var(--primary)] leading-none">${total.toFixed(4)}</span>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {["EFECTIVO", "TARJETA", "TRANSFERENCIA", "CREDITO", "MIXTO"]
                .filter((method) => {
                  if (method === "CREDITO" && sysConfig?.allowCreditSales === false) return false;
                  if (method === "MIXTO") return true;
                  if (!branchPaymentConfig) return true;
                  if (method === "EFECTIVO" && !branchPaymentConfig.acceptsCash) return false;
                  if (method === "TARJETA" && !branchPaymentConfig.acceptsCard) return false;
                  if (method === "TRANSFERENCIA" && !branchPaymentConfig.acceptsTransfer) return false;
                  if (method === "CREDITO" && !branchPaymentConfig.acceptsCredit) return false;
                  return true;
                })
                .map((method) => (
                  <Button
                    key={method}
                    variant={(selectedPayment as string) === method && method !== "MIXTO" ? "default" : "outline"}
                    className={cn(
                      "h-8 text-[9px] font-black tracking-tight px-0",
                      (selectedPayment as string) === method && method !== "MIXTO" ? "bg-[var(--primary)] text-white shadow-sm" : 
                      method === "MIXTO" ? "border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white" :
                      "bg-[var(--bg)] text-[var(--text-sec)]"
                    )}
                    onClick={() => {
                      if (method === "MIXTO") {
                        if (cart.length === 0) {
                          toast.error("Agregue productos al carrito para usar pago mixto");
                          return;
                        }
                        if (!isCheckoutSubmittingGlobal) handleCheckoutClick();
                      } else {
                        handlePaymentMethodChange(method as any);
                      }
                    }}
                  >
                    {method}
                  </Button>
                ))}
            </div>

            {/* Indicador visual comercial según método de pago */}
            {selectedPayment === "TARJETA" && isCardFeeActive && (
              <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-between text-[11px] text-blue-700 dark:text-blue-300">
                <span className="flex items-center gap-1.5 font-bold">
                  💳 Tarifa Tarjeta (+{(Number(sysConfig?.cardFeePercentage) * 100).toFixed(2)}%)
                </span>
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">Redondeo comercial</span>
              </div>
            )}
            {selectedPayment === "EFECTIVO" && isCardFeeActive && (
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-300">
                <span className="flex items-center gap-1.5 font-bold">
                  💵 Descuento por pago en efectivo
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Precio de contado</span>
              </div>
            )}

            {selectedPayment === "CREDITO" && (
              <div className="flex items-center justify-between gap-2 p-2 bg-[var(--bg)] border border-[var(--border)] rounded-lg">
                <Label className="text-[10px] font-bold text-[var(--text-sec)] uppercase">Vencimiento:</Label>
                <div className="flex-1 max-w-[140px]">
                  <DatePicker 
                    date={checkoutDueDate ? parseLocalDate(checkoutDueDate) : undefined}
                    setDate={handleDateChange}
                    placeholder="30 días"
                  />
                </div>
              </div>
            )}

            <Button
              onClick={() => { if (cart.length === 0) { toast.error("Agrega productos al carrito"); return; } setShowPreSaleModal(true); }}
              disabled={loading || cart.length === 0}
              variant="outline"
              className="w-full h-10 rounded-xl font-bold text-sm border-amber-500 text-amber-600 hover:bg-amber-500 hover:text-white mb-2"
            >
              <FileText className="mr-2 size-4" /> PREPARAR TICKET (SIN COBRAR)
            </Button>
            {(() => {
              const canCobrar = user?.role !== 'VENDEDOR';
              return (
                <div className={`grid gap-2 ${canCobrar ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <Button
                    onClick={() => setShowQuoteModal(true)}
                    disabled={loading || cart.length === 0}
                    variant="outline"
                    className="h-12 rounded-xl font-bold text-sm border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white"
                  >
                    <Save className="mr-2 size-4" /> COTIZAR
                  </Button>
                  {canCobrar && (
                    <Button
                      ref={checkoutBtnRef}
                      onClick={() => { if (!isCheckoutSubmittingGlobal) handleCheckoutClick(); }}
                      disabled={loading || cart.length === 0}
                      className="h-12 rounded-xl font-black text-sm bg-[var(--primary)] text-white hover:bg-[var(--primary)]/90"
                    >
                      {loading ? <div className="animate-spin size-5 border-2 border-white border-t-transparent rounded-full" /> : <><Printer className="mr-2 size-4" /> COBRAR</>}
                    </Button>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      <CustomerDialog
        open={isQuickCreateOpen}
        onOpenChange={setIsQuickCreateOpen}
        onSuccess={(c) => {
          if (c) {
            setSelectedCustomer(c);
          }
          setCustomerSearch("");
        }}
      />

      {/* Modal Servicio */}
      <Dialog open={showServiceModal} onOpenChange={(o) => o ? setShowServiceModal(true) : confirmExit(() => setShowServiceModal(false))}>
        <DialogContent className="sm:max-w-md w-full" style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}>
          <DialogHeader>
            <DialogTitle>{serviceProduct?.name || "Servicio"}</DialogTitle>
            <DialogDescription>
              Ingresa el monto del recibo/transacción y tu comisión.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Referencia / N de Recibo (Opcional)</Label>
              <Input
                autoFocus
                value={serviceForm.referencia}
                onChange={(e) => setServiceForm({ ...serviceForm, referencia: e.target.value })}
                placeholder="Ej. Recibo 12345"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Monto a Pagar ($)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={serviceForm.monto}
                  onChange={(e) => setServiceForm({ ...serviceForm, monto: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-2">
                <Label>Comisión ($)</Label>
                <Input type="number" step="0.01" min="0" value={serviceForm.comision} onChange={(e) => setServiceForm({ ...serviceForm, comision: e.target.value })} placeholder="0.00" />
              </div>
            </div>
          </div>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => confirmExit(() => setShowServiceModal(false))}>Cancelar</Button>
            <Button
              className="bg-[var(--primary)] text-white hover:brightness-110"
              onClick={addServiceToCart}
            >
              Agregar a la Caja
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Producto Universal — venta rápida configurada a mano */}
      <Dialog open={showUniversalModal} onOpenChange={(o) => o ? setShowUniversalModal(true) : confirmExit(() => setShowUniversalModal(false))}>
        <DialogContent className="sm:max-w-md w-full" style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}>
          <DialogHeader>
            <DialogTitle>Producto Universal</DialogTitle>
            <DialogDescription>
              Vende algo que no está en el catálogo. Se agrega como una línea nueva al carrito.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nombre</Label>
              <Input
                autoFocus
                value={universalForm.nombre}
                onChange={(e) => setUniversalForm({ ...universalForm, nombre: e.target.value })}
                placeholder="Ej. Tornillo 3 pulgadas"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Medida</Label>
                <select
                  value={universalForm.medida}
                  onChange={(e) => setUniversalForm({ ...universalForm, medida: e.target.value })}
                  className="w-full h-10 px-3 rounded-md border bg-[var(--bg)] border-[var(--border)] text-sm"
                >
                  {UNIVERSAL_PRODUCT_UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Cantidad</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={universalForm.cantidad}
                  onChange={(e) => setUniversalForm({ ...universalForm, cantidad: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Costo</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={universalForm.costo}
                    onChange={(e) => setUniversalForm({ ...universalForm, costo: e.target.value })}
                    placeholder="0.00"
                    className="pl-7"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Precio Venta</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={universalForm.precio}
                    onChange={(e) => setUniversalForm({ ...universalForm, precio: e.target.value })}
                    placeholder="0.00"
                    className="pl-7"
                  />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmExit(() => setShowUniversalModal(false))}>Cancelar</Button>
            <Button
              className="bg-[var(--primary)]"
              onClick={() => {
                const cantidad = Number(universalForm.cantidad);
                const precio = Number(universalForm.precio);
                if (!universalForm.nombre.trim()) {
                  toast.error("Ingresa un nombre");
                  return;
                }
                if (!cantidad || cantidad <= 0) {
                  toast.error("Ingresa una cantidad válida");
                  return;
                }
                if (!precio || precio <= 0) {
                  toast.error("Ingresa un precio válido");
                  return;
                }
                addUniversalToCart(universalForm.nombre.trim(), universalForm.medida, cantidad, precio, Number(universalForm.costo));
                setShowUniversalModal(false);
              }}
            >
              Agregar al carrito
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 1. Overlay Bloqueante (Procesando) */}
      {processingOverlay && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center text-white animate-in fade-in duration-300">
          <div className="animate-spin h-16 w-16 border-4 border-white border-t-transparent rounded-full mb-6 shadow-[0_0_15px_rgba(255,255,255,0.5)]" />
          <h2 className="text-3xl font-black tracking-tight mb-2">Procesando cobro...</h2>
          <p className="text-lg opacity-80 font-medium">Por favor, no cierre esta ventana.</p>
        </div>
      )}

      <Dialog 
        open={showOpenShiftModal} 
        onOpenChange={(open) => {
          if (!open) {
            setShowOpenShiftModal(false);
            navigate('/dashboard');
          }
        }}
      >
        <DialogContent className="sm:max-w-3xl p-0 max-h-[90vh] flex flex-col">
          <div className="p-4 sm:p-6 pb-4 border-b border-[var(--border)] bg-[var(--bg)]/50 shrink-0">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3 text-xl sm:text-2xl font-black text-[var(--text-main)]">
                <div className="p-2 sm:p-2.5 bg-[var(--primary)]/10 rounded-xl sm:rounded-2xl text-[var(--primary)] shadow-sm">
                  <Unlock size={24} className="sm:w-7 sm:h-7" />
                </div>
                Apertura de Caja
              </DialogTitle>
              <DialogDescription className="text-sm sm:text-base font-medium opacity-80 mt-1">
                Selecciona la caja física e ingresa el efectivo inicial contando los billetes y monedas disponibles.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-4 sm:p-6 pt-4 space-y-4 sm:space-y-6 overflow-y-auto flex-1">
            <div className="bg-[var(--card)] p-5 rounded-2xl border border-[var(--border)] shadow-sm flex flex-col space-y-2">
              <label className="text-sm font-bold text-[var(--text-main)]">Caja a utilizar</label>
              <Select value={selectedRegisterId} onValueChange={setSelectedRegisterId}>
                <SelectTrigger className="w-full h-12 bg-[var(--bg)] border-[var(--border)] rounded-xl font-bold">
                  <SelectValue placeholder="Seleccione una caja..." />
                </SelectTrigger>
                <SelectContent>
                  {availableRegisters.map(reg => (
                    <SelectItem 
                      key={reg.id} 
                      value={reg.id.toString()}
                      disabled={reg.isOpen}
                    >
                      {reg.name} {reg.isOpen && <span className="text-[var(--text-sec)] text-xs ml-2">(Abierta por {reg.openedBy || 'otro usuario'})</span>}
                    </SelectItem>
                  ))}
                  {availableRegisters.length === 0 && (
                    <div className="p-2 text-sm text-[var(--text-sec)]">No hay cajas disponibles. Créalas en Finanzas y Cajas.</div>
                  )}
                </SelectContent>
              </Select>
              {(() => {
                const reg = availableRegisters.find(r => r.id.toString() === selectedRegisterId);
                if (!reg || reg.cashBalance === undefined) return null;
                const counted = calcBreakdownTotal(openBills, openCoins);
                const diff = counted - Number(reg.cashBalance);
                return (
                  <div className="text-xs text-[var(--text-sec)] space-y-1 pt-1">
                    <p>
                      Saldo de esta caja en Finanzas y Cajas: <span className="font-bold text-[var(--text-main)]">${Number(reg.cashBalance).toFixed(2)}</span>
                    </p>
                    {counted > 0 && Math.abs(diff) >= 0.01 && (
                      <p className="text-amber-600 font-semibold">
                        El fondo contado difiere en ${diff.toFixed(2)}; se registrará como ajuste de apertura en la caja.
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              {/* BILLETES */}
              <div className="bg-[var(--card)] p-5 rounded-2xl border border-[var(--border)] shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center gap-3 mb-5 border-b border-[var(--border)] pb-3">
                  <div className="p-1.5 bg-emerald-500/10 text-emerald-500 rounded-lg">
                    <DollarSign size={20} className="stroke-[2.5px]" />
                  </div>
                  <h3 className="font-bold text-lg text-[var(--text-main)]">Billetes</h3>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { key: 'd100', label: '$100', value: 100 },
                    { key: 'd50',  label: '$50',  value: 50  },
                    { key: 'd20',  label: '$20',  value: 20  },
                    { key: 'd10',  label: '$10',  value: 10  },
                    { key: 'd5',   label: '$5',   value: 5   },
                    { key: 'd1',   label: '$1',   value: 1   },
                  ].map(({ key, label, value }) => (
                    <div key={key} className="space-y-1.5 group">
                      <label className="text-xs font-bold text-[var(--text-sec)] tracking-wider">{label}</label>
                      <NumberInput
                        value={openBills[key as keyof BillsBreakdown]}
                        onValueChange={(val) =>
                          setOpenBills(prev => ({ ...prev, [key]: val ?? 0 }))
                        }
                        min={0}
                        max={500}
                        step={1}
                        placeholder="0"
                        className="font-bold text-lg group-focus-within:border-[var(--primary)] transition-colors h-11"
                      />
                      <p className="text-xs font-bold text-[var(--text-sec)] text-right">
                        = ${(openBills[key as keyof BillsBreakdown] * value).toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* MONEDAS */}
              <div className="bg-[var(--card)] p-5 rounded-2xl border border-[var(--border)] shadow-sm hover:shadow-md transition-shadow flex flex-col">
                <div className="flex items-center gap-3 mb-5 border-b border-[var(--border)] pb-3">
                  <div className="p-1.5 bg-amber-500/10 text-amber-500 rounded-lg">
                    <div className="w-5 h-5 rounded-full border-[2.5px] border-amber-500 flex items-center justify-center">
                      <div className="w-2 h-2 rounded-full bg-amber-500" />
                    </div>
                  </div>
                  <h3 className="font-bold text-lg text-[var(--text-main)]">Monedas</h3>
                </div>
                <div className="grid grid-cols-2 gap-4 flex-1 content-start">
                  {[
                    { key: 'c25', label: '$0.25', value: 0.25 },
                    { key: 'c10', label: '$0.10', value: 0.10 },
                    { key: 'c5',  label: '$0.05', value: 0.05 },
                    { key: 'c1',  label: '$0.01', value: 0.01 },
                  ].map(({ key, label, value }) => (
                    <div key={key} className="space-y-1.5 group">
                      <label className="text-xs font-bold text-[var(--text-sec)] tracking-wider">{label}</label>
                      <NumberInput
                        value={openCoins[key as keyof CoinsBreakdown]}
                        onValueChange={(val) =>
                          setOpenCoins(prev => ({ ...prev, [key]: val ?? 0 }))
                        }
                        min={0}
                        max={2000}
                        step={1}
                        placeholder="0"
                        className="font-bold text-lg group-focus-within:border-[var(--primary)] transition-colors h-11"
                      />
                      <p className="text-xs font-bold text-[var(--text-sec)] text-right">
                        = ${(openCoins[key as keyof CoinsBreakdown] * value).toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Total calculado y Observaciones */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-end mt-4">
              <div className="space-y-2 h-full flex flex-col justify-end">
                <label className="text-xs sm:text-sm font-bold text-[var(--text-sec)] uppercase tracking-widest">Observaciones (Opcional)</label>
                <Input
                  value={openNotes}
                  onChange={(e) => setOpenNotes(e.target.value)}
                  placeholder="Ej. Sencillo incompleto..."
                  className="h-12 sm:h-[72px] rounded-xl sm:rounded-2xl text-sm sm:text-base px-4"
                />
              </div>
              <div className="flex flex-col sm:flex-row justify-center sm:justify-between items-center rounded-xl sm:rounded-2xl border-2 border-[var(--primary)]/20 bg-[var(--primary)]/5 px-4 sm:px-6 py-3 sm:py-0 sm:h-[72px] shadow-inner gap-1 sm:gap-0">
                <span className="text-[10px] sm:text-sm font-bold text-[var(--primary)] uppercase tracking-widest opacity-80">Total Calculado</span>
                <span className="text-3xl sm:text-4xl font-black text-[var(--primary)] tracking-tight">
                  ${calcBreakdownTotal(openBills, openCoins).toFixed(4)}
                </span>
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 sm:p-6 border-t border-[var(--border)] bg-[var(--bg)]/50 flex flex-col-reverse sm:flex-row sm:justify-between w-full shrink-0 gap-3 sm:gap-0">
            <Button
              variant="ghost"
              onClick={() => {
                setShowOpenShiftModal(false);
                navigate('/dashboard');
              }}
              className="w-full sm:w-auto font-bold text-[var(--text-sec)] hover:bg-slate-100 h-12 px-8"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleOpenShift}
              disabled={
                loadingShift ||
                calcBreakdownTotal(openBills, openCoins) <= 0
              }
              className="w-full sm:w-auto text-lg h-12 px-12 shadow-lg shadow-[var(--primary)]/20"
            >
              {loadingShift ? "Abriendo..." : "Abrir Caja"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showCloseShiftModal} onOpenChange={(open) => !loadingShift && setShowCloseShiftModal(open)}>
        <DialogContent className="sm:max-w-4xl p-0 max-h-[90vh] flex flex-col">
          <div className="p-4 sm:p-6 pb-4 border-b border-[var(--border)] bg-[var(--bg)]/50 shrink-0">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3 text-xl sm:text-2xl font-black text-rose-500">
                <div className="p-2 sm:p-2.5 bg-rose-500/10 rounded-xl sm:rounded-2xl text-rose-500 shadow-sm">
                  <Lock size={24} className="sm:w-7 sm:h-7" />
                </div>
                Cierre de Caja
              </DialogTitle>
              <DialogDescription className="text-sm sm:text-base font-medium opacity-80 mt-1">
                Cuenta los billetes y monedas en la gaveta para cerrar tu turno.
              </DialogDescription>
            </DialogHeader>
          </div>

          {closeSummary ? (
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              <div className="p-4 sm:p-6 rounded-2xl border border-[var(--border)] bg-[var(--card)]/50 space-y-4">
                <div className="flex justify-between items-center text-base">
                  <span className="text-[var(--text-sec)] font-medium">Fondo Base (Apertura):</span>
                  <span className="font-bold text-xl text-[var(--text-main)]">${activeShift?.initialAmount ? Number(activeShift.initialAmount).toFixed(4) : "0.00"}</span>
                </div>
                {canCloseDirectly && (
                  <div className="flex justify-between items-center text-base">
                    <span className="text-[var(--text-sec)] font-medium">Monto Esperado (Base + Ventas):</span>
                    <span className="font-bold text-xl text-[var(--text-main)]">${closeSummary.expectedAmount.toFixed(4)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-base">
                  <span className="text-[var(--text-sec)] font-medium">Monto Contado (Real):</span>
                  <span className="font-bold text-xl text-[var(--text-main)]">${closeSummary.countedCash.toFixed(4)}</span>
                </div>
                {canCloseDirectly && (
                  <div className="pt-4 border-t border-[var(--border)] flex justify-between items-center">
                    <span className="font-bold text-lg text-[var(--text-main)]">Diferencia:</span>
                    <span className={cn("font-black text-3xl", closeSummary.difference < 0 ? "text-red-500" : "text-emerald-500")}>
                      {closeSummary.difference > 0 ? "+" : ""}${closeSummary.difference.toFixed(4)}
                    </span>
                  </div>
                )}
              </div>
              <DialogFooter className="pt-2 shrink-0">
                <Button
                  onClick={() => {
                    setShowCloseShiftModal(false);
                    setCloseSummary(null);
                    setCloseBills({ d100:0, d50:0, d20:0, d10:0, d5:0, d1:0 });
                    setCloseCoins({ c25:0, c10:0, c5:0, c1:0 });
                    setCloseNotes("");
                    setShowOpenShiftModal(true);
                  }}
                  className="w-full text-lg h-12"
                >
                  Entendido
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="p-4 sm:p-6 pt-4 space-y-4 sm:space-y-6 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {/* BILLETES */}
                <div className="bg-[var(--card)] p-5 rounded-2xl border border-[var(--border)] shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center gap-3 mb-5 border-b border-[var(--border)] pb-3">
                    <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
                      <DollarSign size={20} className="stroke-[2.5px]" />
                    </div>
                    <h3 className="font-bold text-lg text-[var(--text-main)]">Billetes</h3>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { key: 'd100', label: '$100', value: 100 },
                      { key: 'd50',  label: '$50',  value: 50  },
                      { key: 'd20',  label: '$20',  value: 20  },
                      { key: 'd10',  label: '$10',  value: 10  },
                      { key: 'd5',   label: '$5',   value: 5   },
                      { key: 'd1',   label: '$1',   value: 1   },
                    ].map(({ key, label, value }) => (
                      <div key={key} className="space-y-1.5 group">
                        <label className="text-xs font-bold text-[var(--text-sec)] tracking-wider">{label}</label>
                        <NumberInput
                          value={closeBills[key as keyof BillsBreakdown]}
                          onValueChange={(val) =>
                            setCloseBills(prev => ({ ...prev, [key]: val ?? 0 }))
                          }
                          min={0}
                          max={500}
                          step={1}
                          placeholder="0"
                          className="font-bold text-lg group-focus-within:border-[var(--primary)] transition-colors h-11"
                        />
                        <p className="text-xs font-bold text-[var(--text-sec)] text-right">
                          = ${(closeBills[key as keyof BillsBreakdown] * value).toFixed(2)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* MONEDAS Y OBSERVACIONES */}
                <div className="flex flex-col gap-6 h-full">
                  <div className="bg-[var(--card)] p-5 rounded-2xl border border-[var(--border)] shadow-sm hover:shadow-md transition-shadow flex flex-col">
                    <div className="flex items-center gap-3 mb-5 border-b border-[var(--border)] pb-3">
                      <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg">
                        <div className="w-5 h-5 rounded-full border-[2.5px] border-amber-500 flex items-center justify-center">
                          <div className="w-2 h-2 rounded-full bg-amber-500" />
                        </div>
                      </div>
                      <h3 className="font-bold text-lg text-[var(--text-main)]">Monedas</h3>
                    </div>
                    <div className="grid grid-cols-2 gap-4 flex-1 content-start">
                      {[
                        { key: 'c25', label: '$0.25', value: 0.25 },
                        { key: 'c10', label: '$0.10', value: 0.10 },
                        { key: 'c5',  label: '$0.05', value: 0.05 },
                        { key: 'c1',  label: '$0.01', value: 0.01 },
                      ].map(({ key, label, value }) => (
                        <div key={key} className="space-y-1.5 group">
                          <label className="text-xs font-bold text-[var(--text-sec)] tracking-wider">{label}</label>
                          <NumberInput
                            value={closeCoins[key as keyof CoinsBreakdown]}
                            onValueChange={(val) =>
                              setCloseCoins(prev => ({ ...prev, [key]: val ?? 0 }))
                            }
                            min={0}
                            max={2000}
                            step={1}
                            placeholder="0"
                            className="font-bold text-lg group-focus-within:border-[var(--primary)] transition-colors h-11"
                          />
                          <p className="text-xs font-bold text-[var(--text-sec)] text-right">
                            = ${(closeCoins[key as keyof CoinsBreakdown] * value).toFixed(2)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                  
                  {/* Observaciones (Movido bajo monedas) */}
                  <div className="space-y-2 flex-1 flex flex-col justify-end">
                    <label className="text-xs sm:text-sm font-bold text-[var(--text-sec)] uppercase tracking-widest">Observaciones (Opcional)</label>
                    <Input
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder="Ej. Billete roto..."
                      className="h-12 sm:h-16 rounded-xl sm:rounded-2xl text-sm sm:text-base px-4 bg-[var(--card)] border-[var(--border)] shadow-sm"
                    />
                  </div>
                  {canCloseDirectly && (
                    <div className="space-y-2">
                      <label className="text-xs sm:text-sm font-bold text-[var(--text-sec)] uppercase tracking-widest flex items-center gap-1.5">
                        <Vault size={14} /> Entregar a caja fuerte (Opcional)
                      </label>
                      <NumberInput
                        value={closeSafeDrop}
                        onValueChange={setCloseSafeDrop}
                        min={0}
                        placeholder="0.00"
                        className="h-12 rounded-xl bg-[var(--card)] border-[var(--border)] font-bold"
                      />
                      <p className="text-[11px] text-[var(--text-sec)]">
                        Parte del efectivo contado que se entrega a caja fuerte. Se crea un paquete y se imprime su ticket para firmar.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Resumen esperado y Total Contado a la par */}
              <div className="flex flex-col lg:flex-row gap-4 sm:gap-6 items-stretch w-full justify-end">
                {closeExpectedTotals && canCloseDirectly && (
                  <div className="flex-1 bg-blue-500/5 p-3 sm:p-4 rounded-2xl border border-blue-500/20 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4 shadow-sm text-center">
                    <div className="flex flex-col items-center justify-center bg-[var(--bg)]/50 sm:bg-transparent p-2 sm:p-0 rounded-lg sm:rounded-none">
                      <span className="text-[10px] sm:text-xs text-blue-500 font-bold uppercase tracking-widest mb-1 opacity-80">Fondo Base</span>
                      <span className="text-lg sm:text-xl font-black text-blue-600 dark:text-blue-400">${activeShift?.initialAmount ? Number(activeShift.initialAmount).toFixed(4) : "0.00"}</span>
                    </div>
                    <div className="flex flex-col items-center justify-center bg-[var(--bg)]/50 sm:bg-transparent p-2 sm:p-0 rounded-lg sm:rounded-none">
                      <span className="text-[10px] sm:text-xs text-blue-500 font-bold uppercase tracking-widest mb-1 opacity-80">Efectivo Esp.</span>
                      <span className="text-lg sm:text-xl font-black text-blue-600 dark:text-blue-400">${closeExpectedTotals.expectedAmount.toFixed(4)}</span>
                    </div>
                    <div className="flex flex-col items-center justify-center bg-[var(--bg)]/50 sm:bg-transparent p-2 sm:p-0 rounded-lg sm:rounded-none">
                      <span className="text-[10px] sm:text-xs text-blue-500 font-bold uppercase tracking-widest mb-1 opacity-80">Tarjeta</span>
                      <span className="text-lg sm:text-xl font-black text-blue-600 dark:text-blue-400">${closeExpectedTotals.expectedTarjeta.toFixed(4)}</span>
                    </div>
                    <div className="flex flex-col items-center justify-center bg-[var(--bg)]/50 sm:bg-transparent p-2 sm:p-0 rounded-lg sm:rounded-none">
                      <span className="text-[10px] sm:text-xs text-blue-500 font-bold uppercase tracking-widest mb-1 opacity-80">Transf.</span>
                      <span className="text-lg sm:text-xl font-black text-blue-600 dark:text-blue-400">${closeExpectedTotals.expectedTransferencia.toFixed(4)}</span>
                    </div>
                  </div>
                )}
                
                <div className="flex flex-col justify-center items-center rounded-2xl border-2 border-rose-500/20 bg-rose-500/5 px-6 py-4 shadow-inner min-w-[240px]">
                  <span className="text-[10px] sm:text-sm font-bold text-rose-500 uppercase tracking-widest opacity-80 mb-1">Total Contado</span>
                  <span className="text-3xl sm:text-4xl font-black text-rose-500 tracking-tight">
                    ${calcBreakdownTotal(closeBills, closeCoins).toFixed(4)}
                  </span>
                </div>
              </div>

              {/* Diferencia (Total Contado - Efectivo Esperado) */}
              {closeExpectedTotals && canCloseDirectly && (() => {
                const totalContado = calcBreakdownTotal(closeBills, closeCoins);
                const efectivoEsperado = closeExpectedTotals.expectedAmount;
                const diferencia = totalContado - efectivoEsperado;
                const isMatch = Math.abs(diferencia) < 0.005;
                const isSurplus = diferencia > 0.005;
                const statusLabel = isMatch ? "Efectivo Correcto" : isSurplus ? "Efectivo Sobrante" : "Efectivo Faltante";
                const statusClasses = isMatch
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500"
                  : isSurplus
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-500"
                  : "bg-red-500/10 border-red-500/30 text-red-500";
                const diffTextClass = isMatch ? "text-emerald-500" : isSurplus ? "text-amber-500" : "text-red-500";

                return (
                  <div className="bg-[var(--card)] p-4 sm:p-5 rounded-2xl border border-[var(--border)] shadow-sm space-y-3">
                    <div className="flex justify-between items-center text-sm sm:text-base">
                      <span className="text-[var(--text-sec)] font-medium">Total Contado:</span>
                      <span className="font-bold text-lg text-[var(--text-main)]">${totalContado.toFixed(4)}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm sm:text-base">
                      <span className="text-[var(--text-sec)] font-medium">Efectivo Esperado:</span>
                      <span className="font-bold text-lg text-[var(--text-main)]">${efectivoEsperado.toFixed(4)}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm sm:text-base pt-3 border-t border-[var(--border)]">
                      <span className="font-bold text-[var(--text-main)]">Diferencia:</span>
                      <span className={cn("font-black text-xl", diffTextClass)}>
                        {diferencia > 0 ? "+" : ""}${diferencia.toFixed(4)}
                      </span>
                    </div>
                    <div className={cn("flex items-center justify-center rounded-xl border-2 py-2.5 font-black uppercase tracking-widest text-sm sm:text-base", statusClasses)}>
                      {statusLabel}
                    </div>
                  </div>
                );
              })()}

              <DialogFooter className="mt-4 sm:mt-6 p-4 sm:p-6 pt-0 bg-[var(--bg)]/50 flex flex-col sm:flex-row gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setShowCloseShiftModal(false)}
                    className="w-full sm:w-auto font-bold text-[var(--text-sec)] hover:bg-slate-100 h-12 px-8"
                  >
                    Cancelar
                  </Button>
                  <Button
                    onClick={canCloseDirectly ? handleCloseShift : handleRequestClose}
                    disabled={loadingShift || calcBreakdownTotal(closeBills, closeCoins) <= 0}
                    variant="destructive"
                    className="w-full sm:w-auto text-lg h-12 px-12 shadow-lg shadow-rose-500/20"
                  >
                    {loadingShift ? "Procesando..." : (canCloseDirectly ? "Confirmar Cierre" : "Enviar Solicitud")}
                  </Button>
                </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Transferencia a Caja Fuerte */}
      <Dialog open={showTransferSafeModal} onOpenChange={setShowTransferSafeModal}>
        <DialogContent className="sm:max-w-2xl p-0 max-h-[90vh] flex flex-col">
          <div className="p-4 sm:p-6 pb-4 border-b border-[var(--border)] bg-[var(--bg)]/50 shrink-0">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3 text-xl sm:text-2xl font-black text-emerald-600">
                <div className="p-2 sm:p-2.5 bg-emerald-50 rounded-xl sm:rounded-2xl text-emerald-600 shadow-sm">
                  <DollarSign size={24} className="sm:w-7 sm:h-7" />
                </div>
                Transferencia a Caja Fuerte
              </DialogTitle>
              <DialogDescription className="text-sm sm:text-base font-medium opacity-80 mt-1">
                Ingresa el desglose del dinero que vas a transferir a la caja fuerte. Solo se imprimirá un ticket.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              <div className="bg-[var(--card)] p-5 rounded-2xl border border-[var(--border)] shadow-sm">
                <div className="flex items-center gap-3 mb-5 border-b border-[var(--border)] pb-3">
                  <h3 className="font-bold text-lg">Billetes</h3>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { key: 'd100', label: '$100', value: 100 },
                    { key: 'd50',  label: '$50',  value: 50  },
                    { key: 'd20',  label: '$20',  value: 20  },
                    { key: 'd10',  label: '$10',  value: 10  },
                    { key: 'd5',   label: '$5',   value: 5   },
                    { key: 'd1',   label: '$1',   value: 1   },
                  ].map(({ key, label, value }) => (
                    <div key={key} className="space-y-1.5">
                      <label className="text-xs font-bold text-[var(--text-sec)]">{label}</label>
                      <NumberInput
                        value={transferBills[key as keyof BillsBreakdown]}
                        onValueChange={(val) => setTransferBills(prev => ({ ...prev, [key]: val ?? 0 }))}
                        min={0} max={500} step={1} placeholder="0" className="h-11"
                      />
                      <p className="text-xs font-bold text-[var(--text-sec)] text-right">
                        = ${(transferBills[key as keyof BillsBreakdown] * value).toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-[var(--card)] p-5 rounded-2xl border border-[var(--border)] shadow-sm">
                <div className="flex items-center gap-3 mb-5 border-b border-[var(--border)] pb-3">
                  <h3 className="font-bold text-lg">Monedas</h3>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { key: 'c25', label: '$0.25', value: 0.25 },
                    { key: 'c10', label: '$0.10', value: 0.10 },
                    { key: 'c5',  label: '$0.05', value: 0.05 },
                    { key: 'c1',  label: '$0.01', value: 0.01 },
                  ].map(({ key, label, value }) => (
                    <div key={key} className="space-y-1.5">
                      <label className="text-xs font-bold text-[var(--text-sec)]">{label}</label>
                      <NumberInput
                        value={transferCoins[key as keyof CoinsBreakdown]}
                        onValueChange={(val) => setTransferCoins(prev => ({ ...prev, [key]: val ?? 0 }))}
                        min={0} max={2000} step={1} placeholder="0" className="h-11"
                      />
                      <p className="text-xs font-bold text-[var(--text-sec)] text-right">
                        = ${(transferCoins[key as keyof CoinsBreakdown] * value).toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-between items-center rounded-xl border-2 border-emerald-500/20 bg-emerald-50 px-6 h-[72px] shadow-inner mt-4">
              <span className="text-sm font-bold text-emerald-600 uppercase tracking-widest">Total a Transferir</span>
              <span className="text-4xl font-black text-emerald-600 tracking-tight">
                ${calcBreakdownTotal(transferBills, transferCoins).toFixed(4)}
              </span>
            </div>
          </div>
          <DialogFooter className="p-4 sm:p-6 border-t border-[var(--border)] bg-[var(--bg)]/50 shrink-0">
            <Button variant="ghost" onClick={() => setShowTransferSafeModal(false)} className="w-full sm:w-auto h-12 px-8 font-bold">Cancelar</Button>
            <Button
              onClick={printSafeTransferTicket}
              disabled={calcBreakdownTotal(transferBills, transferCoins) <= 0}
              className="w-full sm:w-auto h-12 px-8 bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg"
            >
              <Printer size={18} className="mr-2" /> Imprimir Ticket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Cotización */}
      <Dialog open={showQuoteModal} onOpenChange={(o) => o ? setShowQuoteModal(true) : confirmExit(() => setShowQuoteModal(false))}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Save className="text-[var(--primary)]" />
              Guardar Cotización
            </DialogTitle>
            <DialogDescription>
              Esta acción no descontará inventario y generará un documento válido por los días especificados.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Validez (Días)</label>
              <NumberInput
                value={quoteValidDays}
                onValueChange={(val) => setQuoteValidDays(val === undefined ? "" : val)}
                placeholder="Ej. 15"
                className="text-lg font-bold"
              />
            </div>
            {selectedCustomer && (
              <div className="p-3 bg-blue-50 text-blue-700 rounded-lg text-sm flex items-center gap-2">
                <User size={16} /> A nombre de: <b>{selectedCustomer.name}</b>
              </div>
            )}
            {!selectedCustomer && (
              <div className="p-3 bg-amber-50 text-amber-700 rounded-lg text-sm flex items-center gap-2">
                <AlertTriangle size={16} /> Cotización a Consumidor Final
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmExit(() => setShowQuoteModal(false))}>Cancelar</Button>
            <Button
              ref={quoteBtnRef}
              onClick={() => {
                if (!isQuoteSubmittingGlobal) handleSaveQuote();
              }}
              disabled={loading || quoteValidDays === ""}
              className="gap-2"
            >
              Confirmar y Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Alerta de Error de Checkout (Ej: Crédito) */}
      <Dialog open={!!checkoutErrorAlert} onOpenChange={(open) => !open && setCheckoutErrorAlert(null)}>
        <DialogContent className="sm:max-w-[425px] border-none bg-rose-500 text-white shadow-2xl">
          <div className="flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center animate-pulse">
              <AlertTriangle size={40} className="text-white" />
            </div>
            <DialogTitle className="text-2xl font-black uppercase tracking-tight text-white">
              Venta Denegada
            </DialogTitle>
            <DialogDescription className="text-white/90 font-bold text-sm">
              {checkoutErrorAlert}
            </DialogDescription>
            <div className="pt-4 w-full">
              <Button
                onClick={() => setCheckoutErrorAlert(null)}
                className="w-full bg-white text-rose-600 hover:bg-white/90 font-black uppercase tracking-widest h-12 rounded-xl"
              >
                Entendido, cambiar método
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Advertencia Producto Sin Existencia */}
      <Dialog
        open={!!zeroStockWarning}
        onOpenChange={(open) => {
          if (!open) setZeroStockWarning(null);
        }}
      >
        <DialogContent className="sm:max-w-[440px] p-6 bg-[var(--card)] border border-[var(--border)] text-[var(--text-main)] shadow-xl">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 bg-amber-500/15 text-amber-500 rounded-full flex items-center justify-center">
              <AlertTriangle size={34} />
            </div>
            <div className="space-y-1">
              <DialogTitle className="text-xl font-black text-[var(--text-main)]">
                Producto sin existencia
              </DialogTitle>
              <DialogDescription className="text-sm font-medium text-[var(--text-sec)]">
                Este producto no tiene existencia disponible. ¿Está seguro de que desea agregarlo a la venta?
              </DialogDescription>
            </div>

            {zeroStockWarning && (
              <div className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-xl p-3 text-left space-y-1">
                <p className="font-bold text-sm text-[var(--text-main)] line-clamp-2">
                  {zeroStockWarning.product.name}
                </p>
                <div className="flex items-center justify-between text-xs text-[var(--text-sec)]">
                  <span>Código: <strong className="text-[var(--text-main)]">{zeroStockWarning.product.internalCode}</strong></span>
                  <span>Stock actual: <strong className="text-red-500 font-bold">{zeroStockWarning.product.stock} {zeroStockWarning.product.unit}</strong></span>
                </div>
              </div>
            )}

            {/* Opciones de Existencia en 0 vs Negativo */}
            <div className="w-full text-left space-y-2 pt-1">
              <Label className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider block">
                ¿Desea dejar la existencia en 0 o permitir existencia negativa?
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSaleAllowNegativeStock(false)}
                  className={cn(
                    "p-3 rounded-xl border text-left text-xs transition-all flex flex-col gap-1 cursor-pointer",
                    (saleAllowNegativeStock === false || (saleAllowNegativeStock === null && !sysConfig?.allowNegativeStock))
                      ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--text-main)] font-bold shadow-sm ring-1 ring-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-sec)] hover:border-[var(--primary)]/40"
                  )}
                >
                  <span className="font-bold flex items-center gap-1.5 text-xs text-[var(--text-main)]">
                    <span className={cn("size-2 rounded-full", (saleAllowNegativeStock === false || (saleAllowNegativeStock === null && !sysConfig?.allowNegativeStock)) ? "bg-[var(--primary)]" : "bg-zinc-400")} />
                    Dejar en 0
                  </span>
                  <span className="text-[10px] text-[var(--text-sec)] font-normal">
                    La existencia no bajará de 0 tras vender.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSaleAllowNegativeStock(true)}
                  className={cn(
                    "p-3 rounded-xl border text-left text-xs transition-all flex flex-col gap-1 cursor-pointer",
                    (saleAllowNegativeStock === true || (saleAllowNegativeStock === null && sysConfig?.allowNegativeStock))
                      ? "border-amber-500 bg-amber-500/10 text-[var(--text-main)] font-bold shadow-sm ring-1 ring-amber-500"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-sec)] hover:border-amber-400"
                  )}
                >
                  <span className="font-bold flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                    <span className={cn("size-2 rounded-full", (saleAllowNegativeStock === true || (saleAllowNegativeStock === null && sysConfig?.allowNegativeStock)) ? "bg-amber-500" : "bg-zinc-400")} />
                    Permitir negativo
                  </span>
                  <span className="text-[10px] text-[var(--text-sec)] font-normal">
                    Refleja saldo negativo (ej. -1) para reponer.
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 h-11 font-bold"
                onClick={() => setZeroStockWarning(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="flex-1 h-11 font-black bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary)]/90"
                onClick={() => {
                  if (zeroStockWarning) {
                    addToCart(
                      zeroStockWarning.product,
                      zeroStockWarning.unitType,
                      zeroStockWarning.unitFactor,
                      zeroStockWarning.unitPrice,
                      true
                    );
                    setZeroStockWarning(null);
                  }
                }}
              >
                Agregar a la venta
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de Cobro Mixto */}
      <Dialog open={showMixedPaymentModal} onOpenChange={(o) => o ? setShowMixedPaymentModal(true) : confirmExit(() => setShowMixedPaymentModal(false))}>
        <DialogContent className="sm:max-w-[620px] w-full max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black flex items-center gap-2">
              <DollarSign className="text-[var(--primary)]" size={28} />
              Confirmar Cobro
            </DialogTitle>
            <DialogDescription>
              Verifique o divida el pago en múltiples métodos.
            </DialogDescription>
          </DialogHeader>
          
          <div className="py-4 space-y-4">
            {hasZeroStockItems && (
              <div className="p-3.5 rounded-xl border border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300 space-y-2.5 animate-in fade-in overflow-hidden w-full">
                <div className="flex items-start gap-2.5">
                  <div className="size-8 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <AlertTriangle size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-black text-xs uppercase tracking-wide text-amber-900 dark:text-amber-200">
                      ⚠️ ADVERTENCIA: VENTA SIN EXISTENCIA EN INVENTARIO
                    </h4>
                    <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300 mt-0.5 leading-snug">
                      Esta venta contiene productos que <strong>no tienen stock disponible</strong>. Esta no es una venta normal y quedará registrada en Kardex y en la bitácora de auditoría.
                    </p>
                  </div>
                </div>

                <div className="bg-[var(--card)] rounded-lg p-2.5 border border-amber-500/30 space-y-1.5 w-full overflow-hidden">
                  <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">
                    Productos sin existencia en este cobro:
                  </span>
                  {zeroStockItems.map((item) => {
                    const usedStock = item.selections.reduce((sum, s) => sum + s.quantity * s.unitFactor, 0);
                    return (
                      <div key={item.id} className="flex justify-between items-center text-xs gap-2 py-0.5">
                        <span className="font-bold text-[var(--text-main)] truncate min-w-0 flex-1">{item.name}</span>
                        <div className="text-right shrink-0 whitespace-nowrap">
                          <span className="text-red-500 font-bold">Stock: {item.stock}</span>
                          <span className="text-[var(--text-sec)]"> → Vendiendo: <strong>{usedStock} {item.unit}</strong></span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-amber-500/20">
                  <span className="font-semibold text-amber-900 dark:text-amber-200">Impacto en inventario:</span>
                  <Badge variant="outline" className="border-amber-500/40 bg-amber-500/20 text-amber-800 dark:text-amber-200 font-bold text-[10px] whitespace-normal text-right">
                    {saleAllowNegativeStock ? "Permitirá existencia negativa (saldo pendiente)" : "La existencia permanecerá en 0"}
                  </Badge>
                </div>
              </div>
            )}

            <div className="flex justify-between items-center p-4 bg-[var(--card)] border border-[var(--border)] rounded-xl">
              <span className="text-lg font-bold text-[var(--text-sec)]">Total a Cobrar</span>
              <span className="text-3xl font-black text-[var(--text-main)]">${total.toFixed(4)}</span>
            </div>

            <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar">
              {payments.map((payment, index) => (
                <div key={index} className="flex flex-col gap-2 p-3 bg-[var(--bg)] border border-[var(--border)] rounded-xl">
                  <div className="flex justify-between items-center">
                    <Select
                      value={payment.paymentMethod}
                      onValueChange={(val: any) => {
                        const newPayments = [...payments];
                        newPayments[index].paymentMethod = val;
                        setPayments(newPayments);
                      }}
                    >
                      <SelectTrigger className="w-[160px] h-9 text-xs font-bold bg-[var(--card)]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["EFECTIVO", "TARJETA", "TRANSFERENCIA", "CREDITO"]
                          .filter(method => {
                            if (method === "CREDITO" && sysConfig?.allowCreditSales === false) return false;
                            if (!branchPaymentConfig) return true;
                            if (method === "EFECTIVO" && !branchPaymentConfig.acceptsCash) return false;
                            if (method === "TARJETA" && !branchPaymentConfig.acceptsCard) return false;
                            if (method === "TRANSFERENCIA" && !branchPaymentConfig.acceptsTransfer) return false;
                            if (method === "CREDITO" && !branchPaymentConfig.acceptsCredit) return false;
                            return true;
                          })
                          .map(m => (
                            <SelectItem key={m} value={m}>{m}</SelectItem>
                          ))
                        }
                      </SelectContent>
                    </Select>

                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs font-black text-[var(--primary)]">$</span>
                        <NumberInput
                          value={payment.amount}
                          onValueChange={(val) => {
                            const newPayments = [...payments];
                            newPayments[index].amount = val || 0;
                            setPayments(newPayments);
                          }}
                          min={0}
                          step={0.01}
                          hideControls={true}
                          className="w-28 h-9 pl-5 pr-3 text-right font-black text-[var(--primary)] text-lg [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus-visible:ring-0"
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-rose-500 hover:bg-rose-100 shrink-0"
                        onClick={() => {
                          if (payments.length > 1) {
                            setPayments(payments.filter((_, i) => i !== index));
                          }
                        }}
                        disabled={payments.length === 1}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </div>
                  {(payment.paymentMethod === 'TARJETA' || payment.paymentMethod === 'TRANSFERENCIA') && (
                    <Input
                      placeholder="N° Referencia / Voucher (Opcional)"
                      value={payment.reference || ''}
                      onChange={(e) => {
                        const newPayments = [...payments];
                        newPayments[index].reference = e.target.value;
                        setPayments(newPayments);
                      }}
                      className="h-8 text-xs bg-[var(--card)]"
                    />
                  )}
                  {payment.paymentMethod === 'TRANSFERENCIA' && (
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={`transfer-receipt-${index}`}
                        className={cn(
                          "flex items-center gap-2 cursor-pointer border border-dashed rounded-lg px-3 py-2 text-xs transition-colors",
                          uploadingReceipt[index]
                            ? "border-[var(--primary)]/50 bg-[var(--primary)]/5 text-[var(--primary)]"
                            : payment.transferReceiptUrl
                            ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                            : "border-[var(--border)] bg-[var(--card)] text-[var(--text-sec)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
                        )}
                      >
                        {uploadingReceipt[index] ? (
                          <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--primary)] border-t-transparent" />
                        ) : payment.transferReceiptUrl ? (
                          <ImageIcon size={14} className="shrink-0" />
                        ) : (
                          <Upload size={14} className="shrink-0" />
                        )}
                        <span className="truncate">
                          {uploadingReceipt[index]
                            ? "Subiendo comprobante..."
                            : payment.transferReceiptUrl
                            ? "Comprobante subido — clic para cambiar"
                            : "Subir foto del comprobante (Opcional)"}
                        </span>
                        <input
                          id={`transfer-receipt-${index}`}
                          type="file"
                          accept="image/jpg,image/jpeg,image/png,application/pdf"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingReceipt(prev => ({ ...prev, [index]: true }));
                            try {
                              const { url } = await uploadsService.uploadReceipt(file);
                              const newPayments = [...payments];
                              newPayments[index].transferReceiptUrl = url;
                              setPayments(newPayments);
                            } catch {
                              toast.error("Error al subir el comprobante de transferencia");
                            } finally {
                              setUploadingReceipt(prev => ({ ...prev, [index]: false }));
                            }
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <Button
              variant="outline"
              className="w-full h-10 border-dashed border-[var(--primary)]/50 text-[var(--primary)] hover:bg-[var(--primary)]/10"
              onClick={() => {
                const currentSum = payments.reduce((sum, p) => sum + p.amount, 0);
                const diff = total - currentSum;
                setPayments([...payments, { paymentMethod: 'EFECTIVO', amount: diff > 0 ? diff : 0 }]);
              }}
            >
              <Plus size={16} className="mr-2" /> Agregar otro método de pago
            </Button>
          </div>

          <DialogFooter className="flex-col gap-3 pt-4 border-t border-[var(--border)]">
            {checkoutPaymentSummary.changeDue > 0 ? (
              <div className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-1">
                <div className="flex items-center justify-between text-xs text-[var(--text-sec)]">
                  <span>Total: <strong className="text-[var(--text-main)]">${total.toFixed(2)}</strong></span>
                  <span>Efectivo recibido: <strong className="text-[var(--text-main)]">${checkoutPaymentSummary.cashEntered.toFixed(2)}</strong></span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-emerald-500/20">
                  <span className="text-sm font-black uppercase text-emerald-700 dark:text-emerald-400">VUELTO:</span>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    ${checkoutPaymentSummary.changeDue.toFixed(2)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="w-full flex justify-between items-center">
                {checkoutPaymentSummary.shortfall > 0.01 ? (
                  <>
                    <span className="text-sm font-bold text-rose-500">Falta por cubrir:</span>
                    <span className="text-lg font-black text-rose-500">
                      ${checkoutPaymentSummary.shortfall.toFixed(2)}
                    </span>
                  </>
                ) : checkoutPaymentSummary.excessNonCash > 0.01 ? (
                  <>
                    <span className="text-xs font-bold text-rose-500">Excede el total (solo efectivo da vuelto):</span>
                    <span className="text-lg font-black text-rose-500">
                      +${checkoutPaymentSummary.excessNonCash.toFixed(2)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-sm font-bold text-[var(--text-sec)]">Saldo pendiente:</span>
                    <span className="text-lg font-black text-emerald-500">$0.00</span>
                  </>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 w-full">
              <Button variant="ghost" onClick={() => confirmExit(() => setShowMixedPaymentModal(false))} className="flex-1 sm:flex-none">
                Cancelar
              </Button>
              <Button
                onClick={() => {
                  if (!isCheckoutSubmittingGlobal) {
                    if (hasZeroStockItems) {
                      setShowCheckoutZeroStockWarning(true);
                    } else {
                      processSale();
                    }
                  }
                }}
                disabled={loading || !checkoutPaymentSummary.canConfirm}
                className={cn(
                  "flex-1 sm:flex-none text-white font-bold",
                  hasZeroStockItems ? "bg-amber-600 hover:bg-amber-700" : "bg-[var(--primary)]"
                )}
              >
                {loading ? <RefreshCcw className="animate-spin size-4 mr-2" /> : (hasZeroStockItems ? "⚠️ Confirmar Venta Sin Stock" : "Confirmar Venta")}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Advertencia Explícita antes de Cobrar Sin Stock */}
      <Dialog
        open={showCheckoutZeroStockWarning}
        onOpenChange={(open) => setShowCheckoutZeroStockWarning(open)}
      >
        <DialogContent className="sm:max-w-[540px] w-full p-6 bg-[var(--card)] border border-amber-500/50 shadow-2xl">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="size-16 rounded-full bg-amber-500/15 text-amber-500 flex items-center justify-center animate-pulse">
              <AlertTriangle size={36} />
            </div>

            <div className="space-y-1.5">
              <DialogTitle className="text-xl font-black text-[var(--text-main)]">
                ⚠️ Advertencia: Cobro Sin Existencia
              </DialogTitle>
              <DialogDescription className="text-xs font-medium text-[var(--text-sec)]">
                Atención: Está a punto de cobrar productos que <strong>NO tienen existencia disponible</strong> en la sucursal. Esta no es una venta normal.
              </DialogDescription>
            </div>

            <div className="w-full bg-[var(--bg)] border border-amber-500/30 rounded-xl p-3 text-left space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Productos afectados en este cobro:
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 custom-scrollbar">
                {zeroStockItems.map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-xs p-2 rounded bg-[var(--card)] border border-[var(--border)]">
                    <div>
                      <p className="font-bold text-[var(--text-main)] leading-tight">{item.name}</p>
                      <p className="text-[10px] text-[var(--text-sec)]">Código: {item.internalCode}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-red-500 font-bold text-[11px]">Stock actual: {item.stock} {item.unit}</p>
                      <p className="text-xs text-[var(--text-main)] font-black">
                        Vendiendo: {item.selections.reduce((sum, s) => sum + s.quantity * s.unitFactor, 0)} {item.unit}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[var(--border)] text-xs flex justify-between items-center">
                <span className="text-[var(--text-sec)] font-medium">Registro de inventario:</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">
                  {saleAllowNegativeStock ? "Permitirá saldo negativo (-X)" : "Permanecerá en 0"}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 font-medium text-left w-full">
              ⚠️ Esta operación quedará asentada permanentemente en el <strong>Kardex</strong> y en la <strong>Bitácora de Auditoría</strong> con la hora, sucursal y su usuario.
            </div>

            <div className="flex items-center gap-3 w-full pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 h-11 font-bold"
                onClick={() => setShowCheckoutZeroStockWarning(false)}
              >
                Volver y revisar
              </Button>
              <Button
                type="button"
                className="flex-1 h-11 font-black bg-amber-600 hover:bg-amber-700 text-white"
                onClick={() => {
                  setShowCheckoutZeroStockWarning(false);
                  processSale();
                }}
              >
                Entendido, Procesar Cobro
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {/* Modal: Confirmar Pre-Venta (Ticket) */}
      <Dialog open={showPreSaleModal} onOpenChange={(o) => o ? setShowPreSaleModal(true) : confirmExit(() => setShowPreSaleModal(false))}>
        <DialogContent className="sm:max-w-md p-0">
          <div className="p-5 border-b border-[var(--border)]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg font-black text-amber-600">
                <FileText size={20} /> Preparar Ticket de Pre-Venta
              </DialogTitle>
              <DialogDescription className="text-sm text-[var(--text-sec)]">
                El ticket se entrega en caja. La cajera cobra y confirma el pago.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-5 space-y-4">
            <div className="bg-[var(--bg)] rounded-xl border border-[var(--border)] p-3 space-y-1 max-h-40 overflow-y-auto">
              {cart.map((item) =>
                item.selections.map((s) => (
                  <div key={s.id} className="flex justify-between text-sm">
                    <span className="text-[var(--text-main)] font-medium">{item.name} <span className="text-[var(--text-sec)]">x{s.quantity}</span></span>
                    <span className="font-bold">${(s.quantity * s.price).toFixed(2)}</span>
                  </div>
                ))
              )}
            </div>
            <div className="flex justify-between font-black text-base border-t border-[var(--border)] pt-3">
              <span>TOTAL:</span><span>${total.toFixed(2)}</span>
            </div>
            {selectedCustomer && (
              <div className="text-sm text-[var(--text-sec)]">
                <span className="font-bold">Cliente:</span> {selectedCustomer.name}
              </div>
            )}
            <div>
              <label className="text-xs font-bold text-[var(--text-sec)] uppercase block mb-1">Descripción / Nota (opcional)</label>
              <textarea
                value={preSaleDescription}
                onChange={(e) => setPreSaleDescription(e.target.value)}
                placeholder="Ej: Entregar en bodega, urgente, pedido especial..."
                rows={2}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            {hasZeroStockItems && (
              <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                <label className="text-xs font-bold text-[var(--text-sec)] uppercase block">
                  Existencia para productos sin stock disponible:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSaleAllowNegativeStock(false)}
                    className={cn(
                      "p-2.5 rounded-xl border text-left text-xs transition-all flex flex-col gap-0.5 cursor-pointer",
                      (saleAllowNegativeStock === false || (saleAllowNegativeStock === null && !sysConfig?.allowNegativeStock))
                        ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold ring-1 ring-emerald-600"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-sec)] hover:border-emerald-400"
                    )}
                  >
                    <span className="font-bold">Dejar en 0</span>
                    <span className="text-[10px] opacity-75">No bajará de 0</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSaleAllowNegativeStock(true)}
                    className={cn(
                      "p-2.5 rounded-xl border text-left text-xs transition-all flex flex-col gap-0.5 cursor-pointer",
                      (saleAllowNegativeStock === true || (saleAllowNegativeStock === null && sysConfig?.allowNegativeStock))
                        ? "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold ring-1 ring-amber-500"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-sec)] hover:border-amber-400"
                    )}
                  >
                    <span className="font-bold text-amber-600 dark:text-amber-400">Permitir negativo</span>
                    <span className="text-[10px] opacity-75">Reflejar faltante (-X)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="p-5 border-t border-[var(--border)] flex gap-2">
            <Button variant="ghost" onClick={() => confirmExit(() => setShowPreSaleModal(false))} className="flex-1">
              Cancelar
            </Button>
            <Button
              onClick={handlePreSale}
              disabled={preSaleLoading || cart.length === 0}
              className="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-black"
            >
              {preSaleLoading
                ? <div className="animate-spin size-4 border-2 border-white border-t-transparent rounded-full" />
                : <><FileText className="mr-2 size-4" /> Generar Ticket</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Ticket Creado — opción de imprimir */}
      <Dialog open={!!createdTicket} onOpenChange={(open) => { if (!open) setCreatedTicket(null); }}>
        <DialogContent className="sm:max-w-sm p-0">
          <div className="p-5 text-center space-y-3">
            <div className="mx-auto w-14 h-14 bg-amber-100 rounded-full flex items-center justify-center">
              <CheckCircle2 size={32} className="text-amber-600" />
            </div>
            <h2 className="text-xl font-black text-[var(--text-main)]">Ticket Generado</h2>
            <p className="text-3xl font-black text-amber-600">{createdTicket?.ticketNumber}</p>
            <p className="text-sm text-[var(--text-sec)]">Entrega este ticket al cliente para que lo presente en caja.</p>
            <div className="bg-[var(--bg)] rounded-xl border border-[var(--border)] p-3 text-left space-y-1">
              {createdTicket?.items?.map((item: any) => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span>{item.customName || item.product?.name} x{Number(item.quantity)}</span>
                  <span className="font-bold">${Number(item.totalPrice).toFixed(2)}</span>
                </div>
              ))}
              <div className="border-t border-[var(--border)] pt-2 flex justify-between font-black">
                <span>Total</span><span>${Number(createdTicket?.totalAmount).toFixed(2)}</span>
              </div>
            </div>
          </div>
          <DialogFooter className="p-4 border-t border-[var(--border)] flex gap-2">
            <Button variant="ghost" onClick={() => setCreatedTicket(null)} className="flex-1">Cerrar</Button>
            <Button
              onClick={() => { if (createdTicket) printTicket(createdTicket); }}
              className="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-black"
            >
              <Printer className="mr-2 size-4" /> Imprimir Ticket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SafeTransferDialog
        open={safeTransferOpen}
        onOpenChange={setSafeTransferOpen}
        registerName={activeShift?.cashRegister?.name}
        sysConfig={sysConfig}
      />

      <UnsavedChangesDialog open={exitDialogOpen} onConfirm={confirmDiscard} onCancel={cancelDiscard} />

      <ProductTechnicalSheetModal
        product={technicalSheetProduct}
        open={technicalSheetOpen}
        onOpenChange={setTechnicalSheetOpen}
      />

      <PostSaleQuickBar
        sale={recentCompletedSale}
        onDismiss={() => setRecentCompletedSale(null)}
        onEmitDte={async (saleId, kind) => {
          try {
            await emitSaleDte(saleId, kind as any);
            toast.success("DTE emitido exitosamente hacia Hacienda");
          } catch (err: any) {
            toast.error(err.message || "Error al emitir DTE en Hacienda");
            throw err;
          }
        }}
      />
    </div>
  );
}








