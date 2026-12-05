import React, { useState, useEffect, useMemo } from "react";
import {
  Package,
  Search,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  ArrowLeftRight,
  ClipboardList,
  ChevronDown,
  Store,
  Trash2,
  PackagePlus,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  CalendarClock,
  Pencil,
  Check,
  X,
  History,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import { apiRequest } from "../config/api";
import { formatSmartInventory } from "../utils/inventory";
import { Lot } from "../services/purchases.service";
import { ProductSalesHistoryDialog } from "../components/products/ProductSalesHistoryDialog";

import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { cn } from "../components/ui/utils";
import { Button } from "../components/ui/button";
import { StateCards } from "../components/ui/state-cards";
import { SmartFilter, FilterConfig } from "../components/ui/smart-filter";
import { PaginationBar } from "../components/ui/pagination";

import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "../components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Card } from "../components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "../components/ui/unsaved-changes-dialog";

// ── Types ──────────────────────────────────────────────────────────────────────
interface ProductPrice {
  priceType: string;
  branchId: number | null;
  price: string | number;
}

interface Category {
  id: number;
  name: string;
}

interface ProductBrand {
  id: number;
  name: string;
}

interface Product {
  id: number;
  name: string;
  internalCode?: string;
  barcode?: string;
  prices?: ProductPrice[];
  category?: { id?: number; name: string };
  brand?: { id: number; name: string } | null;
  brandId?: number | null;
  unit: string;
  units?: { unit: string; factor: number }[];
}

function getPublicPrice(product: Product): number {
  if (product.prices && product.prices.length > 0) {
    const pub = product.prices.find((p) => p.priceType === "PUBLICO");
    return Number(pub ? pub.price : product.prices[0].price);
  }
  return 0;
}

interface InventoryItem {
  id: number;
  productId: number;
  branchId: number;
  quantity: string | number;
  minStock: string | number;
  product: Product;
}

interface Branch {
  id: number;
  name: string;
}

// ── Component ──────────────────────────────────────────────────────────────────
import { Catalog } from './Catalog';
import { CategoriesManager } from './CategoriesManager';
import { SubcategoriesManager } from './SubcategoriesManager';
import { TagsManager } from './TagsManager';
import { BrandsManager } from './BrandsManager';
import { CombosPanel } from '../components/catalog/CombosPanel';
import { Tag, ListTree, Hash, Award, Layers } from "lucide-react";

export function Inventory() {
  const { user } = useAuth();
  const canManageCombos = !!user && (
    (user.roleId !== undefined && user.roleId <= 3) ||
    ['PROPIETARIO', 'ADMINISTRADOR', 'SUPERVISOR'].includes(user.role?.toUpperCase() || '')
  );
  const [activeTab, setActiveTab] = useState<'inventario' | 'catalogo' | 'combos' | 'categorias' | 'subcategorias' | 'marcas' | 'etiquetas' | 'vencidos'>('inventario');

  return (
    <div className="flex flex-col gap-6 h-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-[var(--text-main)]">
            Inventario y Catálogo
          </h1>
          <p className="text-[var(--text-sec)]">
            Manejo de existencias físicas, catálogo y ofertas / combos virtuales
          </p>
        </div>
        {canManageCombos && activeTab !== 'combos' && (
          <Button
            variant="outline"
            onClick={() => setActiveTab('combos')}
            className="font-bold gap-2 border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 self-start sm:self-auto"
          >
            <Layers size={16} />
            Crear Oferta / Combo
          </Button>
        )}
      </div>

      <div className="flex flex-wrap shrink-0 border-b border-[var(--border)] -mb-2">
        <button
          onClick={() => setActiveTab('inventario')}
          className={`px-4 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'inventario' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          <Package size={18} />
          Inventario
        </button>
        <button
          onClick={() => setActiveTab('catalogo')}
          className={`px-4 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'catalogo' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          <Store size={18} />
          Catálogo
        </button>
        <button
          onClick={() => setActiveTab('combos')}
          className={`px-4 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'combos' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          <Layers size={17} />
          Ofertas / Combos
        </button>
        <button
          onClick={() => setActiveTab('categorias')}
          className={`px-4 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'categorias' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          <Tag size={18} />
          Categorías
        </button>
        <button
          onClick={() => setActiveTab('subcategorias')}
          className={`px-4 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'subcategorias' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          <ListTree size={16} />
          Subcategorías
        </button>
        <button
          onClick={() => setActiveTab('marcas')}
          className={`px-4 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'marcas' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          <Award size={16} />
          Marcas
        </button>
        <button
          onClick={() => setActiveTab('etiquetas')}
          className={`px-4 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'etiquetas' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          <Hash size={16} />
          Etiquetas
        </button>
        <button
          onClick={() => setActiveTab('vencidos')}
          className={`px-4 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'vencidos' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          <AlertCircle size={18} />
          Vencidos
        </button>
      </div>

      {activeTab === 'inventario' && <InventoryList />}
      {activeTab === 'catalogo' && <Catalog hideTitle={true} />}
      {activeTab === 'combos' && <CombosPanel canManage={canManageCombos} />}
      {activeTab === 'categorias' && <CategoriesManager />}
      {activeTab === 'subcategorias' && <SubcategoriesManager />}
      {activeTab === 'marcas' && <BrandsManager />}
      {activeTab === 'etiquetas' && <TagsManager />}
      {activeTab === 'vencidos' && <ExpiredProductsList />}
    </div>
  );
}

function InventoryList() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // 1. Roles & Permissions (Define early to avoid ReferenceErrors)
  const isOwner = user?.roleId === 1;
  const isAdmin = user?.roleId === 2;
  const canAdjust = isOwner || isAdmin || user?.roleId === 5;
  const canTransfer = isOwner || isAdmin;

  // 2. Main States
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<ProductBrand[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchParams, setSearchParams] = useSearchParams();
  const searchTerm = searchParams.get('search') || '';
  const filterStatus = (searchParams.get('status') as "all" | "active" | "low" | "critical") || "all";
  const filterBranch = searchParams.get('branch') || 'all';
  const filterCategories = searchParams.get('categories') || '';
  const filterBrands = searchParams.get('brands') || '';
  
  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = 50;
  const [total, setTotal] = useState(0);

  const inventoryFilters: FilterConfig[] = useMemo(() => [
    { id: 'search', label: 'Buscar producto...', type: 'text', placeholder: 'Buscar por nombre, código o categoría...' },
    { id: 'branch', label: 'Sucursal', type: 'category', options: branches.map(b => ({ label: b.name, value: b.id.toString() })) },
    { id: 'categories', label: 'Categorías', type: 'multi_category', options: categories.map(c => ({ label: c.name, value: c.id.toString() })) },
    { id: 'brands', label: 'Marcas', type: 'multi_category', options: brands.map(b => ({ label: b.name, value: b.id.toString() })) },
    { id: 'status', label: 'Estado', type: 'category', options: [
      { label: 'En Stock (Normal)', value: 'active' },
      { label: 'Stock Bajo', value: 'low' },
      { label: 'Crítico / Sin Stock', value: 'critical' }
    ]}
  ], [branches, categories, brands]);

  // 3. Modals state
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isNewEntryOpen, setIsNewEntryOpen] = useState(false);
  const [isMinStockOpen, setIsMinStockOpen] = useState(false);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [isLotsOpen, setIsLotsOpen] = useState(false);
  const [salesHistoryProduct, setSalesHistoryProduct] = useState<{ id: number; name: string } | null>(null);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [formLoading, setFormLoading] = useState(false);

  // Lotes y capas de costo FIFO (trazabilidad de vencimiento y costos por capa)
  const [lots, setLots] = useState<Lot[]>([]);
  const [costLayers, setCostLayers] = useState<Array<{ unitCost: number | null; quantity: number; oldestExpirationDate: string | null; firstReceivedAt: string }>>([]);
  const [loadingLots, setLoadingLots] = useState(false);
  const [editingLotId, setEditingLotId] = useState<number | null>(null);
  const [editExpirationDate, setEditExpirationDate] = useState("");
  const [editLotCode, setEditLotCode] = useState("");
  const [savingLot, setSavingLot] = useState(false);

  // 4. Form states
  const [adjustData, setAdjustData] = useState({
    type: "COMPRA",
    quantity: "",
    reference: "",
  });
  const [transferData, setTransferData] = useState({
    toBranchId: "",
    quantity: "",
    reference: "",
    lotId: "",
  });

  // 5. New Entry Form states
  const [entrySearch, setEntrySearch] = useState("");
  const [entryProducts, setEntryProducts] = useState<Product[]>([]);
  const [entrySelectedProduct, setEntrySelectedProduct] =
    useState<Product | null>(null);
  const [entryQty, setEntryQty] = useState("");
  const [entryBranchId, setEntryBranchId] = useState("");
  const [entryRef, setEntryRef] = useState("");

  // 6. Min Stock & Alerts
  const [minStockVal, setMinStockVal] = useState("");
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);

  const isDirty =
    (isNewEntryOpen && (!!entrySelectedProduct || Number(entryQty) > 0)) ||
    (isAdjustOpen && (Number(adjustData.quantity) > 0 || !!adjustData.reference)) ||
    (isTransferOpen && (!!transferData.toBranchId || Number(transferData.quantity) > 0 || !!transferData.reference || !!transferData.lotId)) ||
    (isMinStockOpen && !!minStockVal);
  const { confirmExit, isOpen: exitDialogOpen, handleConfirm: confirmDiscard, handleCancel: cancelDiscard } = useUnsavedChangesGuard(isDirty);

  useEffect(() => {
    if (page !== 1) {
      setSearchParams(prev => { prev.set('page', '1'); return prev; });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, filterStatus, filterBranch, filterCategories, filterBrands]);

  useEffect(() => {
    fetchData();
  }, [searchTerm, filterStatus, filterBranch, filterCategories, filterBrands, page]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      queryParams.append("limit", limit.toString());
      queryParams.append("page", page.toString());
      if (searchTerm) queryParams.append("search", searchTerm);
      if (filterCategories) {
        filterCategories.split(",").forEach(id => queryParams.append("categoryIds", id));
      }
      if (filterBrands) {
        filterBrands.split(",").forEach(id => queryParams.append("brandIds", id));
      }
      
      const [invRes, branchData, catData, brandData] = await Promise.all([
        apiRequest<{ data: InventoryItem[], total: number }>(`/inventory?${queryParams.toString()}`),
        apiRequest<Branch[]>("/branches").catch(() => []),
        apiRequest<Category[]>("/catalog/categories").catch(() => []),
        apiRequest<ProductBrand[]>("/catalog/brands").catch(() => []),
      ]);
      setInventory(invRes?.data || []);
      setTotal(invRes?.total || 0);
      setBranches(branchData || []);
      setCategories(catData || []);
      setBrands(brandData || []);
    } catch (error) {
      toast.error("Error al cargar datos de inventario");
    } finally {
      setLoading(false);
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;

    setFormLoading(true);
    try {
      await apiRequest("/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          productId: selectedItem.product.id,
          quantity: Number(adjustData.quantity),
          type: adjustData.type,
          reference: adjustData.reference || "Ajuste manual",
        }),
      });
      toast.success("Inventario actualizado");
      setIsAdjustOpen(false);
      setAdjustData({ type: "COMPRA", quantity: "", reference: "" });
      fetchData();
    } catch (error: any) {
      toast.error(error.message || "Error al ajustar stock");
    } finally {
      setFormLoading(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !transferData.toBranchId) return;

    setFormLoading(true);
    try {
      await apiRequest("/inventory/transfer", {
        method: "POST",
        body: JSON.stringify({
          fromBranchId: selectedItem.branchId,
          toBranchId: Number(transferData.toBranchId),
          productId: selectedItem.product.id,
          quantity: Number(transferData.quantity),
          reference: transferData.reference || "Traslado entre sucursales",
          ...(transferData.lotId ? { lotId: Number(transferData.lotId) } : {}),
        }),
      });
      toast.success("Traslado completado");
      setIsTransferOpen(false);
      setTransferData({ toBranchId: "", quantity: "", reference: "", lotId: "" });
      fetchData();
    } catch (error: any) {
      toast.error(error.message || "Error al realizar traslado");
    } finally {
      setFormLoading(false);
    }
  };

  const searchEntryProducts = async (q: string) => {
    if (q.length < 2) return setEntryProducts([]);
    try {
      const data = await apiRequest<any[]>(
        `/catalog/products/search?q=${encodeURIComponent(q)}`,
      );
      setEntryProducts(data);
    } catch {
      toast.error("Error al buscar productos");
    }
  };

  const handleNewEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entrySelectedProduct || !entryQty) return;

    setFormLoading(true);
    try {
      await apiRequest("/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          productId: entrySelectedProduct.id,
          quantity: Number(entryQty),
          type: "COMPRA",
          reference: entryRef || "Ingreso manual de mercadería",
        }),
      });
      toast.success("Mercadería cargada exitosamente");
      setIsNewEntryOpen(false);
      // Reset
      setEntrySelectedProduct(null);
      setEntrySearch("");
      setEntryQty("");
      setEntryRef("");
      fetchData();
    } catch (error: any) {
      toast.error(error.message || "Error al cargar mercadería");
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdateMinStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;

    setFormLoading(true);
    try {
      await apiRequest(`/inventory/min-stock/${selectedItem.product.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          branchId: selectedItem.branchId,
          minStock: Number(minStockVal),
        }),
      });
      toast.success("Stock mínimo actualizado");
      setIsMinStockOpen(false);
      fetchData();
    } catch (error: any) {
      toast.error(error.message || "Error al actualizar stock mínimo");
    } finally {
      setFormLoading(false);
    }
  };

  const fetchLots = async (productId: number) => {
    setLoadingLots(true);
    try {
      const [lotsData, layersData] = await Promise.all([
        apiRequest<Lot[]>(`/inventory/lots/${productId}`),
        apiRequest<Array<{ unitCost: number | null; quantity: number; oldestExpirationDate: string | null; firstReceivedAt: string }>>(
          `/inventory/lots/${productId}/cost-summary`,
        ).catch(() => []),
      ]);
      setLots(lotsData || []);
      setCostLayers(layersData || []);
    } catch (error: any) {
      toast.error("Error al cargar las capas de costo y lotes");
      setLots([]);
      setCostLayers([]);
    } finally {
      setLoadingLots(false);
    }
  };

  const isLotExpired = (lot: Lot) => !!lot.expirationDate && new Date(lot.expirationDate) < new Date();

  const startEditLot = (lot: Lot) => {
    setEditingLotId(lot.id);
    setEditExpirationDate(lot.expirationDate ? lot.expirationDate.slice(0, 10) : "");
    setEditLotCode(lot.lotCode || "");
  };

  const cancelEditLot = () => {
    setEditingLotId(null);
    setEditExpirationDate("");
    setEditLotCode("");
  };

  const handleSaveLotEdit = async () => {
    if (!editingLotId) return;
    setSavingLot(true);
    try {
      await apiRequest(`/inventory/lots/${editingLotId}`, {
        method: "PATCH",
        body: JSON.stringify({
          expirationDate: editExpirationDate || null,
          lotCode: editLotCode || null,
        }),
      });
      toast.success("Lote actualizado");
      cancelEditLot();
      if (selectedItem) fetchLots(selectedItem.product.id);
    } catch (error: any) {
      toast.error(error.message || "Error al actualizar el lote");
    } finally {
      setSavingLot(false);
    }
  };

  const fetchAlerts = async () => {
    setLoadingAlerts(true);
    try {
      const data = await apiRequest<any[]>("/inventory/alerts");
      setAlerts(data);
    } catch (error: any) {
      toast.error("Error al cargar alertas");
    } finally {
      setLoadingAlerts(false);
    }
  };

  const handleResolveAlert = async (id: number) => {
    try {
      await apiRequest(`/inventory/alerts/${id}/resolve`, { method: "PATCH" });
      toast.success("Alerta marcada como resuelta");
      fetchAlerts();
    } catch (error: any) {
      toast.error(error.message || "Error al resolver alerta");
    }
  };

  const getProductStatus = (item: InventoryItem) => {
    const qty = Number(item.quantity);
    const min = Number(item.minStock);
    if (qty < 0) return "oversold";
    if (qty === 0) return "critical";
    if (qty <= min) return "low";
    return "active";
  };

  const filteredInventory = inventory.filter((item) => {
    const status = getProductStatus(item);
    const matchesStatus =
      filterStatus === "all" ||
      status === filterStatus ||
      (filterStatus === "critical" && status === "oversold");
    const matchesBranch = filterBranch === "all" || String(item.branchId) === filterBranch;
    const matchesCategory =
      !filterCategories ||
      (item.product.category?.id
        ? filterCategories.split(",").includes(String(item.product.category.id))
        : true);
    const matchesBrand =
      !filterBrands ||
      (item.product.brand?.id
        ? filterBrands.split(",").includes(String(item.product.brand.id))
        : true);

    return matchesStatus && matchesBranch && matchesCategory && matchesBrand;
  });

  const totalItemsCount = total;
  const lowStockCount = inventory.filter(
    (i) => getProductStatus(i) === "low",
  ).length;
  const criticalStockCount = inventory.filter(
    (i) => getProductStatus(i) === "critical" || getProductStatus(i) === "oversold",
  ).length;
  const totalValue = inventory.reduce(
    (sum, i) => sum + Number(i.quantity) * getPublicPrice(i.product),
    0,
  );

  const getStatusBadge = (item: InventoryItem) => {
    const qty = Number(item.quantity);
    const status = getProductStatus(item);

    if (status === "oversold") {
      return (
        <Badge
          variant="destructive"
          className="px-2 font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30"
          title="Stock negativo: producto vendido sin existencia disponible. Pendiente de ingreso por compra."
        >
          <div className="size-1.5 rounded-full bg-current mr-1.5 animate-pulse" />
          Sobrevendido ({qty})
        </Badge>
      );
    }

    let variant: "success" | "warning" | "destructive" = "success";
    let text = "En Stock";

    if (status === "low") {
      variant = "warning";
      text = "Stock Bajo";
    } else if (status === "critical") {
      variant = "destructive";
      text = "Crítico (0)";
    }

    return (
      <Badge variant={variant} className="px-2 font-bold">
        <div
          className={cn(
            "size-1.5 rounded-full bg-current mr-1.5",
            status !== "active" && "animate-pulse",
          )}
        />
        {text}
      </Badge>
    );
  };



  return (
    <div className="animate-in fade-in duration-500 pb-10">
      {/* Header Actions */}
      <div className="flex items-center justify-end mb-6">
        <div className="flex gap-2">
          {canAdjust && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  fetchAlerts();
                  setIsAlertsOpen(true);
                }}
                className="gap-2 font-bold relative text-rose-500 border-rose-200 bg-rose-50 hover:bg-rose-100"
              >
                <AlertCircle size={18} />
                Alertas
              </Button>
              <Button
                onClick={() => setIsNewEntryOpen(true)}
                variant="default"
                className="gap-2 font-bold shadow-lg"
              >
                <Plus size={18} />
                Nuevo Ingreso
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Modal Nuevo Ingreso (Para productos que pueden o no estar en la tabla aún) */}
      <Dialog open={isNewEntryOpen} onOpenChange={(o) => o ? setIsNewEntryOpen(true) : confirmExit(() => setIsNewEntryOpen(false))}>
        <DialogContent 
          className="sm:max-w-md w-full"
          style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}
        >
          <form onSubmit={handleNewEntry}>
            <DialogHeader>
              <DialogTitle className="text-xl font-black">Ingreso de Mercadería</DialogTitle>
              <DialogDescription>
                Busca un producto del catálogo para cargar stock en una sucursal.
              </DialogDescription>
            </DialogHeader>

            <div className="py-6 space-y-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase opacity-70">
                  Buscar Producto
                </Label>
                <div className="relative">
                  <Input
                    placeholder="Nombre o código..."
                    value={entrySearch}
                    onChange={(e) => {
                      setEntrySearch(e.target.value);
                      searchEntryProducts(e.target.value);
                    }}
                  />
                  {entryProducts.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-[var(--card)] border rounded-xl shadow-xl max-h-48 overflow-auto animate-in fade-in zoom-in-95 duration-200">
                      {entryProducts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="w-full text-left p-3 hover:bg-muted border-b last:border-0 transition-colors"
                          onClick={() => {
                            setEntrySelectedProduct(p);
                            setEntrySearch(p.name);
                            setEntryProducts([]);
                          }}
                        >
                          <p className="font-bold text-sm">{p.name}</p>
                          <p className="text-[10px] opacity-60">
                            {p.internalCode || "S/C"}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {entrySelectedProduct && (
                <div className="p-3 rounded-lg bg-[var(--primary)]/5 border border-[var(--primary)]/10">
                  <p className="text-xs font-bold text-[var(--primary)]">
                    Seleccionado: {entrySelectedProduct.name}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase opacity-70">
                    Cantidad
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    required
                    value={entryQty}
                    onChange={(e) => setEntryQty(e.target.value)}
                    placeholder="0.00"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Se cargará en la sucursal actual:{" "}
                    <span className="font-bold text-[var(--primary)]">
                      {user?.branch || "Cargando..."}
                    </span>
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Referencia / Documento</Label>
                <Input
                  value={entryRef}
                  onChange={(e) => setEntryRef(e.target.value)}
                  placeholder="Ej. Factura Compra #..."
                />
              </div>
            </div>

            <DialogFooter className="pt-6 border-t border-[var(--border)] gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => confirmExit(() => setIsNewEntryOpen(false))}
                className="rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={formLoading || !entrySelectedProduct || !entryQty}
                variant="default"
                className="font-bold shadow-xl px-8 rounded-xl h-11 flex-1"
              >
                {formLoading ? "Procesando..." : "Cargar Stock"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Stats Cards */}
      <div className="mb-6">
        <StateCards
          cards={[
            {
              label: "Productos",
              value: totalItemsCount,
              icon: Package,
              color: "var(--primary)",
            },
            {
              label: "Stock Bajo",
              value: lowStockCount,
              icon: TrendingDown,
              color: "#f59e0b",
            },
            {
              label: "Críticos",
              value: criticalStockCount,
              icon: AlertCircle,
              color: "#ef4444",
            },
            {
              label: "Valor Total",
              value: `$${totalValue.toLocaleString()}`,
              icon: TrendingUp,
              color: "#10b981",
            },
          ]}
        />
      </div>

      {/* Search & Filters */}
      <div className="mb-6 bg-[var(--card)] p-4 rounded-xl border border-[var(--border)] shadow-sm">
        <SmartFilter config={inventoryFilters} />
      </div>

      {/* Inventory Table */}
      <div
        className="rounded-xl border overflow-hidden shadow-sm"
        style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
      >
        {/* Pagination Controls */}
        <PaginationBar
          page={page}
          totalPages={Math.ceil(total / limit) || 1}
          total={total}
          itemName="productos"
          className="border-b border-t-0 bg-muted/20"
          onPageChange={(newPage) =>
            setSearchParams((prev) => {
              prev.set("page", String(newPage));
              return prev;
            })
          }
        />

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="font-semibold text-foreground">
                  Producto
                </TableHead>
                <TableHead className="font-semibold text-foreground">
                  Categoría
                </TableHead>
                <TableHead className="text-center font-semibold text-foreground">
                  Existencia
                </TableHead>
                <TableHead className="text-center font-semibold text-foreground">
                  Estado
                </TableHead>
                <TableHead className="text-right font-semibold text-foreground">
                  Precio Público
                </TableHead>
                <TableHead className="text-center font-semibold text-foreground">
                  Acciones
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInventory.map((item) => (
                <TableRow
                  key={item.id}
                  className="group cursor-pointer hover:bg-[var(--bg)] transition-colors"
                >
                  <TableCell>
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[var(--text-main)]">
                          {item.product.name}
                        </span>
                        {item.product.brand && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                            <Award size={10} />
                            {item.product.brand.name}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono font-bold opacity-40 uppercase tracking-tighter text-[var(--text-sec)]">
                        {item.product.internalCode ||
                          item.product.barcode ||
                          "SIN-CÓDIGO"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className="font-bold tracking-tight"
                    >
                      {item.product.category?.name || "General"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex flex-col items-center">
                      <span
                        className="text-lg font-black"
                        style={{
                          color:
                            Number(item.quantity) < 0
                              ? "#d97706"
                              : Number(item.quantity) <= Number(item.minStock)
                              ? "#ef4444"
                              : "var(--primary)",
                        }}
                      >
                        {Number(item.quantity)} {item.product.unit?.replace('_', ' ')}
                      </span>
                      {Number(item.quantity) < 0 && (
                        <span className="text-[9px] uppercase font-bold text-amber-600 dark:text-amber-400">
                          Pendiente reposición
                        </span>
                      )}
                      <span className="text-[9px] uppercase font-black opacity-30 text-[var(--text-sec)]">
                        MÍN: {Number(item.minStock)} {item.product.unit?.replace('_', ' ')}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    {getStatusBadge(item)}
                  </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end">
                        <span className="font-black text-[var(--text-main)]">
                          ${getPublicPrice(item.product).toFixed(4)}
                        </span>
                        <span className="text-[9px] font-bold opacity-40 text-[var(--text-sec)]">
                          / {item.product.unit?.replace('_', ' ')}
                        </span>
                      </div>
                    </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-1">
                      {canAdjust && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setSelectedItem(item);
                              setMinStockVal(String(item.minStock));
                              setIsMinStockOpen(true);
                            }}
                            className="h-8 w-8 text-amber-500 hover:bg-amber-50 rounded-lg"
                            title="Fijar Stock Mínimo"
                          >
                            <TrendingDown size={18} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setSelectedItem(item);
                              setIsAdjustOpen(true);
                            }}
                            className="h-8 w-8 text-[var(--primary)] hover:bg-[var(--primary)]/10 rounded-lg"
                            title="Ajuste de Inventario"
                          >
                            <ClipboardList size={18} />
                          </Button>
                        </>
                      )}
                      {canTransfer && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setSelectedItem(item);
                            setTransferData({ toBranchId: "", quantity: "", reference: "", lotId: "" });
                            fetchLots(item.product.id);
                            setIsTransferOpen(true);
                          }}
                          className="h-8 w-8 text-emerald-500 hover:bg-emerald-50 rounded-lg"
                          title="Transferir"
                        >
                          <ArrowLeftRight size={18} />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setSelectedItem(item);
                          fetchLots(item.product.id);
                          setIsLotsOpen(true);
                        }}
                        className="h-8 w-8 text-sky-500 hover:bg-sky-50 rounded-lg"
                        title="Ver Lotes / Vencimientos"
                      >
                        <CalendarClock size={18} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSalesHistoryProduct({
                            id: item.product.id,
                            name: item.product.name,
                          });
                        }}
                        className="h-8 w-8 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg"
                        title="Historial de Ventas"
                      >
                        <History size={18} />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {filteredInventory.length === 0 && !loading && (
            <div
              className="p-12 text-center"
              style={{ color: "var(--text-sec)" }}
            >
              No se encontraron productos en el inventario.
            </div>
          )}
          {loading && inventory.length === 0 && (
            <div className="flex items-center justify-center h-32 text-[var(--primary)] animate-pulse">
              <Package size={32} />
            </div>
          )}
        </div>

        <PaginationBar
          page={page}
          totalPages={Math.ceil(total / limit) || 1}
          total={total}
          itemName="productos"
          onPageChange={(newPage) =>
            setSearchParams((prev) => {
              prev.set("page", String(newPage));
              return prev;
            })
          }
        />
      </div>

      {/* Modal Ajustar Stock */}
      <Dialog open={isAdjustOpen} onOpenChange={(o) => o ? setIsAdjustOpen(true) : confirmExit(() => setIsAdjustOpen(false))}>
        <DialogContent 
          className="sm:max-w-md w-full"
          style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}
        >
          {selectedItem && (
            <form onSubmit={handleAdjust}>
              <DialogHeader>
                <DialogTitle className="text-xl font-black">Movimiento de Inventario</DialogTitle>
                <DialogDescription>
                  Registra una entrada, salida o ajuste manual para este producto.
                </DialogDescription>
              </DialogHeader>

              <div className="py-6 space-y-5">
                <div
                  className="p-4 rounded-xl border flex items-center gap-4 shadow-sm"
                  style={{
                    backgroundColor: "var(--bg)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="p-3 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)]">
                    <Package size={24} />
                  </div>
                  <div>
                    <p
                      className="font-bold text-sm"
                      style={{ color: "var(--text-main)" }}
                    >
                      {selectedItem.product.name}
                    </p>
                    <p
                      className="text-xs opacity-60"
                      style={{ color: "var(--text-sec)" }}
                    >
                      Stock actual: {Number(selectedItem.quantity)}{" "}
                      {selectedItem.product.unit?.replace('_', ' ')}
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Tipo de Movimiento</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        {
                          v: "COMPRA",
                          l: "Compra",
                          icon: ArrowDownLeft,
                          color: "emerald",
                        },
                        {
                          v: "VENTA",
                          l: "Venta",
                          icon: ArrowUpRight,
                          color: "red",
                        },
                        {
                          v: "AJUSTE",
                          l: "Ajuste",
                          icon: ClipboardList,
                          color: "blue",
                        },
                      ].map((t) => (
                        <button
                          key={t.v}
                          type="button"
                          onClick={() =>
                            setAdjustData({ ...adjustData, type: t.v })
                          }
                          className={cn(
                            "flex flex-col items-center gap-1.5 py-2.5 rounded-xl border text-xs font-bold transition-all",
                            adjustData.type === t.v
                              ? "bg-[var(--primary)] border-[var(--primary)] text-white shadow-md"
                              : "bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:bg-[var(--bg)]",
                          )}
                        >
                          <t.icon size={16} />
                          {t.l}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="qty">Cantidad</Label>
                    <Input
                      id="qty"
                      type="number"
                      step="0.01"
                      required
                      value={adjustData.quantity}
                      onChange={(e) =>
                        setAdjustData({
                          ...adjustData,
                          quantity: e.target.value,
                        })
                      }
                      placeholder="0.00"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase opacity-70">
                      Referencia (Opcional)
                    </Label>
                    <Textarea
                      id="ref"
                      rows={2}
                      value={adjustData.reference}
                      onChange={(e) =>
                        setAdjustData({
                          ...adjustData,
                          reference: e.target.value,
                        })
                      }
                      placeholder="Ej. Factura #123, Ajuste por merma..."
                    />
                  </div>
                </div>
              </div>

              <DialogFooter className="pt-6 border-t border-[var(--border)] gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => confirmExit(() => setIsAdjustOpen(false))}
                  className="rounded-xl"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={formLoading}
                  variant="default"
                  className="font-bold shadow-xl px-8 rounded-xl h-11 flex-1"
                >
                  {formLoading ? "Procesando..." : "Aplicar Movimiento"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Transferencia */}
      <Dialog open={isTransferOpen} onOpenChange={(o) => o ? setIsTransferOpen(true) : confirmExit(() => setIsTransferOpen(false))}>
        <DialogContent 
          className="sm:max-w-md w-full"
          style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}
        >
          {selectedItem && (
            <form onSubmit={handleTransfer}>
              <DialogHeader>
                <DialogTitle className="text-xl font-black">Traslado de Mercadería</DialogTitle>
                <DialogDescription>
                  Envía productos de esta sucursal a otra de forma segura.
                </DialogDescription>
              </DialogHeader>

              <div className="py-6 space-y-5">
                <div className="p-4 rounded-xl border bg-emerald-500/5 flex flex-col items-center gap-3 border-emerald-500/10">
                  <div className="flex items-center gap-4 w-full">
                    <div className="flex-1 text-center bg-white p-2 rounded-lg shadow-sm border border-[var(--border)]">
                      <p className="text-[10px] uppercase font-bold opacity-50">
                        Origen
                      </p>
                      <p className="text-xs font-bold truncate">Actual</p>
                    </div>
                    <ArrowLeftRight
                      className="text-emerald-500 shrink-0"
                      size={24}
                    />
                    <div className="flex-1 text-center bg-emerald-500 text-white p-2 rounded-lg shadow-sm">
                      <p className="text-[10px] uppercase font-bold opacity-80">
                        Destino
                      </p>
                      <p className="text-xs font-bold truncate">Nueva</p>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-2 text-xs font-bold"
                    style={{ color: "var(--text-sec)" }}
                  >
                    <Package size={14} />
                    <span>
                      {selectedItem.product.name} (Disp:{" "}
                      {Number(selectedItem.quantity)})
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Sucursal Destino</Label>
                    <Select
                      value={transferData.toBranchId}
                      onValueChange={(v) =>
                        setTransferData({ ...transferData, toBranchId: v })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona sucursal..." />
                      </SelectTrigger>
                      <SelectContent>
                        {branches
                          .filter((b) => b.id !== selectedItem.branchId)
                          .map((b) => (
                            <SelectItem key={b.id} value={String(b.id)}>
                              {b.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Cantidad</Label>
                      <Input
                        type="number"
                        step="0.01"
                        required
                        max={Number(selectedItem.quantity)}
                        value={transferData.quantity}
                        onChange={(e) =>
                          setTransferData({
                            ...transferData,
                            quantity: e.target.value,
                          })
                        }
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>UDM</Label>
                      <div
                        className="h-9 flex items-center px-4 rounded-md border bg-[var(--bg)] font-bold text-sm"
                        style={{
                          borderColor: "var(--border)",
                          color: "var(--text-sec)",
                        }}
                      >
                        {selectedItem.product.unit?.replace('_', ' ')}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Referencia</Label>
                    <Input
                      type="text"
                      value={transferData.reference}
                      onChange={(e) =>
                        setTransferData({
                          ...transferData,
                          reference: e.target.value,
                        })
                      }
                      placeholder="Ej. Reabastecimiento urgente..."
                    />
                  </div>

                  {lots.length > 0 && (
                    <div className="space-y-2">
                      <Label>Lote de origen</Label>
                      <Select
                        value={transferData.lotId || "fefo"}
                        onValueChange={(v) =>
                          setTransferData({ ...transferData, lotId: v === "fefo" ? "" : v })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Automático (FEFO)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="fefo">Automático (el que vence primero)</SelectItem>
                          {lots.map((lot) => (
                            <SelectItem key={lot.id} value={String(lot.id)}>
                              {Number(lot.quantity)} {selectedItem.product.unit} —{" "}
                              {lot.expirationDate
                                ? `vence ${new Date(lot.expirationDate).toLocaleDateString()}`
                                : "sin fecha"}
                              {lot.lotCode ? ` (${lot.lotCode})` : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] opacity-60 ml-1">
                        Elige un lote específico si sabes físicamente cuál estás moviendo; si no, se toma automáticamente el más próximo a vencer.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <DialogFooter className="pt-6 border-t border-[var(--border)] gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => confirmExit(() => setIsTransferOpen(false))}
                  className="rounded-xl"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={formLoading || !transferData.toBranchId}
                  variant="default"
                  className="font-bold shadow-xl px-8 rounded-xl h-11 flex-1"
                >
                  {formLoading ? "Enviando..." : "Confirmar Envío"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Ver Capas de Costo y Lotes FIFO (#28 / #29) */}
      <Dialog open={isLotsOpen} onOpenChange={setIsLotsOpen}>
        <DialogContent
          className="sm:max-w-2xl w-full max-h-[88vh] overflow-y-auto"
          style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-black">Capas de Costo y Lotes (FIFO)</DialogTitle>
            <DialogDescription>
              {selectedItem?.product.name} — las ventas consumen automáticamente primero la capa más antigua.
            </DialogDescription>
          </DialogHeader>

          <div className="py-3 space-y-4">
            {loadingLots ? (
              <div className="flex items-center justify-center h-24 text-[var(--primary)] animate-pulse">
                <CalendarClock size={28} />
              </div>
            ) : lots.length === 0 ? (
              <p className="text-sm text-center py-8" style={{ color: "var(--text-sec)" }}>
                Este producto no tiene lotes ni capas de costo registrados en esta sucursal.
              </p>
            ) : (
              <>
                {/* Resumen por capas de costo sin tolerancia (#28) */}
                {costLayers.length > 0 && (() => {
                  const totalLayersQty = costLayers.reduce((acc, l) => acc + Number(l.quantity || 0), 0);
                  const branchStock = Number(selectedItem?.quantity ?? 0);
                  const matchesTotal = Math.abs(totalLayersQty - branchStock) < 0.001;
                  return (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="text-[11px] font-black uppercase tracking-wider text-[var(--text-sec)]">
                          Existencias por Capas de Costo ({costLayers.length})
                        </p>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold">
                            Total en capas: <strong className="text-[var(--primary)]">{totalLayersQty} {selectedItem?.product.unit}</strong>
                          </span>
                          <Badge
                            variant="outline"
                            className={
                              matchesTotal
                                ? "text-[10px] font-bold bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                                : "text-[10px] font-bold bg-amber-500/10 text-amber-600 border-amber-500/30"
                            }
                          >
                            {matchesTotal ? "Coincide con inventario" : `Inventario: ${branchStock}`}
                          </Badge>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {costLayers.map((layer, idx) => (
                          <div
                            key={`${layer.unitCost ?? 'null'}-${idx}`}
                            className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                              idx === 0
                                ? "border-emerald-500/40 bg-emerald-500/10"
                                : "border-[var(--border)] bg-[var(--card)]"
                            }`}
                          >
                            <div>
                              <span className="font-black text-[var(--text-main)]">
                                {Number(layer.quantity)} {selectedItem?.product.unit}
                              </span>
                              <span className="mx-1.5 text-[var(--text-sec)]">→</span>
                              <span className="font-black text-[var(--primary)]">
                                {layer.unitCost != null ? `$${Number(layer.unitCost).toFixed(4).replace(/00$/, '')}` : "Sin costo"}
                              </span>
                            </div>
                            <Badge
                              variant="outline"
                              className={
                                idx === 0
                                  ? "text-[9px] font-black bg-emerald-600 text-white border-emerald-600"
                                  : "text-[9px] font-bold"
                              }
                            >
                              {idx === 0 ? "FIFO #1 (Activa)" : `FIFO #${idx + 1}`}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs w-14">FIFO</TableHead>
                      <TableHead className="text-xs">Cantidad</TableHead>
                      <TableHead className="text-xs">Costo Unit.</TableHead>
                      <TableHead className="text-xs">Vence</TableHead>
                      <TableHead className="text-xs">Lote</TableHead>
                      <TableHead className="text-xs text-center">Acción</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lots.map((lot, idx) =>
                      editingLotId === lot.id ? (
                        <TableRow key={lot.id}>
                          <TableCell className="text-[10px] font-black text-[var(--text-sec)]">#{idx + 1}</TableCell>
                          <TableCell className="text-xs font-bold">
                            {Number(lot.quantity)} {selectedItem?.product.unit}
                          </TableCell>
                          <TableCell className="text-xs font-bold">
                            {lot.unitCost != null ? `$${Number(lot.unitCost).toFixed(4).replace(/00$/, '')}` : "—"}
                          </TableCell>
                          <TableCell className="p-1">
                            <Input
                              type="date"
                              value={editExpirationDate}
                              onChange={(e) => setEditExpirationDate(e.target.value)}
                              className="h-8 text-xs bg-[var(--card)]"
                            />
                          </TableCell>
                          <TableCell className="p-1">
                            <Input
                              type="text"
                              placeholder="Opcional"
                              value={editLotCode}
                              onChange={(e) => setEditLotCode(e.target.value)}
                              className="h-8 text-xs bg-[var(--card)]"
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={handleSaveLotEdit}
                                disabled={savingLot}
                                className="h-7 w-7 text-emerald-500 hover:bg-emerald-50"
                                title="Guardar"
                              >
                                <Check size={14} />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={cancelEditLot}
                                disabled={savingLot}
                                className="h-7 w-7 text-[var(--text-sec)]"
                                title="Cancelar"
                              >
                                <X size={14} />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        <TableRow key={lot.id}>
                          <TableCell className="text-[10px] font-black">
                            <Badge variant={idx === 0 ? "default" : "outline"} className="text-[9px] px-1.5">
                              #{idx + 1}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-bold">
                            {Number(lot.quantity)} {selectedItem?.product.unit}
                          </TableCell>
                          <TableCell className="text-xs font-bold text-[var(--primary)]">
                            {lot.unitCost != null ? `$${Number(lot.unitCost).toFixed(4).replace(/00$/, '')}` : "—"}
                          </TableCell>
                          <TableCell className="text-xs">
                            {lot.expirationDate ? (
                              <Badge variant={isLotExpired(lot) ? "destructive" : "outline"}>
                                {new Date(lot.expirationDate).toLocaleDateString()}
                                {isLotExpired(lot) ? " (vencido)" : ""}
                              </Badge>
                            ) : (
                              <span className="opacity-50">Sin fecha</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">{lot.lotCode || "—"}</TableCell>
                          <TableCell className="text-center">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => startEditLot(lot)}
                              className="h-7 w-7 text-[var(--primary)]"
                              title="Editar fecha/lote"
                            >
                              <Pencil size={14} />
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    )}
                  </TableBody>
                </Table>
              </>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsLotsOpen(false)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Fijar Stock Mínimo */}
      <Dialog open={isMinStockOpen} onOpenChange={(o) => o ? setIsMinStockOpen(true) : confirmExit(() => setIsMinStockOpen(false))}>
        <DialogContent className="sm:max-w-sm w-full" style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}>
          <form onSubmit={handleUpdateMinStock}>
            <DialogHeader>
              <DialogTitle className="text-xl font-black">Stock Mínimo</DialogTitle>
              <DialogDescription>
                Define el nivel de alerta para {selectedItem?.product.name}.
              </DialogDescription>
            </DialogHeader>
            <div className="py-6 space-y-4">
              <div className="space-y-2">
                <Label>Cantidad Mínima Requerida</Label>
                <Input
                  type="number"
                  required
                  value={minStockVal}
                  onChange={(e) => setMinStockVal(e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>
            <DialogFooter className="gap-3">
              <Button type="button" variant="ghost" onClick={() => confirmExit(() => setIsMinStockOpen(false))}>Cancelar</Button>
              <Button type="submit" disabled={formLoading} variant="default">Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bandeja de Alertas */}
      <Dialog open={isAlertsOpen} onOpenChange={setIsAlertsOpen}>
        <DialogContent className="sm:max-w-2xl w-full max-h-[80vh] overflow-auto" style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}>
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-rose-500 flex items-center gap-2">
              <AlertCircle /> Bandeja de Alertas
            </DialogTitle>
            <DialogDescription>
              Productos con stock bajo o crítico que requieren atención.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {loadingAlerts ? (
              <p className="text-center py-8">Cargando alertas...</p>
            ) : alerts.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">No hay alertas activas.</p>
            ) : (
              <div className="space-y-3">
                {alerts.map((alert) => (
                  <div key={alert.id} className="p-4 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-500/10 flex justify-between items-center gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant={alert.type === "CRITICAL" ? "destructive" : "warning"}>
                          {alert.type}
                        </Badge>
                        <span className="font-bold text-[var(--text-main)]">{alert.product?.name}</span>
                      </div>
                      <p className="text-sm opacity-80 mt-1 text-[var(--text-sec)]">{alert.message}</p>
                    </div>
                    <Button onClick={() => handleResolveAlert(alert.id)} variant="outline" size="sm">
                      Resolver
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog open={exitDialogOpen} onConfirm={confirmDiscard} onCancel={cancelDiscard} />

      <ProductSalesHistoryDialog
        open={!!salesHistoryProduct}
        onOpenChange={(open) => !open && setSalesHistoryProduct(null)}
        productId={salesHistoryProduct?.id ?? null}
        productName={salesHistoryProduct?.name}
      />
    </div>
  );
}

interface ExpiredLot {
  lotId: number;
  productId: number;
  productName: string;
  categoryName: string;
  unit: string;
  lotCode: string | null;
  quantity: number;
  expirationDate: string;
  costPrice: number;
  lostValue: number;
}

interface ExpiringSoonLot {
  lotId: number;
  productId: number;
  productName: string;
  categoryName: string;
  unit: string;
  lotCode: string | null;
  quantity: number;
  expirationDate: string;
  daysRemaining: number;
  costPrice: number;
  valueAtRisk: number;
}

function ExpiredProductsList() {
  const [view, setView] = useState<'vencidos' | 'por_vencer'>('vencidos');

  const [lots, setLots] = useState<ExpiredLot[]>([]);
  const [loading, setLoading] = useState(true);
  const [writingOffId, setWritingOffId] = useState<number | null>(null);
  const [confirmLot, setConfirmLot] = useState<ExpiredLot | null>(null);
  const [reason, setReason] = useState("");

  const [expiringSoon, setExpiringSoon] = useState<ExpiringSoonLot[]>([]);
  const [loadingExpiringSoon, setLoadingExpiringSoon] = useState(true);

  const fetchExpired = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<ExpiredLot[]>("/inventory/expired");
      setLots(data || []);
    } catch (error) {
      toast.error("Error al cargar productos vencidos");
    } finally {
      setLoading(false);
    }
  };

  const fetchExpiringSoon = async () => {
    setLoadingExpiringSoon(true);
    try {
      const data = await apiRequest<ExpiringSoonLot[]>("/inventory/expiring-soon?days=30");
      setExpiringSoon(data || []);
    } catch (error) {
      toast.error("Error al cargar productos por vencer");
    } finally {
      setLoadingExpiringSoon(false);
    }
  };

  useEffect(() => {
    fetchExpired();
    fetchExpiringSoon();
  }, []);

  const totalLostValue = lots.reduce((sum, l) => sum + Number(l.lostValue), 0);
  const totalValueAtRisk = expiringSoon.reduce((sum, l) => sum + Number(l.valueAtRisk), 0);

  const handleWriteOff = async () => {
    if (!confirmLot) return;
    setWritingOffId(confirmLot.lotId);
    try {
      await apiRequest(`/inventory/lots/${confirmLot.lotId}/write-off`, {
        method: "POST",
        body: JSON.stringify({ reason: reason || undefined }),
      });
      toast.success("Lote dado de baja correctamente");
      setConfirmLot(null);
      setReason("");
      fetchExpired();
    } catch (error: any) {
      toast.error(error.message || "Error al dar de baja el lote");
    } finally {
      setWritingOffId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 p-1 rounded-xl bg-[var(--bg)] border border-[var(--border)] w-fit">
        <button
          onClick={() => setView('vencidos')}
          className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
            view === 'vencidos' ? 'bg-rose-500 text-white' : 'text-[var(--text-sec)]'
          }`}
        >
          Ya Vencidos ({lots.length})
        </button>
        <button
          onClick={() => setView('por_vencer')}
          className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
            view === 'por_vencer' ? 'bg-amber-500 text-white' : 'text-[var(--text-sec)]'
          }`}
        >
          Por Vencer ({expiringSoon.length})
        </button>
      </div>

      {view === 'vencidos' ? (
      <>
      <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-500/10 flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-[var(--text-main)]">Valor perdido por vencimiento</p>
          <p className="text-xs text-[var(--text-sec)]">
            Suma de costo × cantidad de todos los lotes vencidos que siguen en el sistema
          </p>
        </div>
        <span className="text-2xl font-black text-rose-500">${totalLostValue.toFixed(2)}</span>
      </div>

      <div className="rounded-xl border border-[var(--border)] overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Producto</TableHead>
              <TableHead>Lote</TableHead>
              <TableHead className="text-center">Cantidad Vencida</TableHead>
              <TableHead>Venció el</TableHead>
              <TableHead className="text-right">Valor Perdido</TableHead>
              <TableHead className="text-center">Acción</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lots.map((lot) => (
              <TableRow key={lot.lotId}>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-bold">{lot.productName}</span>
                    <span className="text-[10px] opacity-50">{lot.categoryName}</span>
                  </div>
                </TableCell>
                <TableCell>{lot.lotCode || "—"}</TableCell>
                <TableCell className="text-center font-bold">
                  {Number(lot.quantity)} {lot.unit}
                </TableCell>
                <TableCell className="text-rose-500 font-bold">
                  {new Date(lot.expirationDate).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-right font-bold text-rose-500">
                  ${Number(lot.lostValue).toFixed(2)}
                </TableCell>
                <TableCell className="text-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setConfirmLot(lot);
                      setReason("");
                    }}
                    className="text-rose-500 border-rose-300 hover:bg-rose-50"
                  >
                    <Trash2 size={14} className="mr-1" /> Dar de Baja
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!loading && lots.length === 0 && (
          <div className="p-12 text-center text-[var(--text-sec)]">
            No hay productos vencidos en esta sucursal.
          </div>
        )}
        {loading && (
          <div className="flex items-center justify-center h-32 text-[var(--primary)] animate-pulse">
            <AlertCircle size={32} />
          </div>
        )}
      </div>
      </>
      ) : (
      <>
      <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-500/10 flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-[var(--text-main)]">Valor en riesgo (próximos 30 días)</p>
          <p className="text-xs text-[var(--text-sec)]">
            Reacciona a tiempo: promociónalos, priorízalos en el POS o transfiérelos a otra sucursal antes de que se pierdan
          </p>
        </div>
        <span className="text-2xl font-black text-amber-500">${totalValueAtRisk.toFixed(2)}</span>
      </div>

      <div className="rounded-xl border border-[var(--border)] overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Producto</TableHead>
              <TableHead>Lote</TableHead>
              <TableHead className="text-center">Cantidad</TableHead>
              <TableHead>Vence el</TableHead>
              <TableHead className="text-center">Días Restantes</TableHead>
              <TableHead className="text-right">Valor en Riesgo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expiringSoon.map((lot) => (
              <TableRow key={lot.lotId}>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-bold">{lot.productName}</span>
                    <span className="text-[10px] opacity-50">{lot.categoryName}</span>
                  </div>
                </TableCell>
                <TableCell>{lot.lotCode || "—"}</TableCell>
                <TableCell className="text-center font-bold">
                  {Number(lot.quantity)} {lot.unit}
                </TableCell>
                <TableCell>{new Date(lot.expirationDate).toLocaleDateString()}</TableCell>
                <TableCell className="text-center">
                  <Badge variant={lot.daysRemaining <= 7 ? "destructive" : "secondary"}>
                    {lot.daysRemaining} día{lot.daysRemaining === 1 ? "" : "s"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-bold text-amber-500">
                  ${Number(lot.valueAtRisk).toFixed(2)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!loadingExpiringSoon && expiringSoon.length === 0 && (
          <div className="p-12 text-center text-[var(--text-sec)]">
            No hay productos por vencer en los próximos 30 días.
          </div>
        )}
        {loadingExpiringSoon && (
          <div className="flex items-center justify-center h-32 text-[var(--primary)] animate-pulse">
            <AlertCircle size={32} />
          </div>
        )}
      </div>
      </>
      )}

      <Dialog open={!!confirmLot} onOpenChange={(open) => !open && setConfirmLot(null)}>
        <DialogContent
          className="sm:max-w-md w-full"
          style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--text-main)" }}
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-black flex items-center gap-2">
              <Trash2 className="text-rose-500" size={20} />
              Dar de Baja Lote Vencido
            </DialogTitle>
            <DialogDescription>
              Esto pondrá en 0 las {confirmLot ? Number(confirmLot.quantity) : ""} {confirmLot?.unit} vencidas de
              "{confirmLot?.productName}" y las descontará del inventario. No se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-2">
            <Label>Motivo (opcional)</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Desechado por vencimiento en bodega"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmLot(null)}>
              Cancelar
            </Button>
            <Button
              onClick={handleWriteOff}
              disabled={writingOffId === confirmLot?.lotId}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {writingOffId === confirmLot?.lotId ? "Procesando..." : "Confirmar Baja"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
