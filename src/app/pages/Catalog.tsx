import React, { useState, useEffect, useMemo } from "react";
import {
  Store,
  Search,
  Plus,
  Trash2,
  PackagePlus,
  Tag,
  Tags,
  FolderTree,
  ToggleLeft,
  ToggleRight,
  Upload,
  ImageIcon,
  Truck,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import { apiRequest } from "../config/api";
import { uploadsService } from "../services/uploads.service";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { Badge } from "../components/ui/badge";
import { InlinePills } from "../components/ui/inline-pills";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { Edit, Copy, Check, X, History, Award, Wrench, Sprout, Stethoscope } from "lucide-react";
import { cn } from "../components/ui/utils";
import { ProductSalesHistoryDialog } from "../components/products/ProductSalesHistoryDialog";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { Card } from "../components/ui/card";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { SmartFilter, FilterConfig } from "../components/ui/smart-filter";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "../components/ui/unsaved-changes-dialog";
import {
  ProductTechnicalFields,
  ProductClassification,
} from "../components/products/ProductTechnicalFields";
import { PaginationBar } from "../components/ui/pagination";

// ── Types ──────────────────────────────────────────────────────────────────────
interface ProductPrice {
  id?: number;
  priceType: string;
  branchId: number | null;
  price: string | number;
}

interface CatalogProduct {
  id: number;
  name: string;
  internalCode?: string;
  barcode?: string;
  description?: string;
  costPrice?: number | string;
  baseCostPrice?: number | string | null;
  costIncludesVat?: boolean;
  costIncludesRetention?: boolean;
  costTaxMode?: "BASE" | "COMPOUND";
  unit: string;
  trackStock: boolean;
  isUniversal?: boolean;
  isService?: boolean;
  serviceType?: string;
  fixedCommission?: number | string;
  classification?: string;
  chemicalFamily?: string;
  agrochemicalType?: string;
  formulation?: string;
  dosage?: string;
  veterinaryType?: string;
  targetSpecies?: string;
  activeIngredients?: string;
  technicalNotes?: string;
  isActive: boolean;
  imageUrl?: string;
  category?: { id: number; name: string };
  subcategory?: { id: number; name: string; categoryId: number };
  brand?: { id: number; name: string } | null;
  brandId?: number | null;
  tags?: { id: number; name: string }[];
  suppliers?: ProductSupplierLink[];
  nearestExpirationDate?: string | null;
  prices: ProductPrice[];
  units?: {
    id: number;
    unit: string;
    factor: number | string;
    priceDetalle?: number | string;
    priceMayorista?: number | string;
    barcode?: string;
  }[];
  inventory?: { branchId: number; quantity: string; minStock: string }[];
}

interface Category {
  id: number;
  name: string;
}

interface Subcategory {
  id: number;
  name: string;
  categoryId: number;
  category?: { id: number; name: string };
}

interface ProductBrand {
  id: number;
  name: string;
}

interface SupplierOption {
  id: number;
  name: string;
  isActive?: boolean;
}

/** Proveedor asociado a un producto (manual o registrado al recibir una compra) */
interface ProductSupplierLink {
  supplierId: number;
  source: "MANUAL" | "COMPRA";
  lastPurchaseAt?: string | null;
  lastPurchaseCost?: number | string | null;
  supplier: { id: number; name: string; phone?: string | null; isActive?: boolean };
}

interface ProductTag {
  id: number;
  name: string;
}

interface Branch {
  id: number;
  name: string;
}

interface StockRow {
  branchId: string;
  quantity: string;
  minStock: string;
}

interface PriceRow {
  priceType: string;
  branchId: string; // 'global' = null (precio global), o string del branchId
  price: string;
}

const UNITS = [
  "UNIDAD",
  "KG",
  "LB",
  "QUINTAL",
  "CAJA",
  "LITRO",
  "ARROBA",
  "KINTALE",
  "METRO",
  "YARDA",
  "PIE",
  "GALON",
  "CUBETA",
  "CUARTO_GALON",
  "GRAMO",
  "CENTIMETRO",
  "PULGADA",
  "ONZA",
  "SACO",
  "MEDIA_ARROBA",
  "PAQUETE",
  "TONELADA",
];
const PRICE_TYPES = ["PUBLICO", "MAYOREO", "ESPECIAL"];

// --- Validation Schema ---
const productSchema = z.object({
  name: z.string().min(1, "El nombre es obligatorio"),
  internalCode: z.string(),
  barcode: z.string(),
  description: z.string(),
  unit: z.string().min(1, "La unidad es obligatoria"),
  categoryId: z.string(),
  subcategoryId: z.string(),
  brandId: z.string().optional(),
  tagIds: z.array(z.string()),
  supplierIds: z.array(z.string()),
  expirationDate: z.string(),
  costPrice: z.string(),
  baseCostPrice: z.string().optional(),
  costIncludesVat: z.boolean().optional(),
  costIncludesRetention: z.boolean().optional(),
  costTaxMode: z.enum(["BASE", "COMPOUND"]).optional(),
  trackStock: z.boolean(),
  isUniversal: z.boolean(),
  isService: z.boolean().optional(),
  serviceType: z.string().optional(),
  fixedCommission: z.string().optional(),
  classification: z.enum(["SERVICIO", "ESTANDAR", "AGROQUIMICO", "VETERINARIO"]).optional(),
  chemicalFamily: z.string().optional(),
  agrochemicalType: z.string().optional(),
  formulation: z.string().optional(),
  dosage: z.string().optional(),
  veterinaryType: z.string().optional(),
  targetSpecies: z.string().optional(),
  activeIngredients: z.string().optional(),
  technicalNotes: z.string().optional(),
  servicePrice: z.string().optional(),
  prices: z
    .array(
      z.object({
        id: z.number().optional(),
        priceType: z.string(),
        branchId: z.string(),
        price: z.string(),
      }),
    )
    .min(1, "Al menos un precio es requerido"),
  units: z
    .array(
      z.object({
        id: z.number().optional(),
        unit: z.string().min(1, "Unidad requerida"),
        factor: z.string().min(1, "Factor requerido"),
        priceDetalle: z.string().optional(),
        priceMayorista: z.string().optional(),
        barcode: z.string().optional(),
      }),
    )
    .optional(),
  stockRows: z.array(
    z.object({
      branchId: z.string(),
      quantity: z.string(),
      minStock: z.string(),
    }),
  ),
});

type ProductFormData = z.infer<typeof productSchema>;

function getPublicPrice(prices: ProductPrice[]): string {
  const pub = prices.find((p) => p.priceType === "PUBLICO");
  if (pub) return Number(pub.price).toFixed(4);
  if (prices.length > 0) return Number(prices[0].price).toFixed(4);
  return "0.00";
}

// ── Component ──────────────────────────────────────────────────────────────────
export function Catalog({ hideTitle }: { hideTitle?: boolean } = {}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [brands, setBrands] = useState<ProductBrand[]>([]);
  const [tags, setTags] = useState<ProductTag[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [salesHistoryProduct, setSalesHistoryProduct] = useState<{ id: number; name: string } | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const searchTerm = searchParams.get("search") || "";
  const showInactive = searchParams.get("showInactive") === "true";
  const categoriesFilter = searchParams.get("categories") || "";
  const subcategoriesFilter = searchParams.get("subcategories") || "";
  const brandsFilter = searchParams.get("brands") || "";
  const tagsFilter = searchParams.get("tags") || "";
  const priceRangeFilter = searchParams.get("priceRange") || "";
  const page = parseInt(searchParams.get("page") || "1", 10);
  const limit = 50;

  const [total, setTotal] = useState(0);

  const catalogFilters: FilterConfig[] = useMemo(
    () => [
      {
        id: "search",
        label: "Buscar producto...",
        type: "text",
        placeholder: "Buscar por nombre, código o categoría...",
      },
      {
        id: "categories",
        label: "Categorías",
        type: "multi_category",
        options: categories.map((c) => ({
          label: c.name,
          value: c.id.toString(),
        })),
      },
      {
        id: "subcategories",
        label: "Subcategorías",
        type: "multi_category",
        options: subcategories.map((c) => ({
          label: c.name,
          value: c.id.toString(),
        })),
      },
      {
        id: "brands",
        label: "Marcas",
        type: "multi_category",
        options: brands.map((b) => ({ label: b.name, value: b.id.toString() })),
      },
      {
        id: "tags",
        label: "Etiquetas",
        type: "multi_category",
        options: tags.map((t) => ({ label: t.name, value: t.id.toString() })),
      },
      { id: "priceRange", label: "Precio", type: "number_range" },
      { id: "showInactive", label: "Ver inactivos", type: "boolean" },
    ],
    [categories, subcategories, brands, tags],
  );

  // Form state
  const [editingProduct, setEditingProduct] = useState<CatalogProduct | null>(
    null,
  );
  const [isCatDialogOpen, setIsCatDialogOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [isSubcatDialogOpen, setIsSubcatDialogOpen] = useState(false);
  const [newSubcatName, setNewSubcatName] = useState("");
  const [newSubcatCategoryId, setNewSubcatCategoryId] = useState("");
  const [isBrandDialogOpen, setIsBrandDialogOpen] = useState(false);
  const [newBrandName, setNewBrandName] = useState("");
  const [quickBrandName, setQuickBrandName] = useState("");
  const [brandFilterQuery, setBrandFilterQuery] = useState("");
  const [isTagDialogOpen, setIsTagDialogOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [quickTagName, setQuickTagName] = useState("");
  const [tagFilterQuery, setTagFilterQuery] = useState("");
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [supplierFilterQuery, setSupplierFilterQuery] = useState("");
  const [productImageUrl, setProductImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const isOwner = user?.roleId === 1;
  const canCreate = user?.roleId === 1 || user?.roleId === 2;

  // React Hook Form
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { isDirty: productFormIsDirty },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: "",
      internalCode: "",
      barcode: "",
      description: "",
      unit: "UNIDAD",
      categoryId: "",
      subcategoryId: "",
      brandId: "",
      tagIds: [],
      supplierIds: [],
      expirationDate: "",
      costPrice: "",
      baseCostPrice: "",
      costIncludesVat: false,
      costIncludesRetention: false,
      costTaxMode: "BASE",
      trackStock: true,
      isUniversal: false,
      isService: false,
      serviceType: "INGRESO",
      fixedCommission: "",
      classification: "ESTANDAR",
      chemicalFamily: "",
      agrochemicalType: "",
      formulation: "",
      dosage: "",
      veterinaryType: "",
      targetSpecies: "",
      activeIngredients: "",
      technicalNotes: "",
      servicePrice: "",
      prices: [{ priceType: "PUBLICO", branchId: "global", price: "" }],
      stockRows: [],
    },
  });

  const {
    fields: priceFields,
    append: appendPrice,
    remove: removePrice,
  } = useFieldArray({
    control,
    name: "prices",
  });

  const {
    fields: unitFields,
    append: appendUnit,
    remove: removeUnit,
  } = useFieldArray({
    control,
    name: "units",
  });

  const {
    fields: stockFields,
    append: appendStock,
    remove: removeStock,
  } = useFieldArray({
    control,
    name: "stockRows",
  });

  const watchTrackStock = watch("trackStock");
  const watchIsUniversal = watch("isUniversal");
  const watchIsService = watch("isService");
  const watchClassification = (watch("classification") || (watchIsService ? "SERVICIO" : "ESTANDAR")) as ProductClassification;
  const watchCategoryId = watch("categoryId");
  const watchBrandId = watch("brandId");
  const watchTagIds = watch("tagIds") || [];
  const watchSupplierIds = watch("supplierIds") || [];

  // Proveedores activos + los ya asociados al producto aunque estén inactivos (para poder verlos/quitarlos)
  const filteredFormSuppliers = useMemo(() => {
    const visible = suppliers.filter((s) => s.isActive !== false || watchSupplierIds.includes(String(s.id)));
    const query = supplierFilterQuery.toLowerCase().trim();
    return query ? visible.filter((s) => s.name.toLowerCase().includes(query)) : visible;
  }, [suppliers, supplierFilterQuery, watchSupplierIds]);

  const toggleSupplier = (supplierId: string) => {
    const current = watch("supplierIds") || [];
    setValue(
      "supplierIds",
      current.includes(supplierId) ? current.filter((s) => s !== supplierId) : [...current, supplierId],
      { shouldDirty: true },
    );
  };

  const availableSubcategories = useMemo(
    () => subcategories.filter((s) => String(s.categoryId) === watchCategoryId),
    [subcategories, watchCategoryId],
  );

  const filteredFormBrands = useMemo(() => {
    if (!brandFilterQuery.trim()) return brands;
    const query = brandFilterQuery.toLowerCase().trim();
    return brands.filter((b) => b.name.toLowerCase().includes(query));
  }, [brands, brandFilterQuery]);

  const filteredFormTags = useMemo(() => {
    if (!tagFilterQuery.trim()) return tags;
    const query = tagFilterQuery.toLowerCase().trim();
    return tags.filter((t) => t.name.toLowerCase().includes(query));
  }, [tags, tagFilterQuery]);

  const isDirty =
    (isDialogOpen && productFormIsDirty) ||
    (isCatDialogOpen && newCatName.trim().length > 0) ||
    (isSubcatDialogOpen &&
      (newSubcatName.trim().length > 0 || !!newSubcatCategoryId)) ||
    (isBrandDialogOpen && newBrandName.trim().length > 0) ||
    (isTagDialogOpen && newTagName.trim().length > 0);
  const {
    confirmExit,
    isOpen: exitDialogOpen,
    handleConfirm: confirmDiscard,
    handleCancel: cancelDiscard,
  } = useUnsavedChangesGuard(isDirty);

  const [vatRate, setVatRate] = useState<number>(0.13);

  useEffect(() => {
    apiRequest<{ vatRate?: number | string }>("/system-config")
      .then((cfg) => {
        if (cfg?.vatRate !== undefined && cfg?.vatRate !== null && !isNaN(Number(cfg.vatRate))) {
          setVatRate(Number(cfg.vatRate));
        }
      })
      .catch(() => {});
  }, []);

  const watchBaseCostPrice = watch("baseCostPrice") || "";
  const watchCostIncludesVat = Boolean(watch("costIncludesVat"));
  const watchCostIncludesRetention = Boolean(watch("costIncludesRetention"));
  const watchCostTaxMode = (watch("costTaxMode") || "BASE") as "BASE" | "COMPOUND";

  const computedCostBreakdown = useMemo(() => {
    const base = parseFloat(watchBaseCostPrice);
    if (!Number.isFinite(base) || base <= 0) {
      return { base: 0, vatAmount: 0, retentionAmount: 0, finalCost: 0 };
    }
    const vatAmount = watchCostIncludesVat ? base * vatRate : 0;
    const retentionBase =
      watchCostIncludesVat && watchCostIncludesRetention && watchCostTaxMode === "COMPOUND"
        ? base + vatAmount
        : base;
    const retentionAmount = watchCostIncludesRetention ? retentionBase * 0.01 : 0;
    const finalCost = Number((base + vatAmount + retentionAmount).toFixed(4));
    return {
      base,
      vatAmount: Number(vatAmount.toFixed(4)),
      retentionAmount: Number(retentionAmount.toFixed(4)),
      finalCost,
    };
  }, [watchBaseCostPrice, watchCostIncludesVat, watchCostIncludesRetention, watchCostTaxMode, vatRate]);

  // Si cambia la búsqueda o categoría, reiniciamos a la página 1
  useEffect(() => {
    if (page !== 1) {
      setSearchParams((prev) => {
        prev.set("page", "1");
        return prev;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    searchTerm,
    categoriesFilter,
    subcategoriesFilter,
    brandsFilter,
    tagsFilter,
    priceRangeFilter,
    showInactive,
  ]);

  useEffect(() => {
    fetchData();
  }, [
    searchTerm,
    categoriesFilter,
    subcategoriesFilter,
    brandsFilter,
    tagsFilter,
    priceRangeFilter,
    showInactive,
    page,
  ]);

  // Si la categoría cambia y la subcategoría seleccionada ya no le pertenece, la limpiamos
  useEffect(() => {
    const currentSubcatId = watch("subcategoryId");
    if (
      currentSubcatId &&
      !availableSubcategories.some((s) => String(s.id) === currentSubcatId)
    ) {
      setValue("subcategoryId", "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchCategoryId]);

  const handleQuickAddBrand = async () => {
    if (!quickBrandName.trim()) return;
    try {
      const created = await apiRequest<ProductBrand>("/catalog/brands", {
        method: "POST",
        body: JSON.stringify({ name: quickBrandName.trim() }),
      });
      setBrands((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setValue("brandId", String(created.id));
      setQuickBrandName("");
      toast.success(`Marca "${created.name}" creada y seleccionada`);
    } catch (err: any) {
      toast.error(err.message || "Error al crear la marca");
    }
  };

  const toggleTag = (tagId: string) => {
    const current = watch("tagIds") || [];
    setValue(
      "tagIds",
      current.includes(tagId)
        ? current.filter((t) => t !== tagId)
        : [...current, tagId],
    );
  };

  const handleQuickAddTag = async () => {
    if (!quickTagName.trim()) return;
    try {
      const created = await apiRequest<ProductTag>("/catalog/tags", {
        method: "POST",
        body: JSON.stringify({ name: quickTagName.trim() }),
      });
      setTags((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setValue("tagIds", [...(watch("tagIds") || []), String(created.id)]);
      setQuickTagName("");
    } catch (err: any) {
      toast.error(err.message || "Error al crear etiqueta");
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      queryParams.append("limit", limit.toString());
      queryParams.append("page", page.toString());
      if (searchTerm) queryParams.append("search", searchTerm);
      if (categoriesFilter) {
        categoriesFilter
          .split(",")
          .forEach((id) => queryParams.append("categoryIds", id));
      }
      if (subcategoriesFilter) {
        subcategoriesFilter
          .split(",")
          .forEach((id) => queryParams.append("subcategoryIds", id));
      }
      if (brandsFilter) {
        brandsFilter
          .split(",")
          .forEach((id) => queryParams.append("brandIds", id));
      }
      if (tagsFilter) {
        tagsFilter.split(",").forEach((id) => queryParams.append("tagIds", id));
      }
      if (priceRangeFilter) {
        const [min, max] = priceRangeFilter.split("-");
        if (min) queryParams.append("minPrice", min);
        if (max) queryParams.append("maxPrice", max);
      }
      queryParams.append("isActive", showInactive ? "false" : "true");

      const [prodData, catData, subcatData, brandData, tagData, brData, supplierData] =
        await Promise.all([
          apiRequest<{ data: CatalogProduct[]; total: number }>(
            `/catalog/products?${queryParams.toString()}`,
          ),
          apiRequest<Category[]>("/catalog/categories").catch(() => []),
          apiRequest<Subcategory[]>("/catalog/subcategories").catch(() => []),
          apiRequest<ProductBrand[]>("/catalog/brands").catch(() => []),
          apiRequest<ProductTag[]>("/catalog/tags").catch(() => []),
          apiRequest<Branch[]>("/branches").catch(() => []),
          apiRequest<SupplierOption[]>("/suppliers").catch(() => []),
        ]);

      setProducts(prodData?.data || []);
      setTotal(prodData?.total || 0);
      setCategories(Array.isArray(catData) ? catData : []);
      setBrands(Array.isArray(brandData) ? brandData : []);
      setSubcategories(Array.isArray(subcatData) ? subcatData : []);
      setTags(Array.isArray(tagData) ? tagData : []);
      setBranches(Array.isArray(brData) ? brData : []);
      setSuppliers(Array.isArray(supplierData) ? supplierData : []);
    } catch {
      toast.error("Error al cargar el catálogo");
    } finally {
      setLoading(false);
    }
  };

  const handleProductImageUpload = async (file: File) => {
    setUploadingImage(true);
    try {
      const data = await uploadsService.uploadProductImage(file);
      setProductImageUrl(data.url);
    } catch {
      toast.error("No se pudo subir la imagen");
    } finally {
      setUploadingImage(false);
    }
  };

  const openDialog = (product?: CatalogProduct) => {
    setTagFilterQuery("");
    setQuickTagName("");
    setBrandFilterQuery("");
    setQuickBrandName("");
    setSupplierFilterQuery("");
    if (product) {
      setEditingProduct(product);
      setProductImageUrl(product.imageUrl || null);
      const isServ = product.isService || product.classification === "SERVICIO";
      const classif = (product.classification as ProductClassification) || (isServ ? "SERVICIO" : "ESTANDAR");
      reset({
        name: product.name,
        internalCode: product.internalCode || "",
        barcode: product.barcode || "",
        description: product.description || "",
        unit: product.unit || "UNIDAD",
        categoryId: product.category?.id ? String(product.category.id) : "",
        subcategoryId: product.subcategory?.id
          ? String(product.subcategory.id)
          : "",
        brandId: product.brand?.id
          ? String(product.brand.id)
          : product.brandId
            ? String(product.brandId)
            : "",
        tagIds: product.tags?.map((t) => String(t.id)) || [],
        supplierIds: product.suppliers?.map((s) => String(s.supplierId)) || [],
        expirationDate: "",
        costPrice: product.costPrice?.toString() || "",
        baseCostPrice:
          product.baseCostPrice !== null && product.baseCostPrice !== undefined
            ? String(product.baseCostPrice)
            : product.costPrice?.toString() || "",
        costIncludesVat: Boolean(product.costIncludesVat),
        costIncludesRetention: Boolean(product.costIncludesRetention),
        costTaxMode: product.costTaxMode === "COMPOUND" ? "COMPOUND" : "BASE",
        trackStock: isServ ? false : product.trackStock,
        isUniversal: product.isUniversal || false,
        isService: isServ,
        serviceType: product.serviceType || "INGRESO",
        fixedCommission: product.fixedCommission
          ? String(product.fixedCommission)
          : "",
        classification: classif,
        chemicalFamily: product.chemicalFamily || "",
        agrochemicalType: product.agrochemicalType || "",
        formulation: product.formulation || "",
        dosage: product.dosage || "",
        veterinaryType: product.veterinaryType || "",
        targetSpecies: product.targetSpecies || "",
        activeIngredients: product.activeIngredients || "",
        technicalNotes: product.technicalNotes || "",
        servicePrice: product.prices?.[0]?.price ? String(product.prices[0].price) : "",

        prices: product.prices.map((p) => ({
          id: p.id,
          priceType: p.priceType,
          branchId: p.branchId === null ? "global" : String(p.branchId),
          price: String(p.price),
        })),
        units: product.units
          ? product.units.map((u) => ({
              id: u.id,
              unit: u.unit,
              factor: String(u.factor),
              priceDetalle: u.priceDetalle ? String(u.priceDetalle) : "",
              priceMayorista: u.priceMayorista ? String(u.priceMayorista) : "",
              barcode: u.barcode || "",
            }))
          : [],
        stockRows: [],
      });
    } else {
      setEditingProduct(null);
      setProductImageUrl(null);
      reset({
        name: "",
        internalCode: "",
        barcode: "",
        description: "",
        unit: "UNIDAD",
        categoryId: "",
        subcategoryId: "",
        brandId: "",
        tagIds: [],
        supplierIds: [],
        expirationDate: "",
        costPrice: "",
        baseCostPrice: "",
        costIncludesVat: false,
        costIncludesRetention: false,
        costTaxMode: "BASE",
        trackStock: true,
        isUniversal: false,
        isService: false,
        serviceType: "INGRESO",
        fixedCommission: "",
        classification: "ESTANDAR",
        chemicalFamily: "",
        agrochemicalType: "",
        formulation: "",
        dosage: "",
        veterinaryType: "",
        targetSpecies: "",
        activeIngredients: "",
        technicalNotes: "",
        servicePrice: "",
        prices: [{ priceType: "PUBLICO", branchId: "global", price: "" }],
        units: [],
        stockRows: [],
      });
    }
    setIsDialogOpen(true);
  };

  // Abrir automáticamente la ficha del producto si viene desde búsqueda global o enlace directo
  useEffect(() => {
    const openProductIdParam = searchParams.get("openProduct");
    if (openProductIdParam && !isNaN(Number(openProductIdParam))) {
      const prodId = Number(openProductIdParam);
      const next = new URLSearchParams(searchParams);
      next.delete("openProduct");
      setSearchParams(next, { replace: true });
      apiRequest<any>(`/catalog/products/${prodId}`)
        .then((prod) => {
          if (prod) {
            openDialog(prod);
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openCopyDialog = (product: CatalogProduct) => {
    setTagFilterQuery("");
    setQuickTagName("");
    setBrandFilterQuery("");
    setQuickBrandName("");
    setEditingProduct(null);
    setProductImageUrl(product.imageUrl || null);
    const isServ = product.isService || product.classification === "SERVICIO";
    const classif = (product.classification as ProductClassification) || (isServ ? "SERVICIO" : "ESTANDAR");
    reset({
      name: `${product.name} (Copia)`,
      internalCode: "",
      barcode: "",
      description: product.description || "",
      unit: product.unit || "UNIDAD",
      categoryId: product.category?.id ? String(product.category.id) : "",
      subcategoryId: product.subcategory?.id
        ? String(product.subcategory.id)
        : "",
      brandId: product.brand?.id
        ? String(product.brand.id)
        : product.brandId
          ? String(product.brandId)
          : "",
      tagIds: product.tags?.map((t) => String(t.id)) || [],
      supplierIds: product.suppliers?.map((s) => String(s.supplierId)) || [],
      expirationDate: "",
      costPrice: product.costPrice?.toString() || "",
      baseCostPrice:
        product.baseCostPrice !== null && product.baseCostPrice !== undefined
          ? String(product.baseCostPrice)
          : product.costPrice?.toString() || "",
      costIncludesVat: Boolean(product.costIncludesVat),
      costIncludesRetention: Boolean(product.costIncludesRetention),
      costTaxMode: product.costTaxMode === "COMPOUND" ? "COMPOUND" : "BASE",
      trackStock: isServ ? false : product.trackStock,
      isUniversal: false,
      isService: isServ,
      serviceType: product.serviceType || "INGRESO",
      fixedCommission: product.fixedCommission
        ? String(product.fixedCommission)
        : "",
      classification: classif,
      chemicalFamily: product.chemicalFamily || "",
      agrochemicalType: product.agrochemicalType || "",
      formulation: product.formulation || "",
      dosage: product.dosage || "",
      veterinaryType: product.veterinaryType || "",
      targetSpecies: product.targetSpecies || "",
      activeIngredients: product.activeIngredients || "",
      technicalNotes: product.technicalNotes || "",
      servicePrice: product.prices?.[0]?.price ? String(product.prices[0].price) : "",
      prices: product.prices.map((p) => ({
        priceType: p.priceType,
        branchId: p.branchId === null ? "global" : String(p.branchId),
        price: String(p.price),
      })),
      units: product.units
        ? product.units.map((u) => ({
            unit: u.unit,
            factor: String(u.factor),
            priceDetalle: u.priceDetalle ? String(u.priceDetalle) : "",
            priceMayorista: u.priceMayorista ? String(u.priceMayorista) : "",
            barcode: "",
          }))
        : [],
      stockRows: [],
    });
    setIsDialogOpen(true);
  };

  const handleToggleActive = async (id: number) => {
    try {
      await apiRequest(`/catalog/products/${id}/toggle`, { method: "PATCH" });
      toast.success("Estado actualizado");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Error al cambiar estado");
    }
  };

  const handleDeleteProduct = async (id: number) => {
    if (
      !confirm("¿Estás seguro de eliminar este producto? (Eliminación lógica)")
    )
      return;
    try {
      await apiRequest(`/catalog/products/${id}`, { method: "DELETE" });
      toast.success("Producto eliminado");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Error al eliminar producto");
    }
  };

  const onSubmitProduct = async (data: ProductFormData) => {
    const isServ = data.classification === "SERVICIO" || Boolean(data.isService);
    const body: Record<string, unknown> = {
      name: data.name.trim(),
      classification: data.classification || (isServ ? "SERVICIO" : "ESTANDAR"),
      unit: isServ ? "UNIDAD" : data.unit,
      trackStock: isServ ? false : data.trackStock,
      isUniversal: isServ ? false : data.isUniversal,
      isService: isServ,
      serviceType: isServ ? (data.serviceType || "INGRESO") : null,
      fixedCommission:
        isServ && data.fixedCommission
          ? Number(data.fixedCommission)
          : null,
      categoryId: data.categoryId ? Number(data.categoryId) : null,
      subcategoryId: isServ ? null : (data.subcategoryId ? Number(data.subcategoryId) : null),
      brandId: isServ ? null : (data.brandId ? Number(data.brandId) : null),
      tagIds: isServ ? [] : data.tagIds.map(Number),
      supplierIds: isServ ? [] : (data.supplierIds || []).map(Number),
      baseCostPrice: isServ
        ? null
        : data.baseCostPrice !== undefined && data.baseCostPrice !== ""
          ? Number(data.baseCostPrice)
          : null,
      costIncludesVat: isServ ? false : Boolean(data.costIncludesVat),
      costIncludesRetention: isServ ? false : Boolean(data.costIncludesRetention),
      costTaxMode: isServ ? "BASE" : (data.costTaxMode === "COMPOUND" ? "COMPOUND" : "BASE"),
      costPrice: isServ
        ? null
        : data.baseCostPrice !== undefined && data.baseCostPrice !== ""
          ? computedCostBreakdown.finalCost
          : null,
      internalCode: data.internalCode?.trim() || undefined,
      barcode: isServ ? undefined : (data.barcode?.trim() || undefined),
      description: data.description?.trim() || undefined,
      imageUrl: productImageUrl || undefined,
      chemicalFamily: data.classification === "AGROQUIMICO" ? data.chemicalFamily?.trim() || null : null,
      agrochemicalType: data.classification === "AGROQUIMICO" ? data.agrochemicalType?.trim() || null : null,
      formulation: data.classification === "AGROQUIMICO" ? data.formulation?.trim() || null : null,
      dosage: (data.classification === "AGROQUIMICO" || data.classification === "VETERINARIO") ? data.dosage?.trim() || null : null,
      veterinaryType: data.classification === "VETERINARIO" ? data.veterinaryType?.trim() || null : null,
      targetSpecies: data.classification === "VETERINARIO" ? data.targetSpecies?.trim() || null : null,
      activeIngredients: (data.classification === "AGROQUIMICO" || data.classification === "VETERINARIO") ? data.activeIngredients?.trim() || null : null,
      technicalNotes: (data.classification === "AGROQUIMICO" || data.classification === "VETERINARIO") ? data.technicalNotes?.trim() || null : null,
      units: isServ
        ? []
        : (data.units?.map((u) => ({
            unit: u.unit,
            factor: Number(u.factor),
            priceDetalle: u.priceDetalle ? Number(u.priceDetalle) : null,
            priceMayorista: u.priceMayorista ? Number(u.priceMayorista) : null,
            barcode: u.barcode?.trim() || undefined,
          })) || []),
    };

    if (!editingProduct) {
      body.expirationDate = isServ ? null : (data.expirationDate || null);

      if (isServ) {
        const sPrice = data.servicePrice ? Number(data.servicePrice) : 0;
        body.prices = [
          {
            priceType: "PUBLICO",
            branchId: null,
            price: sPrice,
          },
        ];
      } else if (!data.isUniversal) {
        body.prices = data.prices.map((p) => ({
          priceType: p.priceType,
          branchId: p.branchId === "global" ? null : Number(p.branchId),
          price: Number(p.price),
        }));
      }

      const validStock =
        !isServ && data.stockRows?.filter((s) => s.branchId && Number(s.quantity) > 0) ||
        [];
      if (validStock.length > 0) {
        body.initialStock = validStock.map((s) => ({
          branchId: Number(s.branchId),
          quantity: Number(s.quantity),
          minStock: s.minStock ? Number(s.minStock) : 0,
        }));
      }
    }

    setFormLoading(true);
    try {
      if (editingProduct) {
        await apiRequest(`/catalog/products/${editingProduct.id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });

        if (isServ) {
          const sPrice = data.servicePrice ? Number(data.servicePrice) : 0;
          await apiRequest(`/catalog/products/${editingProduct.id}/prices`, {
            method: "POST",
            body: JSON.stringify({
              priceType: "PUBLICO",
              branchId: null,
              price: sPrice,
            }),
          });
        } else if (!data.isUniversal) {
          for (const p of data.prices) {
            await apiRequest(`/catalog/products/${editingProduct.id}/prices`, {
              method: "POST",
              body: JSON.stringify({
                priceType: p.priceType,
                branchId: p.branchId === "global" ? null : Number(p.branchId),
                price: Number(p.price),
              }),
            });
          }
        }
        toast.success(isServ ? "Servicio actualizado exitosamente" : "Producto actualizado exitosamente");
      } else {
        await apiRequest("/catalog/products", {
          method: "POST",
          body: JSON.stringify(body),
        });
        toast.success(isServ ? "Servicio creado exitosamente" : "Producto creado exitosamente");
      }
      setIsDialogOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Error al guardar el producto");
    } finally {
      setFormLoading(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    setFormLoading(true);
    try {
      await apiRequest("/catalog/categories", {
        method: "POST",
        body: JSON.stringify({ name: newCatName.trim() }),
      });
      toast.success("Categoría creada exitosamente");
      setNewCatName("");
      setIsCatDialogOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Error al crear la categoría");
    } finally {
      setFormLoading(false);
    }
  };

  const handleCreateSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubcatName.trim() || !newSubcatCategoryId) return;

    setFormLoading(true);
    try {
      await apiRequest("/catalog/subcategories", {
        method: "POST",
        body: JSON.stringify({
          name: newSubcatName.trim(),
          categoryId: Number(newSubcatCategoryId),
        }),
      });
      toast.success("Subcategoría creada exitosamente");
      setNewSubcatName("");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Error al crear la subcategoría");
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteSubcategory = async (id: number, name: string) => {
    if (!confirm(`¿Eliminar subcategoría "${name}"?`)) return;
    try {
      await apiRequest(`/catalog/subcategories/${id}`, { method: "DELETE" });
      toast.success("Subcategoría eliminada");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "No se puede eliminar la subcategoría");
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;

    setFormLoading(true);
    try {
      await apiRequest("/catalog/tags", {
        method: "POST",
        body: JSON.stringify({ name: newTagName.trim() }),
      });
      toast.success("Etiqueta creada exitosamente");
      setNewTagName("");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Error al crear la etiqueta");
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteTag = async (id: number, name: string) => {
    if (!confirm(`¿Eliminar etiqueta "${name}"?`)) return;
    try {
      await apiRequest(`/catalog/tags/${id}`, { method: "DELETE" });
      toast.success("Etiqueta eliminada");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "No se puede eliminar la etiqueta");
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;

    setFormLoading(true);
    try {
      await apiRequest("/catalog/brands", {
        method: "POST",
        body: JSON.stringify({ name: newBrandName.trim() }),
      });
      toast.success("Marca creada exitosamente");
      setNewBrandName("");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Error al crear la marca");
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteBrand = async (id: number, name: string) => {
    if (!confirm(`¿Eliminar marca "${name}"?`)) return;
    try {
      await apiRequest(`/catalog/brands/${id}`, { method: "DELETE" });
      toast.success("Marca eliminada");
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "No se puede eliminar la marca");
    }
  };

  const filtered = products;

  return (
    <div className="animate-in fade-in duration-500 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        {!hideTitle && (
          <div>
            <h1
              className="text-3xl font-bold"
              style={{ color: "var(--text-main)" }}
            >
              Catálogo
            </h1>
            <p style={{ color: "var(--text-sec)" }}>
              Gestión de productos y precios
            </p>
          </div>
        )}
        <div
          className={hideTitle ? "w-full flex justify-end gap-2" : "flex gap-2"}
        >
          {!hideTitle && (
            <Button variant="outline" onClick={() => navigate("/inventory")}>
              <PackagePlus size={16} />
              Ver Inventario
            </Button>
          )}
          {canCreate && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setIsCatDialogOpen(true)}
                className="gap-2"
              >
                <Tag size={16} />
                Categorías
              </Button>
              <Button
                variant="outline"
                onClick={() => setIsSubcatDialogOpen(true)}
                className="gap-2"
              >
                <FolderTree size={16} />
                Subcategorías
              </Button>
              <Button
                variant="outline"
                onClick={() => setIsBrandDialogOpen(true)}
                className="gap-2"
              >
                <Award size={16} />
                Marcas
              </Button>
              <Button
                variant="outline"
                onClick={() => setIsTagDialogOpen(true)}
                className="gap-2"
              >
                <Tags size={16} />
                Etiquetas
              </Button>
              <Button
                onClick={() => openDialog()}
                variant="default"
                size="lg"
                className="gap-2 font-bold"
              >
                <Plus size={18} />
                Nuevo Producto
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="mb-6">
        <InlinePills
          metrics={[
            {
              label: "Total Productos",
              value: total,
              icon: Store,
              color: "var(--primary)",
            },
            {
              label: showInactive
                ? "Visibles en pág. (Inactivos)"
                : "Visibles en pág. (Activos)",
              value: products.length,
              icon: ToggleRight,
              color: "#34d399",
            },
            {
              label: "Categorías",
              value: categories.length,
              icon: Tag,
              color: "#f59e0b",
            },
          ]}
        />
      </div>

      {/* Search & Filters */}
      <div className="mb-6 bg-[var(--card)] p-4 rounded-xl border border-[var(--border)] shadow-sm">
        <SmartFilter config={catalogFilters} />
      </div>

      {/* Table Section */}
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
                <TableHead className="font-semibold text-foreground">
                  Unidad
                </TableHead>
                <TableHead className="text-right font-semibold text-foreground">
                  Precio Público
                </TableHead>
                <TableHead className="text-center font-semibold text-foreground">
                  Estado
                </TableHead>
                <TableHead className="text-center font-semibold text-foreground">
                  Acciones
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && products.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="h-32 text-center text-[var(--primary)] animate-pulse"
                  >
                    <div className="flex items-center justify-center">
                      <Store size={32} />
                    </div>
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="h-32 text-center text-[var(--text-sec)]"
                  >
                    No se encontraron productos en el catálogo.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((product) => (
                  <TableRow key={product.id} className="group cursor-pointer">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="w-9 h-9 rounded-lg object-cover flex-shrink-0 border border-[var(--border)]"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg flex-shrink-0 border border-[var(--border)] bg-[var(--card)] flex items-center justify-center opacity-30">
                            <ImageIcon size={16} />
                          </div>
                        )}
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors">
                              {product.name}
                            </span>
                            {product.brand && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                                <Award size={11} />
                                {product.brand.name}
                              </span>
                            )}
                            {product.classification === "SERVICIO" || product.isService ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full border border-amber-500/20">
                                <Wrench size={10} /> Servicio
                              </span>
                            ) : product.classification === "AGROQUIMICO" ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full border border-emerald-500/20">
                                <Sprout size={10} /> {product.agrochemicalType || "Agroquímico"}
                              </span>
                            ) : product.classification === "VETERINARIO" ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 dark:text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded-full border border-purple-500/20">
                                <Stethoscope size={10} /> {product.veterinaryType || "Veterinario"}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-[10px] font-mono font-bold opacity-40 uppercase tracking-tighter text-[var(--text-sec)]">
                            {product.internalCode ||
                              product.barcode ||
                              "SIN-CÓDIGO"}
                          </span>
                          {product.nearestExpirationDate &&
                            (() => {
                              const days = Math.ceil(
                                (new Date(
                                  product.nearestExpirationDate,
                                ).getTime() -
                                  Date.now()) /
                                  86400000,
                              );
                              return (
                                <span
                                  className={`text-[9px] font-bold ${days < 0 ? "text-red-500" : days <= 30 ? "text-amber-500" : "opacity-40"}`}
                                >
                                  {days < 0 ? "Vencido" : "Vence"}:{" "}
                                  {new Date(
                                    product.nearestExpirationDate,
                                  ).toLocaleDateString()}
                                </span>
                              );
                            })()}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 items-start">
                        <Badge
                          variant="secondary"
                          className="font-bold tracking-tight"
                        >
                          {product.category?.name || "General"}
                        </Badge>
                        {product.subcategory && (
                          <span className="text-[9px] font-bold opacity-50 text-[var(--text-sec)] pl-1">
                            {product.subcategory.name}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-mono font-bold text-[var(--text-sec)]">
                        {product.unit?.replace("_", " ")}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end">
                        <span className="font-black text-[var(--primary)] text-base">
                          ${getPublicPrice(product.prices)}
                        </span>
                        <span className="text-[9px] font-bold opacity-40 text-[var(--text-sec)]">
                          / {product.unit?.replace("_", " ")}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-center">
                        <Badge
                          onClick={() => handleToggleActive(product.id)}
                          variant={product.isActive ? "success" : "destructive"}
                          className="cursor-pointer hover:scale-105 transition-all px-2"
                        >
                          <div
                            className={cn(
                              "size-1.5 rounded-full bg-current mr-1.5",
                              product.isActive && "animate-pulse",
                            )}
                          />
                          {product.isActive ? "Activo" : "Inactivo"}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-1 transition-all">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openDialog(product)}
                          className="h-8 w-8 text-[var(--primary)] hover:bg-[var(--primary)]/10 rounded-lg"
                          title="Editar"
                        >
                          <Edit size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openCopyDialog(product)}
                          className="h-8 w-8 text-[var(--primary)] hover:bg-[var(--primary)]/10 rounded-lg"
                          title="Copiar Item"
                        >
                          <Copy size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSalesHistoryProduct({ id: product.id, name: product.name });
                          }}
                          className="h-8 w-8 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg"
                          title="Historial de Ventas"
                        >
                          <History size={16} />
                        </Button>
                        {isOwner && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteProduct(product.id)}
                            className="h-8 w-8 text-red-500 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 size={16} />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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

      <Dialog
        open={isDialogOpen}
        onOpenChange={(o) =>
          o ? setIsDialogOpen(true) : confirmExit(() => setIsDialogOpen(false))
        }
      >
        <DialogContent
          className="sm:max-w-7xl w-full max-h-[95vh] overflow-y-auto custom-scrollbar"
          style={{
            backgroundColor: "var(--card)",
            borderColor: "var(--border)",
            color: "var(--text-main)",
          }}
        >
          <DialogHeader className="px-2 flex flex-row items-center justify-between">
            <DialogTitle
              style={{ color: "var(--text-main)" }}
              className="text-2xl font-black"
            >
              {editingProduct ? "Editar Producto" : "Nuevo Producto"}
            </DialogTitle>
            {editingProduct && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setSalesHistoryProduct({
                    id: editingProduct.id,
                    name: editingProduct.name,
                  })
                }
                className="gap-1.5 text-xs text-indigo-600 border-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 mr-6"
              >
                <History size={14} />
                Historial de Ventas
              </Button>
            )}
          </DialogHeader>

          <form
            onSubmit={handleSubmit(onSubmitProduct)}
            className="space-y-6 mt-4 px-2"
          >
            {/* 1. SECCIÓN PRINCIPAL: IDENTIFICACIÓN Y CLASIFICACIÓN (Ancho completo) */}
            <div className="p-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/40 space-y-6">
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                {/* Photo upload */}
                <div className="space-y-2 shrink-0">
                  <Label className="text-sm font-bold">Foto</Label>
                  <label className="block cursor-pointer">
                    <input
                      type="file"
                      accept="image/jpg,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleProductImageUpload(f);
                        e.target.value = "";
                      }}
                    />
                    <div className="relative w-28 h-28 rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--card)] flex items-center justify-center overflow-hidden hover:border-[var(--primary)] transition-colors group">
                      {productImageUrl ? (
                        <>
                          <img
                            src={productImageUrl}
                            alt="Vista previa"
                            className="w-full h-full object-contain"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1">
                            <Upload size={16} className="text-white" />
                            <span className="text-white text-[10px] font-bold">
                              Cambiar
                            </span>
                          </div>
                        </>
                      ) : uploadingImage ? (
                        <div className="flex flex-col items-center gap-2 opacity-60">
                          <div className="w-5 h-5 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-1 opacity-40 group-hover:opacity-70 transition-opacity px-2 text-center">
                          <Upload size={18} />
                          <span className="text-[9px] font-bold">
                            Subir foto
                          </span>
                        </div>
                      )}
                    </div>
                  </label>
                </div>

                <div className="space-y-2 flex-1 w-full">
                  <Label className="text-sm font-bold">
                    Nombre del {watchClassification === "SERVICIO" ? "Servicio" : "Producto"}{" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    {...register("name")}
                    placeholder={
                      watchClassification === "SERVICIO"
                        ? "Ej. Asesoría técnica en campo, Flete, Mano de obra..."
                        : watchClassification === "AGROQUIMICO"
                          ? "Ej. Karate con Zeon 5 CS, Glifosato 480 SL..."
                          : watchClassification === "VETERINARIO"
                            ? "Ej. Ivermectina 1%, Oxitetraciclina L.A...."
                            : "Ej. Fertilizante 18-46-0, Machete Corneta 18\"..."
                    }
                    className="h-11 rounded-xl bg-[var(--card)] font-semibold text-base"
                  />
                  <p className="text-[10px] opacity-60 ml-1">
                    JPG, PNG o WEBP · máx 5 MB (opcional)
                  </p>
                </div>
              </div>

              {/* CLASIFICADOR DINÁMICO DE ÍTEM (Directamente debajo del nombre) */}
              <ProductTechnicalFields
                classification={watchClassification}
                onChangeClassification={(c) => {
                  setValue("classification", c, { shouldDirty: true });
                  const isS = c === "SERVICIO";
                  setValue("isService", isS, { shouldDirty: true });
                  if (isS) {
                    setValue("trackStock", false, { shouldDirty: true });
                    const currPrice = watch("prices")?.[0]?.price;
                    if (!watch("servicePrice") && currPrice) {
                      setValue("servicePrice", String(currPrice), { shouldDirty: true });
                    }
                  }
                }}
                chemicalFamily={watch("chemicalFamily") || ""}
                agrochemicalType={watch("agrochemicalType") || ""}
                formulation={watch("formulation") || ""}
                dosage={watch("dosage") || ""}
                veterinaryType={watch("veterinaryType") || ""}
                targetSpecies={watch("targetSpecies") || ""}
                activeIngredients={watch("activeIngredients") || ""}
                technicalNotes={watch("technicalNotes") || ""}
                onChangeTechnical={(field, val) => setValue(field as any, val, { shouldDirty: true })}
                serviceType={watch("serviceType") || "INGRESO"}
                fixedCommission={watch("fixedCommission") || ""}
                servicePrice={watch("servicePrice") || ""}
                onChangeService={(field, val) => {
                  setValue(field as any, val, { shouldDirty: true });
                  if (field === "servicePrice") {
                    setValue("prices.0.price", val, { shouldDirty: true });
                  }
                }}
              />
            </div>

            {/* 2. CAMPOS RESTANTES: SERVICIO vs PRODUCTO ALMACENABLE */}
            {watchClassification === "SERVICIO" ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-in fade-in">
                {/* Columna Izquierda: Información Básica del Servicio */}
                <div className="p-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] space-y-5">
                  <p className="text-xs font-black uppercase tracking-widest text-[var(--text-sec)]">
                    Datos Generales del Servicio
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-sm font-bold">Código Interno (Opcional)</Label>
                      <Input
                        {...register("internalCode")}
                        placeholder="SRV-001"
                        className="h-11 rounded-xl bg-[var(--surface)]"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-bold">Categoría (Opcional)</Label>
                      <Select
                        value={watch("categoryId")}
                        onValueChange={(v) => setValue("categoryId", v, { shouldDirty: true })}
                      >
                        <SelectTrigger className="h-11 rounded-xl bg-[var(--surface)]">
                          <SelectValue placeholder="Sin categoría" />
                        </SelectTrigger>
                        <SelectContent>
                          {categories.map((c) => (
                            <SelectItem key={c.id} value={String(c.id)}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-sm font-bold">Descripción o Alcance del Servicio</Label>
                    <Textarea
                      {...register("description")}
                      placeholder="Describe las condiciones, alcance o detalles del servicio..."
                      className="rounded-xl bg-[var(--surface)] min-h-[140px]"
                    />
                  </div>
                </div>

                {/* Columna Derecha: Tarjeta Informativa / Resumen */}
                <div className="p-6 rounded-2xl border border-amber-500/20 bg-amber-500/5 flex flex-col justify-between space-y-6">
                  <div className="space-y-3">
                    <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20 inline-block">
                      Servicio sin inventario físico
                    </span>
                    <h3 className="text-lg font-black text-[var(--text-main)]">
                      {watch("name") || "Nuevo Servicio"}
                    </h3>
                    <p className="text-xs text-[var(--text-sec)] leading-relaxed">
                      Este servicio se registrará contablemente sin descontar ni rastrear existencias de inventario físico. Puede utilizarse directamente en Cotizaciones, Punto de Venta y Facturación.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[var(--card)] border border-[var(--border)]">
                    <div>
                      <p className="text-[10px] font-bold uppercase opacity-60 text-[var(--text-sec)]">
                        Tipo de Servicio
                      </p>
                      <p className="text-sm font-black text-[var(--text-main)] mt-0.5">
                        {watch("serviceType") === "SALIDA" ? "Salida de Caja (Pago/Gasto)" : "Ingreso a Caja (Cobro)"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase opacity-60 text-[var(--text-sec)]">
                        Tarifa / Precio
                      </p>
                      <p className="text-base font-black text-amber-600 dark:text-amber-400 mt-0.5">
                        ${Number(watch("servicePrice") || 0).toFixed(2)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* PRODUCTO ALMACENABLE (ESTÁNDAR, AGROQUÍMICO O VETERINARIO) */
              <div className="space-y-6">
                {/* BLOQUE SUPERIOR: INFORMACIÓN GENERAL (2 COLUMNAS BALANCEADAS — #24) */}
                <div className="p-6 rounded-2xl border border-[var(--border)] bg-transparent space-y-5">
                  <p className="text-xs font-black uppercase tracking-widest opacity-60 text-[var(--text-sec)]">
                    Información General
                  </p>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                    {/* Columna Izquierda: Códigos, Categoría, Marca y Proveedores */}
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 [&>div]:min-w-0">
                        <div className="space-y-2">
                          <Label className="text-sm font-bold">
                            Código Interno
                          </Label>
                          <Input
                            {...register("internalCode")}
                            placeholder="FERT-001"
                            className="h-11 rounded-xl bg-[var(--card)]"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-sm font-bold">
                            Código de Barras
                          </Label>
                          <Input
                            {...register("barcode")}
                            placeholder="7501234567890"
                            className="h-11 rounded-xl bg-[var(--card)]"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-sm font-bold">
                            Unidad <span className="text-red-500">*</span>
                          </Label>
                          <Select
                            value={watch("unit")}
                            onValueChange={(v) => setValue("unit", v)}
                          >
                            <SelectTrigger className="h-11 rounded-xl bg-[var(--card)]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {UNITS.map((u) => (
                                <SelectItem key={u} value={u}>
                                  {u?.replace("_", " ")}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 [&>div]:min-w-0">
                        <div className="space-y-2">
                          <Label className="text-sm font-bold">Categoría</Label>
                          <Select
                            value={watch("categoryId")}
                            onValueChange={(v) => setValue("categoryId", v)}
                          >
                            <SelectTrigger className="h-11 rounded-xl bg-[var(--card)]">
                              <SelectValue placeholder="Sin categoría" />
                            </SelectTrigger>
                            <SelectContent>
                              {categories.map((c) => (
                                <SelectItem key={c.id} value={String(c.id)}>
                                  {c.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label className="text-sm font-bold">Subcategoría</Label>
                          <Select
                            value={watch("subcategoryId")}
                            onValueChange={(v) => setValue("subcategoryId", v)}
                            disabled={!watchCategoryId}
                          >
                            <SelectTrigger className="h-11 rounded-xl bg-[var(--card)]">
                              <SelectValue
                                placeholder={
                                  watchCategoryId
                                    ? "Sin subcategoría"
                                    : "Elige categoría"
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {availableSubcategories.map((s) => (
                                <SelectItem key={s.id} value={String(s.id)}>
                                  {s.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        {!editingProduct && (
                          <div className="space-y-2">
                            <Label className="text-sm font-bold whitespace-nowrap">
                              Fecha de Vencimiento
                            </Label>
                            <Input
                              type="date"
                              {...register("expirationDate")}
                              className="h-11 rounded-xl bg-[var(--card)]"
                            />
                            <p className="text-[10px] opacity-60 ml-1">
                              Opcional. Aplica solo al lote inicial.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Marca */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm font-bold flex items-center gap-1.5">
                            <Award size={15} className="text-amber-600" />
                            Marca
                          </Label>
                          {watchBrandId && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                                {brands.find((b) => String(b.id) === watchBrandId)?.name || "Marca seleccionada"}
                              </span>
                              <button
                                type="button"
                                onClick={() => setValue("brandId", "")}
                                className="text-muted-foreground hover:text-red-500 p-0.5 rounded text-xs"
                                title="Quitar marca"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--card)] space-y-3">
                          {brands.length > 0 && (
                            <div className="relative">
                              <Search
                                size={14}
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                              />
                              <Input
                                value={brandFilterQuery}
                                onChange={(e) => setBrandFilterQuery(e.target.value)}
                                placeholder="Buscar marcas por nombre..."
                                className="h-8 pl-8 pr-8 text-xs rounded-lg bg-[var(--bg)] border-[var(--border)]"
                              />
                              {brandFilterQuery && (
                                <button
                                  type="button"
                                  onClick={() => setBrandFilterQuery("")}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded"
                                  title="Limpiar búsqueda"
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto pr-1">
                            {brands.length === 0 ? (
                              <p className="text-[10px] opacity-50 py-1">
                                Sin marcas registradas todavía. Puedes agregar una abajo.
                              </p>
                            ) : filteredFormBrands.length === 0 ? (
                              <div className="py-2 text-center w-full">
                                <p className="text-xs text-[var(--text-sec)]">
                                  No se encontraron marcas con "{brandFilterQuery}".
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setBrandFilterQuery("")}
                                  className="text-xs text-[var(--primary)] hover:underline mt-1 font-medium"
                                >
                                  Ver todas las marcas
                                </button>
                              </div>
                            ) : (
                              filteredFormBrands.map((b) => {
                                const selected = watchBrandId === String(b.id);
                                return (
                                  <button
                                    type="button"
                                    key={b.id}
                                    onClick={() => setValue("brandId", selected ? "" : String(b.id))}
                                    className={cn(
                                      "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors",
                                      selected
                                        ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                                        : "bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:border-amber-500 hover:text-foreground",
                                    )}
                                  >
                                    {selected && <Check size={11} className="stroke-[3]" />}
                                    {b.name}
                                  </button>
                                );
                              })
                            )}
                          </div>
                          <div className="flex gap-2 pt-2 border-t border-[var(--border)]">
                            <Input
                              value={quickBrandName}
                              onChange={(e) => setQuickBrandName(e.target.value)}
                              placeholder="Nueva marca rápida..."
                              className="h-8 text-xs rounded-lg"
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleQuickAddBrand();
                                }
                              }}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 shrink-0"
                              onClick={handleQuickAddBrand}
                              title="Crear y asignar marca rápida"
                            >
                              <Plus size={14} className="mr-1" />
                              Agregar
                            </Button>
                          </div>
                        </div>
                        <p className="text-[10px] opacity-60 ml-1">
                          Asigna la marca comercial para facilitar la búsqueda y clasificación de productos.
                        </p>
                      </div>

                      {/* Proveedores */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm font-bold flex items-center gap-1.5">
                            <Truck size={15} className="text-sky-600" />
                            Proveedores
                          </Label>
                          {watchSupplierIds.length > 0 && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-500/20">
                              {watchSupplierIds.length} seleccionado{watchSupplierIds.length !== 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--card)] space-y-3">
                          {watchSupplierIds.length > 0 && (
                            <div className="space-y-1.5">
                              {watchSupplierIds.map((sid) => {
                                const link = editingProduct?.suppliers?.find((s) => String(s.supplierId) === sid);
                                const name = link?.supplier.name || suppliers.find((s) => String(s.id) === sid)?.name || `Proveedor #${sid}`;
                                return (
                                  <div key={sid} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-sky-500/5 border border-sky-500/20">
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold truncate">{name}</p>
                                      <p className="text-[10px] text-[var(--text-sec)]">
                                        {link?.lastPurchaseAt
                                          ? `Última compra: ${new Date(link.lastPurchaseAt).toLocaleDateString()}${link.lastPurchaseCost != null ? ` · $${Number(link.lastPurchaseCost).toFixed(2)}` : ""}`
                                          : link
                                            ? "Asignado manualmente"
                                            : "Se agregará al guardar"}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => toggleSupplier(sid)}
                                      className="text-muted-foreground hover:text-red-500 p-0.5 rounded shrink-0"
                                      title="Quitar proveedor"
                                    >
                                      <X size={13} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {suppliers.length > 0 && (
                            <div className="relative">
                              <Search
                                size={14}
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                              />
                              <Input
                                value={supplierFilterQuery}
                                onChange={(e) => setSupplierFilterQuery(e.target.value)}
                                placeholder="Buscar proveedores por nombre..."
                                className="h-8 pl-8 pr-8 text-xs rounded-lg bg-[var(--bg)] border-[var(--border)]"
                              />
                              {supplierFilterQuery && (
                                <button
                                  type="button"
                                  onClick={() => setSupplierFilterQuery("")}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded"
                                  title="Limpiar búsqueda"
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto pr-1">
                            {suppliers.length === 0 ? (
                              <p className="text-[10px] opacity-50 py-1">
                                Sin proveedores registrados todavía. Regístralos en Compras a Proveedores.
                              </p>
                            ) : filteredFormSuppliers.length === 0 ? (
                              <p className="text-xs text-[var(--text-sec)] py-2 w-full text-center">
                                No se encontraron proveedores con "{supplierFilterQuery}".
                              </p>
                            ) : (
                              filteredFormSuppliers.map((s) => {
                                const selected = watchSupplierIds.includes(String(s.id));
                                return (
                                  <button
                                    type="button"
                                    key={s.id}
                                    onClick={() => toggleSupplier(String(s.id))}
                                    className={cn(
                                      "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors",
                                      selected
                                        ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                                        : "bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:border-sky-500 hover:text-foreground",
                                    )}
                                  >
                                    {selected && <Check size={11} className="stroke-[3]" />}
                                    {s.name}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                        <p className="text-[10px] opacity-60 ml-1">
                          Puedes asignar varios. Al recibir una compra, su proveedor se agrega aquí automáticamente.
                        </p>
                      </div>
                    </div>

                    {/* Columna Derecha: Etiquetas y Descripción (BLANCO → CAFÉ) */}
                    <div className="space-y-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm font-bold flex items-center gap-1.5">
                            <Tag size={15} className="text-[var(--primary)]" />
                            Etiquetas
                          </Label>
                          {watchTagIds.length > 0 && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20">
                              {watchTagIds.length} seleccionada{watchTagIds.length !== 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--card)] space-y-3">
                          {tags.length > 0 && (
                            <div className="relative">
                              <Search
                                size={14}
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                              />
                              <Input
                                value={tagFilterQuery}
                                onChange={(e) => setTagFilterQuery(e.target.value)}
                                placeholder="Buscar etiquetas por nombre..."
                                className="h-8 pl-8 pr-8 text-xs rounded-lg bg-[var(--bg)] border-[var(--border)]"
                              />
                              {tagFilterQuery && (
                                <button
                                  type="button"
                                  onClick={() => setTagFilterQuery("")}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded"
                                  title="Limpiar búsqueda"
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pr-1">
                            {tags.length === 0 ? (
                              <p className="text-[10px] opacity-50 py-1">
                                Sin etiquetas registradas todavía.
                              </p>
                            ) : filteredFormTags.length === 0 ? (
                              <div className="py-2 text-center w-full">
                                <p className="text-xs text-[var(--text-sec)]">
                                  No se encontraron etiquetas con "{tagFilterQuery}".
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setTagFilterQuery("")}
                                  className="text-xs text-[var(--primary)] hover:underline mt-1 font-medium"
                                >
                                  Ver todas las etiquetas
                                </button>
                              </div>
                            ) : (
                              filteredFormTags.map((t) => {
                                const selected = watchTagIds.includes(String(t.id));
                                return (
                                  <button
                                    type="button"
                                    key={t.id}
                                    onClick={() => toggleTag(String(t.id))}
                                    className={cn(
                                      "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors",
                                      selected
                                        ? "bg-[var(--primary)] text-white border-[var(--primary)] shadow-sm"
                                        : "bg-transparent border-[var(--border)] text-[var(--text-sec)] hover:border-[var(--primary)] hover:text-foreground",
                                    )}
                                  >
                                    {selected && <Check size={11} className="stroke-[3]" />}
                                    #{t.name}
                                  </button>
                                );
                              })
                            )}
                          </div>
                          <div className="flex gap-2 pt-2 border-t border-[var(--border)]">
                            <Input
                              value={quickTagName}
                              onChange={(e) => setQuickTagName(e.target.value)}
                              placeholder="Nueva etiqueta rápida..."
                              className="h-8 text-xs rounded-lg"
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleQuickAddTag();
                                }
                              }}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 shrink-0"
                              onClick={handleQuickAddTag}
                              title="Crear y asignar etiqueta rápida"
                            >
                              <Plus size={14} className="mr-1" />
                              Agregar
                            </Button>
                          </div>
                        </div>
                        <p className="text-[10px] opacity-60 ml-1">
                          Solo se usan para buscar el producto por descripción, no dividen visualmente el catálogo.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-sm font-bold">Descripción</Label>
                        <Textarea
                          {...register("description")}
                          placeholder="Describe brevemente el producto, características, usos o notas importantes..."
                          className="rounded-xl bg-[var(--card)] min-h-[180px]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* BLOQUE INFERIOR: PRECIOS E INVENTARIO (ROSA → VERDE — #25) */}
                <div className="p-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/30 space-y-6">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <div>
                      <p className="text-xs font-black uppercase tracking-widest text-[var(--primary)]">
                        PRECIOS E INVENTARIO
                      </p>
                      <p className="text-[11px] text-[var(--text-sec)] mt-0.5">
                        Costo de adquisición, lista de precios, presentaciones de venta y control de existencias.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                    {/* Columna Izquierda: Costo de Adquisición + Rastrear Inventario + Stock Inicial */}
                    <div className="space-y-6">
                      <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--card)] space-y-4">
                        <p className="text-xs font-black uppercase tracking-widest opacity-60 text-[var(--text-sec)]">
                          Costo de Adquisición
                        </p>
                        <div className="space-y-2">
                          <Label className="text-sm font-bold">
                            Costo Base de Adquisición
                          </Label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">
                              $
                            </span>
                            <Input
                              type="number"
                              step="0.0001"
                              {...register("baseCostPrice")}
                              placeholder="0.0000"
                              className="h-11 pl-7 rounded-xl bg-[var(--bg)] font-bold"
                            />
                          </div>
                          <p className="text-[10px] opacity-60 ml-1">
                            Costo original antes de impuestos (se conserva intacto al activar IVA o 1%).
                          </p>
                        </div>

                        {/* Controles activables: IVA + 1% (#30) */}
                        <div className="space-y-3 pt-2 border-t border-[var(--border)]">
                          <div className="flex items-center justify-between">
                            <div className="text-left">
                              <p className="text-sm font-bold">Agregar IVA ({(vatRate * 100).toFixed(0)}%)</p>
                              <p className="text-[10px] opacity-60">
                                Suma automáticamente el IVA al costo base
                              </p>
                            </div>
                            <Switch
                              checked={watchCostIncludesVat}
                              onCheckedChange={(v) => setValue("costIncludesVat", v, { shouldDirty: true })}
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <div className="text-left">
                              <p className="text-sm font-bold">Agregar 1%</p>
                              <p className="text-[10px] opacity-60">
                                Suma automáticamente el 1% de retención/percepción
                              </p>
                            </div>
                            <Switch
                              checked={watchCostIncludesRetention}
                              onCheckedChange={(v) => setValue("costIncludesRetention", v, { shouldDirty: true })}
                            />
                          </div>

                          {/* Opción compacta cuando IVA + 1% están ambos activos */}
                          {watchCostIncludesVat && watchCostIncludesRetention && (
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)]">
                                Cálculo del 1%:
                              </span>
                              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[10px] font-bold">
                                <button
                                  type="button"
                                  onClick={() => setValue("costTaxMode", "BASE", { shouldDirty: true })}
                                  className={cn(
                                    "px-2 py-1 rounded-md transition-colors cursor-pointer",
                                    watchCostTaxMode === "BASE"
                                      ? "bg-[var(--primary)] text-white"
                                      : "text-[var(--text-sec)] hover:text-[var(--text-main)]",
                                  )}
                                  title={`Ambos sobre el costo base: Base × ${(1 + vatRate + 0.01).toFixed(2)}`}
                                >
                                  Sobre base (+{(vatRate * 100 + 1).toFixed(0)}%)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setValue("costTaxMode", "COMPOUND", { shouldDirty: true })}
                                  className={cn(
                                    "px-2 py-1 rounded-md transition-colors cursor-pointer",
                                    watchCostTaxMode === "COMPOUND"
                                      ? "bg-[var(--primary)] text-white"
                                      : "text-[var(--text-sec)] hover:text-[var(--text-main)]",
                                  )}
                                  title="1% aplicado sobre el monto ya con IVA: Base × 1.13 × 1.01"
                                >
                                  Sobre IVA (compuesto)
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Resultado automático: Costo final de adquisición */}
                          {(computedCostBreakdown.base > 0 || watchCostIncludesVat || watchCostIncludesRetention) && (
                            <div className="p-3 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/5 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[10px] font-black uppercase tracking-wider text-[var(--primary)]">
                                  Costo Final de Adquisición
                                </p>
                                <p className="text-[10px] text-[var(--text-sec)] mt-0.5">
                                  Base ${computedCostBreakdown.base.toFixed(4)}
                                  {watchCostIncludesVat ? ` + IVA $${computedCostBreakdown.vatAmount.toFixed(4)}` : ""}
                                  {watchCostIncludesRetention ? ` + 1% $${computedCostBreakdown.retentionAmount.toFixed(4)}` : ""}
                                </p>
                              </div>
                              <p className="text-lg font-black text-[var(--primary)] shrink-0">
                                ${computedCostBreakdown.finalCost.toFixed(4)}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="pt-4 border-t border-[var(--border)]">
                          <div className="flex items-center justify-between">
                            <div className="text-left">
                              <p className="text-sm font-bold">Rastrear Inventario</p>
                              <p className="text-[10px] opacity-60">
                                {watchIsUniversal
                                  ? "Desactivado automáticamente por ser Producto Universal"
                                  : "Controlar entradas y salidas automáticamente"}
                              </p>
                            </div>
                            <Switch
                              checked={watchIsUniversal ? false : watchTrackStock}
                              disabled={watchIsUniversal}
                              onCheckedChange={(v) => setValue("trackStock", v)}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Sección Stock Inicial */}
                      {!editingProduct && watchTrackStock && !watchIsService && (
                        <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--card)] space-y-4">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-black uppercase tracking-widest opacity-60 text-[var(--text-sec)]">
                              Stock Inicial
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                appendStock({
                                  branchId: "",
                                  quantity: "",
                                  minStock: "",
                                })
                              }
                              className="h-8"
                            >
                              <Plus size={14} className="mr-1" /> Sucursal
                            </Button>
                          </div>

                          <div className="space-y-3">
                            {stockFields.map((field, i) => (
                              <div
                                key={field.id}
                                className="grid grid-cols-12 gap-2 items-end p-3 rounded-xl border bg-[var(--bg)] border-[var(--border)] relative group"
                              >
                                <div className="col-span-12 space-y-1">
                                  <Label className="text-[10px] font-bold opacity-50">
                                    Sucursal
                                  </Label>
                                  <Select
                                    value={watch(`stockRows.${i}.branchId`)}
                                    onValueChange={(v) =>
                                      setValue(`stockRows.${i}.branchId`, v)
                                    }
                                  >
                                    <SelectTrigger className="h-9 rounded-lg">
                                      <SelectValue placeholder="Seleccionar..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {branches.map((b) => (
                                        <SelectItem key={b.id} value={String(b.id)}>
                                          {b.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="col-span-6 space-y-1">
                                  <Label className="text-[10px] font-bold opacity-50">
                                    Cant.
                                  </Label>
                                  <Input
                                    type="number"
                                    {...register(`stockRows.${i}.quantity`)}
                                    className="h-9 rounded-lg"
                                    placeholder="0"
                                  />
                                </div>
                                <div className="col-span-6 space-y-1">
                                  <Label className="text-[10px] font-bold opacity-50">
                                    Mín.
                                  </Label>
                                  <Input
                                    type="number"
                                    {...register(`stockRows.${i}.minStock`)}
                                    className="h-9 rounded-lg"
                                    placeholder="0"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeStock(i)}
                                  className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            ))}
                            {stockFields.length === 0 && (
                              <p className="text-[10px] text-center opacity-40 py-2">
                                Sin stock inicial (opcional)
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Columna Derecha: Precios de Venta + Unidades de Venta Adicionales */}
                    <div className="space-y-6">
                      {watchIsUniversal ? (
                        <div className="p-5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--card)]">
                          <p className="text-xs font-bold text-[var(--text-sec)]">
                            Este producto no lleva precio fijo — se ingresa cada vez
                            que se vende desde el POS.
                          </p>
                        </div>
                      ) : (
                        <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--card)] space-y-4">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-black uppercase tracking-widest opacity-60 text-[var(--text-sec)]">
                              Precios de Venta
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                appendPrice({
                                  priceType: "MAYOREO",
                                  branchId: "global",
                                  price: "",
                                })
                              }
                              className="h-8"
                            >
                              <Plus size={14} className="mr-1" /> Agregar Precio
                            </Button>
                          </div>

                          <div className="space-y-3">
                            {priceFields.map((field, i) => (
                              <div
                                key={field.id}
                                className="p-3 rounded-xl border bg-[var(--bg)] border-[var(--border)] relative group"
                              >
                                <div className="grid grid-cols-12 gap-2 sm:gap-3 items-end">
                                  <div className="col-span-5 sm:col-span-4 space-y-1">
                                    <Label className="text-[10px] font-bold uppercase opacity-50">
                                      Tipo
                                    </Label>
                                    <Select
                                      value={watch(`prices.${i}.priceType`)}
                                      onValueChange={(v) =>
                                        setValue(`prices.${i}.priceType`, v)
                                      }
                                    >
                                      <SelectTrigger className="h-9 rounded-lg">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {PRICE_TYPES.map((t) => (
                                          <SelectItem key={t} value={t}>
                                            {t?.replace("_", " ")}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div className="col-span-4 sm:col-span-4 space-y-1">
                                    <Label className="text-[10px] font-bold uppercase opacity-50">
                                      Sucursal
                                    </Label>
                                    <Select
                                      value={watch(`prices.${i}.branchId`)}
                                      onValueChange={(v) =>
                                        setValue(`prices.${i}.branchId`, v)
                                      }
                                    >
                                      <SelectTrigger className="h-9 rounded-lg">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="global">Global</SelectItem>
                                        {branches.map((b) => (
                                          <SelectItem key={b.id} value={String(b.id)}>
                                            {b.name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div className="col-span-3 sm:col-span-4 space-y-1">
                                    <Label className="text-[10px] font-bold uppercase opacity-50">
                                      Precio
                                    </Label>
                                    <div className="relative">
                                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-bold">
                                        $
                                      </span>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        {...register(`prices.${i}.price`)}
                                        className="h-9 pl-6 rounded-lg font-bold"
                                        placeholder="0.00"
                                      />
                                    </div>
                                  </div>
                                </div>
                                {(() => {
                                  const saleP = parseFloat(watch(`prices.${i}.price`) || "");
                                  const finalC = computedCostBreakdown.finalCost;
                                  if (!Number.isFinite(saleP) || saleP <= 0 || finalC <= 0) return null;
                                  const profit = saleP - finalC;
                                  const marginPct = (profit / finalC) * 100;
                                  return (
                                    <div className="mt-2 pt-1.5 border-t border-[var(--border)]/60 flex items-center justify-between text-[10px]">
                                      <span className="text-[var(--text-sec)]">
                                        Comparación vs Costo Final (${finalC.toFixed(4)})
                                      </span>
                                      <span className={cn("font-black", profit < 0 ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400")}>
                                        Margen: {marginPct.toFixed(1)}% ({profit >= 0 ? "+" : ""}${profit.toFixed(2)})
                                      </span>
                                    </div>
                                  );
                                })()}
                                {priceFields.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const priceId = watch(`prices.${i}.id`);
                                      if (priceId && editingProduct) {
                                        if (
                                          !confirm(
                                            "¿Eliminar este precio? Se aplicará inmediatamente.",
                                          )
                                        )
                                          return;
                                        try {
                                          await apiRequest(
                                            `/catalog/products/${editingProduct.id}/prices/${priceId}`,
                                            { method: "DELETE" },
                                          );
                                          toast.success("Precio eliminado");
                                        } catch (e: any) {
                                          toast.error(
                                            e.message || "Error al eliminar precio",
                                          );
                                          return;
                                        }
                                      }
                                      removePrice(i);
                                    }}
                                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg z-10 hover:scale-110"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Sección Unidades Secundarias */}
                      <div className="p-5 rounded-xl border border-[var(--border)] space-y-4 bg-[var(--card)]">
                        <div className="flex items-start justify-between flex-col sm:flex-row sm:items-center gap-3">
                          <div>
                            <p className="text-xs font-black uppercase tracking-widest opacity-60 text-[var(--text-sec)]">
                              Unidades de Venta Adicionales
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              Si vendes este producto en otras presentaciones (Ej. por
                              Caja, Docena, Arroba, etc.), agrégalas aquí.
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              appendUnit({
                                unit: "",
                                factor: "",
                                priceDetalle: "",
                                priceMayorista: "",
                                barcode: "",
                              })
                            }
                            className="rounded-full gap-2 border-[var(--border)] bg-transparent hover:bg-[var(--border)] shrink-0"
                          >
                            <Plus size={16} />
                            Agregar Presentación
                          </Button>
                        </div>
                        <div className="space-y-4">
                          {unitFields.map((field, i) => (
                            <div
                              key={field.id}
                              className="p-4 rounded-xl border bg-[var(--bg)] border-[var(--border)] space-y-4 relative group"
                            >
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <Label className="text-[10px] font-bold uppercase opacity-50 block">
                                    Nombre de la Presentación
                                  </Label>
                                  <Input
                                    type="text"
                                    {...register(`units.${i}.unit`)}
                                    className="h-9 rounded-lg font-bold"
                                    placeholder="Ej. CAJA, DOCENA, ARROBA..."
                                  />
                                </div>

                                <div className="flex flex-col gap-2 p-3 bg-[var(--surface)] rounded-xl border border-[var(--border)] border-dashed relative">
                                  <Label className="text-[9px] font-bold uppercase opacity-60 absolute -top-2 left-3 bg-[var(--card)] px-1.5">
                                    ¿Equivalencia?
                                  </Label>
                                  <p className="text-[10px] font-bold opacity-60 mt-1">
                                    1 {watch(`units.${i}.unit`) || "Nueva"} =
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <Input
                                      type="number"
                                      step="0.01"
                                      {...register(`units.${i}.factor`)}
                                      className="h-9 flex-1 min-w-0 text-center font-bold text-sm bg-[var(--card)] border-[var(--border)] focus-visible:ring-1 focus-visible:ring-[var(--border)] focus-visible:ring-offset-0"
                                      placeholder="0"
                                    />
                                    <span className="text-xs font-bold text-[var(--primary)] whitespace-nowrap shrink-0">
                                      {watch("unit") || "Base"}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                  <Label className="text-[10px] font-bold uppercase opacity-50 block">
                                    Precio (Detalle)
                                  </Label>
                                  <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-xs">
                                      $
                                    </span>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      {...register(`units.${i}.priceDetalle`)}
                                      className="h-9 pl-6 rounded-lg font-bold"
                                      placeholder="0.00"
                                    />
                                  </div>
                                  <p className="text-[9px] font-bold text-[var(--primary)] opacity-70 leading-none pt-0.5">
                                    Dejar vacío para auto-calcular
                                  </p>
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[10px] font-bold uppercase opacity-50 block">
                                    Precio (Mayorista)
                                  </Label>
                                  <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-xs">
                                      $
                                    </span>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      {...register(`units.${i}.priceMayorista`)}
                                      className="h-9 pl-6 rounded-lg font-bold"
                                      placeholder="0.00"
                                    />
                                  </div>
                                  <p className="text-[9px] font-bold text-[var(--primary)] opacity-70 leading-none pt-0.5">
                                    Dejar vacío para auto-calcular
                                  </p>
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[10px] font-bold uppercase opacity-50 block">
                                    Cód. Barras
                                  </Label>
                                  <Input
                                    type="text"
                                    {...register(`units.${i}.barcode`)}
                                    className="h-9 rounded-lg"
                                    placeholder="Opcional..."
                                  />
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={async () => {
                                  const unitId = watch(`units.${i}.id`);
                                  if (unitId && editingProduct) {
                                    if (
                                      !confirm(
                                        "¿Eliminar esta presentación? Se aplicará inmediatamente.",
                                      )
                                    )
                                      return;
                                  }
                                  removeUnit(i);
                                }}
                                className="absolute -top-3 -right-3 bg-red-500 text-white rounded-full p-2 shadow-md z-10 hover:scale-110 hover:bg-red-600 transition-all"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
          )}

            <DialogFooter className="pt-6 border-t border-[var(--border)] gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => confirmExit(() => setIsDialogOpen(false))}
                className="rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                variant="default"
                className="font-bold shadow-xl px-12 rounded-xl h-12"
              >
                {formLoading
                  ? "Guardando..."
                  : editingProduct
                    ? "Guardar Cambios"
                    : "Crear Producto"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Gestionar Categorías */}
      <Dialog
        open={isCatDialogOpen}
        onOpenChange={(o) =>
          o
            ? setIsCatDialogOpen(true)
            : confirmExit(() => setIsCatDialogOpen(false))
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gestionar Categorías</DialogTitle>
            <DialogDescription>
              Crea o elimina categorías para organizar tus productos.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-6">
            {/* Formulario Crear */}
            <form onSubmit={handleCreateCategory} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="catName">Nombre de la Nueva Categoría</Label>
                <div className="flex gap-2">
                  <Input
                    id="catName"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Ej: Fertilizantes..."
                    required
                  />
                  <Button
                    type="submit"
                    disabled={formLoading}
                    variant="default"
                    size="icon"
                  >
                    {formLoading ? "..." : <Plus size={18} />}
                  </Button>
                </div>
              </div>
            </form>

            <div className="space-y-3">
              <Label>Categorías Existentes</Label>
              <div
                className="max-h-[200px] overflow-y-auto rounded-xl border p-2 space-y-1"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              >
                {categories.length === 0 && (
                  <p
                    className="text-xs text-center py-4 opacity-50"
                    style={{ color: "var(--text-sec)" }}
                  >
                    Sin categorías registradas.
                  </p>
                )}
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between p-2 rounded-lg hover:bg-[var(--card)] transition-colors group"
                  >
                    <span
                      className="text-sm font-medium"
                      style={{ color: "var(--text-main)" }}
                    >
                      {cat.name}
                    </span>
                    <button
                      onClick={async () => {
                        if (!confirm(`¿Eliminar categoría "${cat.name}"?`))
                          return;
                        try {
                          await apiRequest(`/catalog/categories/${cat.id}`, {
                            method: "DELETE",
                          });
                          toast.success("Categoría eliminada");
                          fetchData();
                        } catch (err: any) {
                          toast.error(
                            err.message || "No se puede eliminar la categoría",
                          );
                        }
                      }}
                      className="p-1.5 rounded-md text-red-400 hover:text-red-600 hover:bg-red-50 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => confirmExit(() => setIsCatDialogOpen(false))}
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Gestionar Subcategorías */}
      <Dialog
        open={isSubcatDialogOpen}
        onOpenChange={(o) =>
          o
            ? setIsSubcatDialogOpen(true)
            : confirmExit(() => setIsSubcatDialogOpen(false))
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gestionar Subcategorías</DialogTitle>
            <DialogDescription>
              Divide una categoría en subcategorías (ej. Agroservicio → Tubería
              PVC, Concentrado, Agroquímicos).
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-6">
            <form onSubmit={handleCreateSubcategory} className="space-y-3">
              <div className="space-y-2">
                <Label>Categoría</Label>
                <Select
                  value={newSubcatCategoryId}
                  onValueChange={setNewSubcatCategoryId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona una categoría..." />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="subcatName">Nombre de la Subcategoría</Label>
                <div className="flex gap-2">
                  <Input
                    id="subcatName"
                    value={newSubcatName}
                    onChange={(e) => setNewSubcatName(e.target.value)}
                    placeholder="Ej: Tubería PVC..."
                    required
                  />
                  <Button
                    type="submit"
                    disabled={formLoading || !newSubcatCategoryId}
                    variant="default"
                    size="icon"
                  >
                    {formLoading ? "..." : <Plus size={18} />}
                  </Button>
                </div>
              </div>
            </form>

            <div className="space-y-3">
              <Label>Subcategorías Existentes</Label>
              <div
                className="max-h-[220px] overflow-y-auto rounded-xl border p-2 space-y-1"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              >
                {subcategories.length === 0 && (
                  <p
                    className="text-xs text-center py-4 opacity-50"
                    style={{ color: "var(--text-sec)" }}
                  >
                    Sin subcategorías registradas.
                  </p>
                )}
                {subcategories.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between p-2 rounded-lg hover:bg-[var(--card)] transition-colors group"
                  >
                    <div className="flex flex-col">
                      <span
                        className="text-sm font-medium"
                        style={{ color: "var(--text-main)" }}
                      >
                        {sub.name}
                      </span>
                      <span
                        className="text-[10px] opacity-50"
                        style={{ color: "var(--text-sec)" }}
                      >
                        {sub.category?.name ||
                          categories.find((c) => c.id === sub.categoryId)?.name}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteSubcategory(sub.id, sub.name)}
                      className="p-1.5 rounded-md text-red-400 hover:text-red-600 hover:bg-red-50 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => confirmExit(() => setIsSubcatDialogOpen(false))}
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Gestionar Marcas */}
      <Dialog
        open={isBrandDialogOpen}
        onOpenChange={(o) =>
          o
            ? setIsBrandDialogOpen(true)
            : confirmExit(() => setIsBrandDialogOpen(false))
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Award className="text-amber-500" size={20} />
              Gestionar Marcas
            </DialogTitle>
            <DialogDescription>
              Las marcas permiten clasificar y filtrar productos en el catálogo y punto de venta.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-6">
            <form onSubmit={handleCreateBrand} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="brandName">Nombre de la Nueva Marca</Label>
                <div className="flex gap-2">
                  <Input
                    id="brandName"
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    placeholder="Ej: Truper, Sika, Bellota..."
                    required
                  />
                  <Button
                    type="submit"
                    disabled={formLoading}
                    variant="default"
                    size="icon"
                  >
                    {formLoading ? "..." : <Plus size={18} />}
                  </Button>
                </div>
              </div>
            </form>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Marcas Existentes ({brands.length})</Label>
              </div>
              <div
                className="max-h-[220px] overflow-y-auto rounded-xl border p-2 space-y-1"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              >
                {brands.length === 0 && (
                  <p
                    className="text-xs text-center py-4 opacity-50"
                    style={{ color: "var(--text-sec)" }}
                  >
                    Sin marcas registradas.
                  </p>
                )}
                {brands.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between p-2 rounded-lg hover:bg-[var(--card)] transition-colors group"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                      <span
                        className="text-sm font-medium"
                        style={{ color: "var(--text-main)" }}
                      >
                        {b.name}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteBrand(b.id, b.name)}
                      className="p-1.5 rounded-md text-red-400 hover:text-red-600 hover:bg-red-50 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => confirmExit(() => setIsBrandDialogOpen(false))}
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Gestionar Etiquetas */}
      <Dialog
        open={isTagDialogOpen}
        onOpenChange={(o) =>
          o
            ? setIsTagDialogOpen(true)
            : confirmExit(() => setIsTagDialogOpen(false))
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gestionar Etiquetas</DialogTitle>
            <DialogDescription>
              Las etiquetas se usan solo para buscar productos por descripción
              (ej. "para tomate"), no dividen el catálogo visualmente.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-6">
            <form onSubmit={handleCreateTag} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="tagName">Nombre de la Nueva Etiqueta</Label>
                <div className="flex gap-2">
                  <Input
                    id="tagName"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="Ej: para tomate..."
                    required
                  />
                  <Button
                    type="submit"
                    disabled={formLoading}
                    variant="default"
                    size="icon"
                  >
                    {formLoading ? "..." : <Plus size={18} />}
                  </Button>
                </div>
              </div>
            </form>

            <div className="space-y-3">
              <Label>Etiquetas Existentes</Label>
              <div
                className="max-h-[200px] overflow-y-auto rounded-xl border p-2 space-y-1"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              >
                {tags.length === 0 && (
                  <p
                    className="text-xs text-center py-4 opacity-50"
                    style={{ color: "var(--text-sec)" }}
                  >
                    Sin etiquetas registradas.
                  </p>
                )}
                {tags.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between p-2 rounded-lg hover:bg-[var(--card)] transition-colors group"
                  >
                    <span
                      className="text-sm font-medium"
                      style={{ color: "var(--text-main)" }}
                    >
                      {t.name}
                    </span>
                    <button
                      onClick={() => handleDeleteTag(t.id, t.name)}
                      className="p-1.5 rounded-md text-red-400 hover:text-red-600 hover:bg-red-50 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => confirmExit(() => setIsTagDialogOpen(false))}
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog
        open={exitDialogOpen}
        onConfirm={confirmDiscard}
        onCancel={cancelDiscard}
      />

      <ProductSalesHistoryDialog
        open={!!salesHistoryProduct}
        onOpenChange={(open) => !open && setSalesHistoryProduct(null)}
        productId={salesHistoryProduct?.id ?? null}
        productName={salesHistoryProduct?.name}
      />
    </div>
  );
}
