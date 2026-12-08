import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router";
import {
  Search,
  FileText,
  CheckCircle2,
  AlertCircle,
  Eye,
  Trash2,
  Mail,
  X,
  RefreshCcw,
  Filter,
  Calendar as CalendarIcon,
  Download,
  FilePlus2,
  FileMinus2,
  Send,
  Hash,
  User,
  Package,
  Building2,
  RotateCcw,
  AlertTriangle,
  Check,
  Printer,
  FileDown,
  ExternalLink,
  UserCog,
} from "lucide-react";
import {
  getSalesHistory,
  voidSale,
  resendDteEmail,
  SaleResponse,
  sendNotaCredito,
  sendNotaDebito,
  requestMonthlyReport,
  emitSaleDte,
  DteKind,
  getSaleDetail,
  syncDteStatuses,
  fetchDtePdfBlob,
  DTE_SYNC_MAX_SALES,
} from "../services/sales.service";
import {
  getReturns,
  getReturnDetail,
  createReturn,
  updateReturnStatus,
  getReturnsBySale,
  ReturnResponse,
  ReturnFilters,
} from "../services/returns.service";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { cn } from "../components/ui/utils";
import { API_BASE_URL } from "../config/api";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Label } from "../components/ui/label";
import { ScrollArea } from "../components/ui/scroll-area";
import { NumberInput } from "../components/ui/number-input";
import { SmartFilter, FilterConfig } from "../components/ui/smart-filter";
import { PaginationBar } from "../components/ui/pagination";
import logoUrl from '../../assets/logo.png';
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "../components/ui/unsaved-changes-dialog";
import { CustomerDialog } from "../components/customers/CustomerDialog";
import { apiRequest } from "../config/api";
import { SystemConfigData } from "./SystemConfig";
import { printSaleTicket as printSaleTicketUtil, formatSaleItemName, formatComboBonusLinesHtml } from "../utils/printSaleTicket";
import { Checkbox } from "../components/ui/checkbox";
import {
  printSequentialSaleTickets,
  printSequentialFacturaSheets,
} from "../utils/printBatchDocuments";

const salesFilters: FilterConfig[] = [
  {
    id: "search",
    label: "Buscar Cliente / # Venta",
    type: "text",
    placeholder: "Ej. Consumidor...",
  },
  {
    id: "status",
    label: "Estado Venta",
    type: "category",
    options: [
      { label: "Completada", value: "COMPLETADA" },
      { label: "Cancelada", value: "CANCELADA" },
    ],
  },
  {
    id: "paymentMethod",
    label: "Método de Pago",
    type: "category",
    options: [
      { label: "Efectivo", value: "EFECTIVO" },
      { label: "Tarjeta", value: "TARJETA" },
      { label: "Transferencia", value: "TRANSFERENCIA" },
      { label: "Crédito", value: "CREDITO" },
      { label: "Contraentrega", value: "CONTRAENTREGA" },
    ],
  },
  { id: "date", label: "Fecha Específica", type: "date_range" },
];

export function SalesHistory() {
  const [sales, setSales] = useState<SaleResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [sysConfig, setSysConfig] = useState<SystemConfigData | null>(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  // Estados para Selección Múltiple y Acciones Masivas
  const [selectedSaleIds, setSelectedSaleIds] = useState<number[]>([]);
  const [openMenuSaleId, setOpenMenuSaleId] = useState<number | null>(null);

  const selectedSales = sales.filter((s) => selectedSaleIds.includes(s.id));
  const allVisibleSalesSelected =
    sales.length > 0 && sales.every((s) => selectedSaleIds.includes(s.id));
  const someVisibleSalesSelected = sales.some((s) =>
    selectedSaleIds.includes(s.id)
  );

  const toggleSelectAllSales = () => {
    if (allVisibleSalesSelected) {
      const visibleIds = new Set(sales.map((s) => s.id));
      setSelectedSaleIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const visibleIds = sales.map((s) => s.id);
      setSelectedSaleIds((prev) =>
        Array.from(new Set([...prev, ...visibleIds]))
      );
    }
  };

  const toggleSelectSale = (id: number) => {
    setSelectedSaleIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBatchPrintSaleTickets = async () => {
    if (selectedSales.length === 0) {
      toast.error("No hay ventas seleccionadas");
      return;
    }
    await printSequentialSaleTickets(selectedSales, sysConfig);
  };

  const handleBatchPrintDteSheets = async () => {
    if (selectedSales.length === 0) {
      toast.error("No hay facturas seleccionadas");
      return;
    }
    await printSequentialFacturaSheets(selectedSales);
  };

  // Tab state synced with search param
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(
    searchParams.get("tab") || "history",
  );

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab && (tab === "history" || tab === "returns")) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  useEffect(() => {
    apiRequest<SystemConfigData>("/system-config")
      .then(setSysConfig)
      .catch(() => {});
  }, []);

  // Abrir automáticamente el detalle de la venta si se especifica en la URL
  useEffect(() => {
    const openSaleIdParam = searchParams.get("openSaleId") || searchParams.get("saleId");
    if (openSaleIdParam && !isNaN(Number(openSaleIdParam))) {
      const saleIdNum = Number(openSaleIdParam);
      const next = new URLSearchParams(searchParams);
      next.delete("openSaleId");
      next.delete("saleId");
      setSearchParams(next, { replace: true });
      getSaleDetail(saleIdNum)
        .then((s) => {
          setSelectedSale(s);
          setDetailModalOpen(true);
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const statusFilter = searchParams.get("status") || "all";
  const paymentFilter = searchParams.get("paymentMethod") || "all";
  const dateFilter = searchParams.get("date") || "";
  const searchTerm = searchParams.get("search") || "";

  // Modales
  const [selectedSale, setSelectedSale] = useState<SaleResponse | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<any | null>(null);
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);

  // Void Modal
  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [voidForm, setVoidForm] = useState({
    motivoAnulacion: "",
    nombreResponsable: "",
    tipDocResponsable: "13",
    numDocResponsable: "",
    nombreSolicita: "",
    tipDocSolicita: "13",
    numDocSolicita: "",
  });
  const [voiding, setVoiding] = useState(false);

  // Email Modal
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  // Notas de Crédito/Débito
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteType, setNoteType] = useState<"CREDITO" | "DEBITO">("CREDITO");
  const [noteItems, setNoteItems] = useState<any[]>([]);
  const [sendingNote, setSendingNote] = useState(false);

  // Reporte Mensual
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportForm, setReportForm] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    email: "",
  });
  const [requestingReport, setRequestingReport] = useState(false);

  // Emisión de DTE
  const [emittingDteId, setEmittingDteId] = useState<number | null>(null);

  // Sincronización masiva de estados DTE y PDF oficial
  const [syncingDte, setSyncingDte] = useState(false);
  const [pdfLoadingId, setPdfLoadingId] = useState<number | null>(null);

  // --- Estados de Devoluciones ---
  const { user } = useAuth();
  // Anular ventas: solo propietario, administrador y supervisor (el servidor también lo valida)
  const canVoidSales = !!user?.roleId && user.roleId <= 3;
  // El ZIP mensual contiene todos los documentos fiscales: mismos roles (validado también en el servidor)
  const canRequestFiscalReport = canVoidSales;
  const [returnsList, setReturnsList] = useState<ReturnResponse[]>([]);
  const [returnsLoading, setReturnsLoading] = useState(true);
  const [returnsPagination, setReturnsPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  // Filtros de devoluciones
  const [retStatusFilter, setRetStatusFilter] = useState("all");
  const [retSaleIdFilter, setRetSaleIdFilter] = useState("");
  const [retStartDateFilter, setRetStartDateFilter] = useState("");
  const [retEndDateFilter, setRetEndDateFilter] = useState("");

  // Modales de devoluciones
  const [createReturnModalOpen, setCreateReturnModalOpen] = useState(false);
  const [detailReturnModalOpen, setDetailReturnModalOpen] = useState(false);

  // Selección de devolución
  const [selectedReturn, setSelectedReturn] = useState<ReturnResponse | null>(
    null,
  );

  // Flujo de creación de devolución
  const [searchSaleId, setSearchSaleId] = useState("");
  const [searchingSale, setSearchingSale] = useState(false);
  const [activeSale, setActiveSale] = useState<SaleResponse | null>(null);
  const [previousReturns, setPreviousReturns] = useState<ReturnResponse[]>([]);
  const [returnedMap, setReturnedMap] = useState<Record<number, number>>({});

  const [returnReason, setReturnReason] = useState<
    | "PRODUCTO_DEFECTUOSO"
    | "ERROR_EN_VENTA"
    | "CAMBIO_DE_PRODUCTO"
    | "INSATISFACCION_CLIENTE"
    | "OTRO"
  >("PRODUCTO_DEFECTUOSO");
  const [returnNotes, setReturnNotes] = useState("");
  const [itemsToReturn, setItemsToReturn] = useState<
    Array<{
      saleItemId: number;
      quantity: number;
      productName: string;
      maxQuantity: number;
      unitPrice: number;
      quantityPurchased: number;
    }>
  >([]);
  const [savingReturn, setSavingReturn] = useState(false);

  // Aprobación/Rechazo de devolución
  const [approvalNotes, setApprovalNotes] = useState("");
  const [emitCreditNote, setEmitCreditNote] = useState(false);
  const [submittingStatus, setSubmittingStatus] = useState(false);

  const canApprove = user?.roleId && user.roleId <= 3;

  const isDirty =
    (createReturnModalOpen &&
      (itemsToReturn.some((i) => Number(i.quantity) > 0) ||
        !!returnNotes.trim() ||
        returnReason !== "PRODUCTO_DEFECTUOSO")) ||
    (voidModalOpen &&
      (!!voidForm.motivoAnulacion.trim() ||
        !!voidForm.nombreResponsable.trim() ||
        !!voidForm.numDocResponsable.trim() ||
        !!voidForm.nombreSolicita.trim() ||
        !!voidForm.numDocSolicita.trim())) ||
    (noteModalOpen &&
      noteItems.some((i) => Number(i.adjustQuantity) !== Number(i.quantity))) ||
    (reportModalOpen && !!reportForm.email.trim());
  const { confirmExit, isOpen: exitDialogOpen, handleConfirm: confirmDiscard, handleCancel: cancelDiscard } = useUnsavedChangesGuard(isDirty);

  // Resetear a página 1 cuando el usuario busca o filtra
  useEffect(() => {
    setPagination((p) => (p.page === 1 ? p : { ...p, page: 1 }));
  }, [statusFilter, paymentFilter, dateFilter, searchTerm]);

  useEffect(() => {
    setReturnsPagination((p) => (p.page === 1 ? p : { ...p, page: 1 }));
  }, [retStatusFilter, retSaleIdFilter, retStartDateFilter, retEndDateFilter]);

  useEffect(() => {
    if (activeTab === "history") {
      const timer = setTimeout(() => {
        fetchSales();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [
    activeTab,
    pagination.page,
    statusFilter,
    paymentFilter,
    dateFilter,
    searchTerm,
  ]);

  useEffect(() => {
    if (activeTab === "returns") {
      const timer = setTimeout(() => {
        fetchReturns();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [
    activeTab,
    returnsPagination.page,
    retStatusFilter,
    retSaleIdFilter,
    retStartDateFilter,
    retEndDateFilter,
  ]);

  const fetchReturns = async () => {
    setReturnsLoading(true);
    try {
      const filters: ReturnFilters = {
        page: returnsPagination.page,
        limit: returnsPagination.limit,
      };
      if (retStatusFilter !== "all") filters.status = retStatusFilter;
      if (retSaleIdFilter) filters.saleId = Number(retSaleIdFilter);
      if (retStartDateFilter) filters.startDate = retStartDateFilter;
      if (retEndDateFilter) filters.endDate = retEndDateFilter;

      const res = await getReturns(filters);
      setReturnsList(res.data);
      setReturnsPagination({
        page: res.page,
        limit: res.limit,
        total: res.total,
        totalPages: res.totalPages,
      });
    } catch (error: any) {
      toast.error(error.message || "Error al cargar devoluciones");
    } finally {
      setReturnsLoading(false);
    }
  };

  const handleSearchSale = async () => {
    if (!searchSaleId) return;
    setSearchingSale(true);
    setActiveSale(null);
    setPreviousReturns([]);
    setReturnedMap({});
    setItemsToReturn([]);

    try {
      const sale = await getSaleDetail(Number(searchSaleId));
      if (!sale) {
        toast.error("La venta especificada no existe");
        return;
      }
      if (sale.status !== "COMPLETADA") {
        toast.error(
          "Solo se pueden registrar devoluciones de ventas en estado COMPLETADA",
        );
        return;
      }

      const history = await getReturnsBySale(sale.id);
      setPreviousReturns(history);

      const returned: Record<number, number> = {};
      history
        .filter((r) => r.status === "APROBADA" || r.status === "COMPLETADA")
        .forEach((r) => {
          r.items.forEach((ri) => {
            returned[ri.saleItemId] =
              (returned[ri.saleItemId] || 0) + Number(ri.quantity);
          });
        });
      setReturnedMap(returned);

      if (sale.items) {
        const initialItems = sale.items.map((item) => {
          const qtyDevuelta = returned[item.id] || 0;
          const maxQty = Number(item.quantity) - qtyDevuelta;
          return {
            saleItemId: item.id,
            quantity: 0,
            productName: item.customName || item.product?.name || "Producto Desconocido",
            maxQuantity: maxQty,
            unitPrice: Number(item.unitPrice),
            quantityPurchased: Number(item.quantity),
          };
        });
        setItemsToReturn(initialItems);
      }

      setActiveSale(sale);
      toast.success("Venta encontrada y cargada correctamente");
    } catch (error: any) {
      toast.error(error.message || "Error al buscar la venta");
    } finally {
      setSearchingSale(false);
    }
  };

  const handleCreateReturnSubmit = async () => {
    if (!activeSale) return;

    const itemsFiltered = itemsToReturn
      .filter((item) => item.quantity > 0)
      .map((item) => ({
        saleItemId: item.saleItemId,
        quantity: item.quantity,
      }));

    if (itemsFiltered.length === 0) {
      toast.error(
        "Debe seleccionar al menos un producto con cantidad a devolver mayor a 0",
      );
      return;
    }

    setSavingReturn(true);
    try {
      await createReturn({
        saleId: activeSale.id,
        reason: returnReason,
        notes: returnNotes,
        items: itemsFiltered,
      });

      toast.success("Solicitud de devolución registrada en estado PENDIENTE");
      setCreateReturnModalOpen(false);
      resetCreateFlow();
      fetchReturns();
    } catch (error: any) {
      toast.error(error.message || "Error al registrar la devolución");
    } finally {
      setSavingReturn(false);
    }
  };

  const resetCreateFlow = () => {
    setSearchSaleId("");
    setActiveSale(null);
    setPreviousReturns([]);
    setReturnedMap({});
    setItemsToReturn([]);
    setReturnReason("PRODUCTO_DEFECTUOSO");
    setReturnNotes("");
  };

  const handleOpenReturnDetail = async (ret: ReturnResponse) => {
    try {
      const fullDetail = await getReturnDetail(ret.id);
      setSelectedReturn(fullDetail);
      setApprovalNotes("");
      const hasOriginalDte = !!fullDetail.sale?.dteResponse?.codigoGeneracion;
      setEmitCreditNote(hasOriginalDte);
      setDetailReturnModalOpen(true);
    } catch (error: any) {
      toast.error("Error al cargar los detalles de la devolución");
    }
  };

  const handleUpdateReturnStatus = async (
    newStatus: "APROBADA" | "RECHAZADA",
  ) => {
    if (!selectedReturn) return;
    if (newStatus === "RECHAZADA" && !approvalNotes.trim()) {
      toast.error(
        "Por favor especifique el motivo del rechazo en el campo de notas",
      );
      return;
    }

    setSubmittingStatus(true);
    try {
      await updateReturnStatus(selectedReturn.id, {
        status: newStatus,
        notes: approvalNotes,
        emitCreditNote: newStatus === "APROBADA" ? emitCreditNote : false,
      });

      toast.success(
        `Solicitud de devolución ${newStatus === "APROBADA" ? "aprobada" : "rechazada"} con éxito`,
      );
      setDetailReturnModalOpen(false);
      fetchReturns();
    } catch (error: any) {
      toast.error(
        error.message || "Error al actualizar el estado de la devolución",
      );
    } finally {
      setSubmittingStatus(false);
    }
  };

  const resetReturnsFilters = () => {
    setRetStatusFilter("all");
    setRetSaleIdFilter("");
    setRetStartDateFilter("");
    setRetEndDateFilter("");
    setReturnsPagination((p) => ({ ...p, page: 1 }));
  };

  const getReasonBadge = (reason: string) => {
    const reasonsMap: Record<string, string> = {
      PRODUCTO_DEFECTUOSO: "Defectuoso",
      ERROR_EN_VENTA: "Error Venta",
      CAMBIO_DE_PRODUCTO: "Cambio Prod.",
      INSATISFACCION_CLIENTE: "Insatisfacción",
      OTRO: "Otro",
    };
    return reasonsMap[reason] || reason;
  };

  const getReturnStatusBadge = (status: string) => {
    switch (status) {
      case "PENDIENTE":
        return (
          <Badge
            variant="outline"
            className="bg-amber-500/10 text-amber-500 border-amber-500/20 font-bold"
          >
            Pendiente
          </Badge>
        );
      case "APROBADA":
        return (
          <Badge
            variant="outline"
            className="bg-blue-500/10 text-blue-500 border-blue-500/20 font-bold"
          >
            Aprobada
          </Badge>
        );
      case "COMPLETADA":
        return (
          <Badge
            variant="outline"
            className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 font-bold"
          >
            Completada
          </Badge>
        );
      case "RECHAZADA":
        return (
          <Badge
            variant="outline"
            className="bg-rose-500/10 text-rose-500 border-rose-500/20 font-bold"
          >
            Rechazada
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const handleInitiateReturn = async (sale: SaleResponse) => {
    setSearchingSale(true);
    setActiveSale(null);
    setPreviousReturns([]);
    setReturnedMap({});
    setItemsToReturn([]);

    handleTabChange("returns");
    setCreateReturnModalOpen(true);
    setSearchSaleId(String(sale.id));

    try {
      const fullSale = await getSaleDetail(sale.id);
      if (fullSale.status !== "COMPLETADA") {
        toast.error(
          "Solo se pueden registrar devoluciones de ventas en estado COMPLETADA",
        );
        setCreateReturnModalOpen(false);
        return;
      }

      const history = await getReturnsBySale(fullSale.id);
      setPreviousReturns(history);

      const returned: Record<number, number> = {};
      history
        .filter((r) => r.status === "APROBADA" || r.status === "COMPLETADA")
        .forEach((r) => {
          r.items.forEach((ri) => {
            returned[ri.saleItemId] =
              (returned[ri.saleItemId] || 0) + Number(ri.quantity);
          });
        });
      setReturnedMap(returned);

      if (fullSale.items) {
        const initialItems = fullSale.items.map((item) => {
          const qtyDevuelta = returned[item.id] || 0;
          const maxQty = Number(item.quantity) - qtyDevuelta;
          return {
            saleItemId: item.id,
            quantity: 0,
            productName: item.customName || item.product?.name || "Producto Desconocido",
            maxQuantity: maxQty,
            unitPrice: Number(item.unitPrice),
            quantityPurchased: Number(item.quantity),
          };
        });
        setItemsToReturn(initialItems);
      }

      setActiveSale(fullSale);
      toast.success(
        `Cargando ítems de la venta #${sale.id.toString().padStart(6, "0")}`,
      );
    } catch (error: any) {
      toast.error(error.message || "Error al buscar la venta");
      setCreateReturnModalOpen(false);
    } finally {
      setSearchingSale(false);
    }
  };

  const fetchSales = async () => {
    setLoading(true);
    try {
      const filters: any = { page: pagination.page, limit: pagination.limit };
      if (statusFilter !== "all") filters.status = statusFilter;
      if (paymentFilter !== "all") filters.paymentMethod = paymentFilter;
      if (dateFilter) filters.fecha = dateFilter;
      if (searchTerm) filters.search = searchTerm;

      const res = await getSalesHistory(filters);
      setSales(res.data);
      setPagination({
        page: res.page,
        limit: res.limit,
        total: res.total,
        totalPages: res.totalPages,
      });
    } catch (error) {
      toast.error("Error al cargar historial de ventas");
    } finally {
      setLoading(false);
    }
  };

  // Solo las ventas con DTE procesado requieren los datos de invalidación ante Hacienda
  const saleNeedsDteVoid = selectedSale?.dteResponse?.estado === "PROCESADO";

  const handleVoidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale) return;
    setVoiding(true);
    try {
      await voidSale(selectedSale.id, voidForm);
      toast.success(saleNeedsDteVoid ? "Factura anulada correctamente" : "Venta anulada correctamente");
      setVoidModalOpen(false);
      fetchSales();
    } catch (error: any) {
      toast.error(error.message || "Error al anular la factura");
    } finally {
      setVoiding(false);
    }
  };

  const emailInputTrimmed = emailInput.trim();
  const emailInputInvalid =
    emailInputTrimmed !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInputTrimmed);

  const openEmailModal = (sale: SaleResponse) => {
    setSelectedSale(sale);
    setEmailInput("");
    setEmailModalOpen(true);
  };

  const handleResendEmail = async () => {
    if (!selectedSale || emailInputInvalid) return;
    setSendingEmail(true);
    try {
      const result = await resendDteEmail(selectedSale.id, emailInputTrimmed || undefined);
      toast.success(
        result?.emailEnviado
          ? `DTE reenviado a ${result.emailEnviado}`
          : result?.message || "Correo enviado correctamente",
      );
      setEmailModalOpen(false);
      setEmailInput("");
    } catch (error: any) {
      toast.error(error.message || "Error al enviar correo");
    } finally {
      setSendingEmail(false);
    }
  };

  /** Sincroniza estado/sello con Hacienda. Sin ids: todos los DTE pendientes de la sucursal. */
  const handleSyncDte = async (saleIds?: number[]) => {
    if (syncingDte) return;
    if (saleIds && saleIds.length > DTE_SYNC_MAX_SALES) {
      toast.error(`Puedes sincronizar como máximo ${DTE_SYNC_MAX_SALES} ventas a la vez`);
      return;
    }
    setSyncingDte(true);
    const toastId = toast.loading("Consultando estados en Hacienda...");
    try {
      const result = await syncDteStatuses(saleIds);
      if (result.totalSolicitados === 0) {
        toast.info(
          saleIds
            ? "Ninguna de las ventas seleccionadas tiene un DTE emitido"
            : "No hay DTE pendientes de sincronizar",
          { id: toastId },
        );
        return;
      }

      const details = [
        `${result.totalEncontrados} encontrado(s)`,
        result.totalNoEncontrados > 0 && `${result.totalNoEncontrados} no encontrado(s) en FelSystem`,
      ]
        .filter(Boolean)
        .join(" · ");

      const message =
        result.totalActualizados > 0
          ? `${result.totalActualizados} de ${result.totalSolicitados} DTE actualizado(s)`
          : `${result.totalSolicitados} DTE consultado(s), sin cambios`;
      (result.totalNoEncontrados > 0 ? toast.warning : toast.success)(message, {
        id: toastId,
        description: details,
      });

      if (result.totalActualizados > 0) await fetchSales();
    } catch (error: any) {
      toast.error(error.message || "Error al sincronizar con Hacienda", { id: toastId });
    } finally {
      setSyncingDte(false);
    }
  };

  /** Abre (view) o descarga (download) el PDF oficial generado por FelSystem. */
  const handleDtePdf = async (sale: SaleResponse, mode: "view" | "download") => {
    if (pdfLoadingId !== null) return;
    // La pestaña se abre sincrónicamente (gesto del usuario) para evitar el bloqueador de popups
    const popup = mode === "view" ? window.open("", "_blank") : null;
    setPdfLoadingId(sale.id);
    const toastId = toast.loading(mode === "view" ? "Abriendo PDF..." : "Descargando PDF...");
    try {
      const blob = await fetchDtePdfBlob(sale.id, mode);
      const blobUrl = URL.createObjectURL(blob);
      if (mode === "view") {
        if (popup && !popup.closed) popup.location.href = blobUrl;
        else window.open(blobUrl, "_blank");
      } else {
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = `DTE-${sale.dteResponse?.codigoGeneracion || sale.id}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      toast.dismiss(toastId);
    } catch (error: any) {
      popup?.close();
      toast.error(error.message || "No se pudo obtener el PDF del DTE", { id: toastId });
    } finally {
      setPdfLoadingId(null);
    }
  };

  const handleOpenDetail = async (sale: SaleResponse) => {
    try {
      const fullSale = await getSaleDetail(sale.id);
      setSelectedSale(fullSale);
      setDetailModalOpen(true);
    } catch (e) {
      toast.error("Error al cargar detalles de la venta");
    }
  };

  const openNoteModal = async (
    sale: SaleResponse,
    type: "CREDITO" | "DEBITO",
  ) => {
    try {
      const fullSale = await getSaleDetail(sale.id);
      setSelectedSale(fullSale);
      setNoteType(type);
      setNoteItems(
        fullSale.items?.map((i) => ({ ...i, adjustQuantity: i.quantity })) ||
          [],
      );
      setNoteModalOpen(true);
    } catch (e) {
      toast.error("Error al cargar detalles de la venta");
    }
  };

  const handleViewPdf = async (url?: string) => {
    if (!url) return;

    if (url.startsWith("http")) {
      window.open(url, "_blank");
      return;
    }

    try {
      const toastId = toast.loading("Cargando documento...");
      const finalUrl = `${API_BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
      const token = localStorage.getItem("agro-token");

      const response = await fetch(finalUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error("Error al obtener el documento");
      }

      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      window.open(blobUrl, "_blank");
      toast.dismiss(toastId);
    } catch (e) {
      toast.error(
        "No se pudo abrir el documento. Es posible que no esté disponible.",
      );
    }
  };

  const handleNoteSubmit = async () => {
    if (!selectedSale) return;
    setSendingNote(true);
    try {
      const payload = {
        items: noteItems.map((i) => ({
          productId: i.productId,
          quantity: Number(i.adjustQuantity),
          unitPrice: Number(i.unitPrice),
        })),
      };

      if (noteType === "CREDITO") {
        await sendNotaCredito(selectedSale.id, payload);
        toast.success("Nota de Crédito emitida exitosamente");
      } else {
        await sendNotaDebito(selectedSale.id, payload);
        toast.success("Nota de Débito emitida exitosamente");
      }
      setNoteModalOpen(false);
      fetchSales();
    } catch (error: any) {
      toast.error(error.message || `Error al emitir Nota de ${noteType}`);
    } finally {
      setSendingNote(false);
    }
  };

  const reportEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reportForm.email.trim());
  const reportIsFutureMonth =
    reportForm.year * 12 + reportForm.month >
    new Date().getFullYear() * 12 + new Date().getMonth() + 1;
  const reportYearOptions = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i);

  const handleRequestReport = async () => {
    if (!reportEmailValid || reportIsFutureMonth) return;
    setRequestingReport(true);
    try {
      await requestMonthlyReport(
        reportForm.year.toString(),
        reportForm.month.toString().padStart(2, "0"),
        reportForm.email,
      );
      toast.success("Solicitud recibida. El reporte se está generando", {
        description: `Recibirás el enlace de descarga del ZIP en ${reportForm.email.trim()}.`,
      });
      setReportModalOpen(false);
    } catch (error: any) {
      toast.error(error.message || "Error al solicitar el reporte");
    } finally {
      setRequestingReport(false);
    }
  };

  const DTE_LABELS: Record<DteKind, string> = {
    CONSUMIDOR_FINAL: "Factura Consumidor Final",
    CREDITO_FISCAL: "Crédito Fiscal",
    SUJETO_EXCLUIDO: "Factura Sujeto Excluido",
  };

  const handleEmitDte = async (sale: SaleResponse, kind: DteKind) => {
    // Crédito Fiscal y Sujeto Excluido necesitan un cliente con datos fiscales
    if (kind !== "CONSUMIDOR_FINAL" && !sale.customer) {
      toast.error(`${DTE_LABELS[kind]} requiere una venta con cliente registrado`);
      return;
    }
    setEmittingDteId(sale.id);
    try {
      await emitSaleDte(sale.id, kind);
      toast.success(`DTE emitido: ${DTE_LABELS[kind]}`);
      await fetchSales();
    } catch (error: any) {
      toast.error(error.message || "Error al emitir el DTE en Hacienda");
    } finally {
      setEmittingDteId(null);
    }
  };

  /** Reimprime el ticket térmico de la venta (el mismo formato que se imprime en Punto de Venta al momento de la venta) — no confundir con el DTE/factura electrónica. */
  const [printingTicketId, setPrintingTicketId] = useState<number | null>(null);
  const printSaleTicket = async (saleOrPartial: SaleResponse) => {
    setPrintingTicketId(saleOrPartial.id);
    try {
      await printSaleTicketUtil(saleOrPartial, sysConfig);
    } catch (e) {
      toast.error("Error al cargar los datos de la venta para imprimir el ticket");
    } finally {
      setPrintingTicketId(null);
    }
  };

  const printFacturaSheet = (sale: SaleResponse) => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow?.document;
    if (!iframeDoc) {
      toast.error("Error al iniciar la impresión");
      document.body.removeChild(iframe);
      return;
    }

    const formatDate = (dateString?: Date | string) => {
      if (!dateString) return "";
      return new Date(dateString).toLocaleDateString("es-SV", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    };

    const formatMoney = (amount?: string | number) => {
      if (amount === undefined || amount === null) return "$0.00";
      return new Intl.NumberFormat("es-SV", {
        style: "currency",
        currency: "USD",
      }).format(Number(amount));
    };
    
    const isCreditFiscal = sale.customer?.customerType === "CONTRIBUYENTE";
    const documentType = isCreditFiscal ? "CRÉDITO FISCAL" : "FACTURA ELECTRÓNICA";
    const items = sale.items || [];

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impresión de DTE - ${sale.dteResponse?.codigoGeneracion || sale.id}</title>
        <style>
          :root {
            --primary: #111827;
            --secondary: #6b7280;
            --accent: #d97706; /* Amber 600 */
            --border: #e5e7eb;
            --bg-light: #fffbeb;
          }
          body { 
            font-family: 'Inter', system-ui, -apple-system, sans-serif; 
            margin: 0; 
            padding: 15mm 20mm; 
            color: var(--primary);
            background: white;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          @page { size: letter; margin: 0; }
          .page-break { page-break-before: always; }
          
          /* Typography & Utilities */
          h1, h2, h3, p { margin: 0; }
          .text-sm { font-size: 12px; }
          .text-lg { font-size: 16px; }
          .text-xl { font-size: 24px; }
          .font-bold { font-weight: 700; }
          .font-black { font-weight: 900; }
          .text-gray { color: var(--secondary); }
          .uppercase { text-transform: uppercase; }
          .mb-4 { margin-bottom: 16px; }

          /* Layout Components */
          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 3px solid var(--accent);
            padding-bottom: 16px;
            margin-bottom: 24px;
          }
          .logo-container {
            display: flex;
            align-items: center;
            gap: 16px;
          }
          .header-logo { height: 70px; object-fit: contain; }
          .logo-text h2 { font-size: 18px; font-weight: 900; color: var(--primary); margin: 0; }
          .logo-text p { font-size: 11px; color: var(--secondary); margin: 0; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 700; }
          .header-title { text-align: right; }
          
          .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
            margin-bottom: 32px;
            padding: 16px;
            background: #fafafa;
            border-radius: 8px;
            border: 1px solid var(--border);
            border-left: 4px solid var(--accent);
          }
          .info-item { display: flex; flex-direction: column; gap: 4px; }
          .info-label { font-size: 10px; font-weight: 800; color: var(--secondary); text-transform: uppercase; letter-spacing: 0.5px; }
          .info-value { font-size: 14px; font-weight: 700; color: var(--primary); }

          /* Tables */
          table { width: 100%; border-collapse: separate; border-spacing: 0; margin-bottom: 30px; font-size: 13px; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
          th { 
            background: #fef3c7; 
            color: #b45309; 
            font-weight: 900; 
            text-transform: uppercase; 
            font-size: 10px;
            letter-spacing: 1px;
            padding: 12px 14px; 
            text-align: left; 
            border-bottom: 2px solid #fcd34d;
          }
          th.right { text-align: right; }
          th.center { text-align: center; }
          td { 
            padding: 12px 14px; 
            border-bottom: 1px solid var(--border); 
            vertical-align: middle;
          }
          tr:last-child td { border-bottom: none; }
          td.right { text-align: right; }
          td.center { text-align: center; }
          tr:nth-child(even) td { background: #fafaf9; }
          
          /* Totals */
          .totals-box {
            width: 300px;
            float: right;
            border: 1px solid var(--border);
            border-radius: 8px;
            overflow: hidden;
            margin-bottom: 40px;
          }
          .totals-row {
            display: flex;
            justify-content: space-between;
            padding: 10px 16px;
            border-bottom: 1px solid var(--border);
            font-size: 13px;
            font-weight: 600;
          }
          .totals-row:last-child { border-bottom: none; }
          .totals-row.grand-total {
            background: #fef3c7;
            color: #b45309;
            font-size: 16px;
            font-weight: 900;
          }
          .clearfix::after { content: ""; clear: both; display: table; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo-container">
            <img src="${logoUrl}" class="header-logo" alt="Logo" />
            <div class="logo-text">
              <h2>Agroferr D'Campo</h2>
              <p>Comprobante de Venta</p>
            </div>
          </div>
          <div class="header-title">
            <h1 class="text-xl font-black uppercase" style="color: var(--accent);">${documentType}</h1>
            <p class="text-sm text-gray mt-1 font-bold">Fecha: ${formatDate(sale.createdAt)}</p>
          </div>
        </div>

        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">Código de Generación</span>
            <span class="info-value font-bold">${sale.dteResponse?.codigoGeneracion || `Interno #${sale.id}`}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Número de Control</span>
            <span class="info-value">${sale.dteResponse?.numeroControl || 'N/A'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Cliente</span>
            <span class="info-value font-bold">${sale.customer?.name || 'Consumidor Final'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">${isCreditFiscal ? 'NIT / NRC' : 'Documento'}</span>
            <span class="info-value">${isCreditFiscal ? `${sale.customer?.nit || ''} / ${sale.customer?.nrc || sale.customer?.documentNumber || ''}` : (sale.customer?.documentNumber || 'N/A')}</span>
          </div>
        </div>

        <h2 class="text-lg font-bold mb-4 uppercase">Detalle de Productos</h2>
        <table>
          <thead>
            <tr>
              <th style="width: 60px;">Cód.</th>
              <th>Descripción</th>
              <th class="center" style="width: 80px;">Cant.</th>
              <th class="right" style="width: 100px;">Precio U.</th>
              <th class="right" style="width: 100px;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((item) => `
              <tr>
                <td class="text-sm text-gray">${item.product?.id || '-'}</td>
                <td class="font-bold">${formatSaleItemName(item as any) || 'Producto Desconocido'}${formatComboBonusLinesHtml(item)}</td>
                <td class="center font-black text-lg">${Number(item.quantity)}</td>
                <td class="right">${formatMoney(item.unitPrice)}</td>
                <td class="right font-bold">${formatMoney(item.totalPrice)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
        
        <div class="clearfix">
          <div class="totals-box">
            <div class="totals-row">
              <span>Subtotal:</span>
              <span>${formatMoney(Number(sale.totalAmount) - Number(sale.taxAmount || 0))}</span>
            </div>
            <div class="totals-row">
              <span>Impuestos:</span>
              <span>${formatMoney(sale.taxAmount || 0)}</span>
            </div>
            <div class="totals-row grand-total">
              <span>TOTAL A PAGAR:</span>
              <span>${formatMoney(sale.totalAmount)}</span>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        document.body.removeChild(iframe);
      }, 1000);
    }, 500);
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[var(--text-main)]">
            Historial de Ventas
          </h1>
          <p className="text-[var(--text-sec)]">
            Consulta, anulación, reenvío de facturas y devoluciones de
            mercadería.
          </p>
        </div>
        {activeTab === "history" && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => handleSyncDte()}
              disabled={syncingDte}
              className="font-bold"
              title="Consulta en Hacienda el estado y sello de los DTE pendientes de esta sucursal"
            >
              <RefreshCcw size={16} className={cn("mr-2", syncingDte && "animate-spin")} />
              {syncingDte ? "Sincronizando..." : "Sincronizar DTE"}
            </Button>
            {canRequestFiscalReport && (
              <Button
                onClick={() => {
                  setReportForm((f) => ({ ...f, email: f.email || user?.email || "" }));
                  setReportModalOpen(true);
                }}
                className="font-bold"
              >
                <Download size={16} className="mr-2" /> Descargar DTEs (ZIP)
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Tabs Selector */}
      <div className="flex border-b border-[var(--border)] -mb-2">
        <button
          onClick={() => handleTabChange("history")}
          className={`px-6 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer ${
            activeTab === "history"
              ? "border-[var(--primary)] text-[var(--primary)] font-black"
              : "border-transparent text-[var(--text-sec)] hover:text-[var(--text-main)]"
          }`}
        >
          Historial de Ventas
        </button>
        <button
          onClick={() => handleTabChange("returns")}
          className={`px-6 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer ${
            activeTab === "returns"
              ? "border-[var(--primary)] text-[var(--primary)] font-black"
              : "border-transparent text-[var(--text-sec)] hover:text-[var(--text-main)]"
          }`}
        >
          Devoluciones
        </button>
      </div>

      {activeTab === "history" ? (
        <>
          <div className="bg-[var(--card)] p-4 rounded-xl border border-[var(--border)] shadow-sm">
            <SmartFilter config={salesFilters} />
          </div>

          <div className="rounded-xl border overflow-hidden shadow-sm bg-[var(--card)] border-[var(--border)] flex-1 flex flex-col min-h-0">
            <div className="overflow-x-auto flex-1">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-center">
                      <Checkbox
                        checked={
                          allVisibleSalesSelected
                            ? true
                            : someVisibleSalesSelected
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={toggleSelectAllSales}
                        aria-label="Seleccionar todas las ventas"
                      />
                    </TableHead>
                    <TableHead>N° Venta</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Pago</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-center">Estado</TableHead>
                    <TableHead className="text-center">
                      Hacienda (DTE)
                    </TableHead>
                    <TableHead className="text-center">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell
                        colSpan={9}
                        className="h-32 text-center text-[var(--text-sec)] animate-pulse"
                      >
                        Cargando ventas...
                      </TableCell>
                    </TableRow>
                  ) : sales.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={9}
                        className="h-32 text-center text-[var(--text-sec)] font-medium"
                      >
                        No se encontraron ventas con estos filtros
                      </TableCell>
                    </TableRow>
                  ) : (
                    sales.map((sale) => {
                      const isSelected = selectedSaleIds.includes(sale.id);
                      return (
                      <TableRow
                        key={sale.id}
                        onClick={() => setOpenMenuSaleId(prev => (prev === sale.id ? null : sale.id))}
                        className={cn(
                          "group hover:bg-[var(--bg)]/30 transition-colors cursor-pointer",
                          isSelected && "bg-[var(--primary)]/5 dark:bg-[var(--primary)]/10"
                        )}
                      >
                        <TableCell className="w-12 text-center" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleSelectSale(sale.id)}
                            aria-label={`Seleccionar venta ${sale.id}`}
                          />
                        </TableCell>
                        <TableCell className="font-bold text-[var(--primary)]">
                          #{sale.id.toString().padStart(6, "0")}
                        </TableCell>
                        <TableCell className="text-[var(--text-main)] text-sm">
                          {new Date(sale.createdAt).toLocaleDateString()}
                          <br />
                          <span className="text-[10px] text-[var(--text-sec)]">
                            {new Date(sale.createdAt).toLocaleTimeString()}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="font-bold text-[var(--text-main)] block">
                            {sale.customer
                              ? sale.customer.name
                              : "Consumidor Final"}
                          </span>
                          {sale.customer?.nit && (
                            <span className="text-[10px] text-[var(--text-sec)]">
                              {sale.customer.nit}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {sale.paymentMethod}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-black text-[var(--text-main)]">
                          ${Number(sale.totalAmount).toFixed(4)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={
                              sale.status === "COMPLETADA"
                                ? "success"
                                : "destructive"
                            }
                          >
                            {sale.status === "CANCELADA" ? "ANULADA" : sale.status}
                          </Badge>
                          {sale.status === "CANCELADA" && (sale as any).voidedAt && (
                            <p
                              className="text-[10px] text-rose-600 mt-1 max-w-[180px] mx-auto leading-tight"
                              title={(sale as any).voidReason || undefined}
                            >
                              {(sale as any).voidedBy?.fullName || "Usuario"} · {new Date((sale as any).voidedAt).toLocaleString("es-SV")}
                              {(sale as any).voidReason && <span className="block truncate">Motivo: {(sale as any).voidReason}</span>}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {emittingDteId === sale.id ? (
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[var(--primary)]">
                              <RefreshCcw size={12} className="animate-spin" />
                              Procesando...
                            </span>
                          ) : !sale.dteResponse ? (
                            <span className="text-[10px] font-bold text-gray-400">
                              Sin DTE
                            </span>
                          ) : sale.dteResponse.estado === "PROCESADO" ? (
                            <Badge className="bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 border-emerald-200">
                              PROCESADO
                            </Badge>
                          ) : sale.dteResponse.estado === "INVALIDO" ? (
                            <Badge className="bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 border-slate-200">
                              INVALIDADO
                            </Badge>
                          ) : (
                            <Badge
                              variant="destructive"
                              className="bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 border-amber-200"
                            >
                              {sale.dteResponse.estado || "ERROR"}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu
                            open={openMenuSaleId === sale.id}
                            onOpenChange={(isOpen) => setOpenMenuSaleId(isOpen ? sale.id : null)}
                          >
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm">
                                Opciones
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => handleOpenDetail(sale)}
                                className="font-bold cursor-pointer"
                              >
                                <Eye
                                  size={14}
                                  className="mr-2 text-[var(--primary)]"
                                />{" "}
                                Ver Detalle
                              </DropdownMenuItem>

                              {sale.customer && (
                                <DropdownMenuItem
                                  onClick={async () => {
                                    const custId = sale.customer?.id || sale.customerId;
                                    if (custId) {
                                      try {
                                        const full = await apiRequest(`/customers/${custId}`);
                                        setEditingCustomer(full);
                                      } catch {
                                        setEditingCustomer(sale.customer);
                                      }
                                    } else {
                                      setEditingCustomer(sale.customer);
                                    }
                                    setCustomerDialogOpen(true);
                                  }}
                                  className="font-bold text-blue-600 focus:text-blue-700 cursor-pointer"
                                >
                                  <UserCog size={14} className="mr-2 text-blue-600" />
                                  Editar perfil del cliente
                                </DropdownMenuItem>
                              )}

                              {sale.status === "COMPLETADA" && (
                                <DropdownMenuItem
                                  onClick={() => printSaleTicket(sale)}
                                  disabled={printingTicketId === sale.id}
                                  className="font-bold cursor-pointer"
                                >
                                  <Printer
                                    size={14}
                                    className="mr-2 text-emerald-600"
                                  />{" "}
                                  Imprimir Ticket de Venta
                                </DropdownMenuItem>
                              )}

                              {sale.dteResponse?.codigoGeneracion &&
                                (sale.dteResponse.estado === "PROCESADO" ||
                                  sale.dteResponse.estado === "INVALIDO") && (
                                  <>
                                    <DropdownMenuItem
                                      onClick={() => handleDtePdf(sale, "view")}
                                      disabled={pdfLoadingId !== null}
                                      className="font-bold cursor-pointer"
                                    >
                                      <ExternalLink size={14} className="mr-2 text-rose-600" />
                                      Ver PDF Oficial (DTE)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => handleDtePdf(sale, "download")}
                                      disabled={pdfLoadingId !== null}
                                      className="font-bold cursor-pointer"
                                    >
                                      <FileDown size={14} className="mr-2 text-rose-600" />
                                      Descargar PDF Oficial
                                    </DropdownMenuItem>
                                  </>
                                )}

                              {sale.dteResponse?.codigoGeneracion &&
                                (sale.dteResponse.estado !== "PROCESADO" ||
                                  !sale.dteResponse.selloRecibido) && (
                                  <DropdownMenuItem
                                    onClick={() => handleSyncDte([sale.id])}
                                    disabled={syncingDte}
                                    className="font-bold cursor-pointer"
                                  >
                                    <RefreshCcw
                                      size={14}
                                      className={cn("mr-2 text-sky-600", syncingDte && "animate-spin")}
                                    />
                                    Consultar Estado en Hacienda
                                  </DropdownMenuItem>
                                )}

                              {sale.status === "COMPLETADA" &&
                                sale.dteResponse?.estado !== "PROCESADO" &&
                                (["CONSUMIDOR_FINAL", "CREDITO_FISCAL", "SUJETO_EXCLUIDO"] as DteKind[]).map((kind) => (
                                  <DropdownMenuItem
                                    key={kind}
                                    onClick={() => handleEmitDte(sale, kind)}
                                    disabled={emittingDteId === sale.id}
                                    className={`font-bold cursor-pointer focus:text-emerald-700 ${
                                      sale.dteResponse
                                        ? "text-amber-600"
                                        : "text-emerald-600"
                                    }`}
                                  >
                                    {emittingDteId === sale.id ? (
                                      <RefreshCcw
                                        size={14}
                                        className="mr-2 animate-spin"
                                      />
                                    ) : kind === "CONSUMIDOR_FINAL" ? (
                                      <Send size={14} className="mr-2" />
                                    ) : kind === "CREDITO_FISCAL" ? (
                                      <Building2 size={14} className="mr-2" />
                                    ) : (
                                      <FileText size={14} className="mr-2" />
                                    )}
                                    {sale.dteResponse ? "Reenviar " : "Emitir "}
                                    {DTE_LABELS[kind]}
                                  </DropdownMenuItem>
                                ))}

                              {sale.dteResponse?.estado === "PROCESADO" &&
                                sale.status === "COMPLETADA" && (
                                  <>
                                    <DropdownMenuItem
                                      onClick={() => openEmailModal(sale)}
                                      className="font-bold cursor-pointer"
                                    >
                                      <Mail
                                        size={14}
                                        className="mr-2 text-indigo-500"
                                      />{" "}
                                      Enviar Correo
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() =>
                                        openNoteModal(sale, "CREDITO")
                                      }
                                      className="font-bold cursor-pointer"
                                    >
                                      <FileMinus2
                                        size={14}
                                        className="mr-2 text-amber-500"
                                      />{" "}
                                      Emitir Nota de Crédito
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() =>
                                        openNoteModal(sale, "DEBITO")
                                      }
                                      className="font-bold cursor-pointer"
                                    >
                                      <FilePlus2
                                        size={14}
                                        className="mr-2 text-blue-500"
                                      />{" "}
                                      Emitir Nota de Débito
                                    </DropdownMenuItem>
                                  </>
                                )}

                              {sale.status === "COMPLETADA" && (
                                <>
                                  <DropdownMenuItem
                                    onClick={() => handleInitiateReturn(sale)}
                                    className="font-bold text-[var(--primary)] focus:bg-[var(--accent)] cursor-pointer"
                                  >
                                    <RotateCcw
                                      size={14}
                                      className="mr-2 text-[var(--primary)]"
                                    />{" "}
                                    Registrar Devolución
                                  </DropdownMenuItem>
                                  {canVoidSales && (
                                    <DropdownMenuItem
                                      onClick={() => {
                                        setSelectedSale(sale);
                                        setVoidModalOpen(true);
                                      }}
                                      className="font-bold text-destructive focus:bg-destructive/10 cursor-pointer"
                                    >
                                      <Trash2 size={14} className="mr-2" />
                                      {sale.dteResponse?.estado === "PROCESADO" ? "Anular Factura" : "Anular Venta"}
                                    </DropdownMenuItem>
                                  )}
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                  )}
                </TableBody>
              </Table>
            </div>

            <PaginationBar
              page={pagination.page}
              totalPages={pagination.totalPages || 1}
              total={pagination.total}
              itemName="ventas"
              onPageChange={(newPage) =>
                setPagination((p) => ({ ...p, page: newPage }))
              }
            />
          </div>

          {/* Barra de Acciones Globales Flotante */}
          {selectedSaleIds.length >= 2 && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[var(--card)]/95 backdrop-blur-md border border-[var(--border)] shadow-2xl rounded-2xl px-5 py-3.5 flex flex-wrap items-center gap-4 animate-in slide-in-from-bottom-5 duration-200">
              <div className="flex items-center gap-2 pr-3 border-r border-[var(--border)]">
                <Badge
                  variant="default"
                  className="bg-[var(--primary)] text-white font-bold px-2.5 py-1"
                >
                  {selectedSaleIds.length}
                </Badge>
                <div className="text-xs">
                  <span className="font-bold text-[var(--text-main)] block">
                    Facturas / Ventas seleccionadas
                  </span>
                  <span className="text-[var(--text-sec)]">
                    Total: $
                    {selectedSales
                      .reduce((acc, s) => acc + Number(s.totalAmount), 0)
                      .toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleBatchPrintSaleTickets}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm"
                >
                  <Printer size={15} className="mr-1.5" />
                  Imprimir Tickets Térmicos ({selectedSaleIds.length})
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleBatchPrintDteSheets}
                  className="font-bold border-[var(--border)] hover:bg-[var(--bg)]/50 text-[var(--text-main)]"
                >
                  <FileText size={15} className="mr-1.5 text-blue-600" />
                  Imprimir Facturas DTE (Carta) ({selectedSaleIds.length})
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleSyncDte(selectedSaleIds)}
                  disabled={syncingDte}
                  className="font-bold border-[var(--border)] hover:bg-[var(--bg)]/50 text-[var(--text-main)]"
                >
                  <RefreshCcw
                    size={15}
                    className={cn("mr-1.5 text-sky-600", syncingDte && "animate-spin")}
                  />
                  Sincronizar DTE ({selectedSaleIds.length})
                </Button>

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedSaleIds([])}
                  className="text-xs text-[var(--text-sec)] hover:text-[var(--text-main)] hover:bg-[var(--bg)]/60"
                >
                  <X size={14} className="mr-1" />
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <Card className="p-4 border-[var(--border)] bg-[var(--card)] shadow-sm">
            <div className="flex flex-col md:flex-row gap-4 items-end">
              <div className="flex-1 w-full space-y-1.5">
                <Label className="text-xs font-bold text-[var(--text-sec)] uppercase">
                  Estado Devolución
                </Label>
                <Select
                  value={retStatusFilter}
                  onValueChange={setRetStatusFilter}
                >
                  <SelectTrigger className="bg-[var(--bg)]">
                    <SelectValue placeholder="Todos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    <SelectItem value="PENDIENTE">Pendientes</SelectItem>
                    <SelectItem value="APROBADA">Aprobadas</SelectItem>
                    <SelectItem value="COMPLETADA">Completadas</SelectItem>
                    <SelectItem value="RECHAZADA">Rechazadas</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex-[1.2] w-full space-y-1.5">
                <Label className="text-xs font-bold text-[var(--text-sec)] uppercase">
                  Venta Original (#)
                </Label>
                <div className="relative">
                  <Search
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-sec)]"
                  />
                  <Input
                    type="number"
                    placeholder="Ej. 402"
                    value={retSaleIdFilter}
                    onChange={(e) => setRetSaleIdFilter(e.target.value)}
                    className="pl-9 bg-[var(--bg)]"
                  />
                </div>
              </div>

              <div className="flex-1 w-full space-y-1.5">
                <Label className="text-xs font-bold text-[var(--text-sec)] uppercase">
                  Desde
                </Label>
                <div className="relative">
                  <CalendarIcon
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-sec)]"
                  />
                  <Input
                    type="date"
                    value={retStartDateFilter}
                    onChange={(e) => setRetStartDateFilter(e.target.value)}
                    className="pl-9 bg-[var(--bg)]"
                  />
                </div>
              </div>

              <div className="flex-1 w-full space-y-1.5">
                <Label className="text-xs font-bold text-[var(--text-sec)] uppercase">
                  Hasta
                </Label>
                <div className="relative">
                  <CalendarIcon
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-sec)]"
                  />
                  <Input
                    type="date"
                    value={retEndDateFilter}
                    onChange={(e) => setRetEndDateFilter(e.target.value)}
                    className="pl-9 bg-[var(--bg)]"
                  />
                </div>
              </div>

              <Button
                variant="outline"
                onClick={resetReturnsFilters}
                className="font-bold"
              >
                <Filter size={16} className="mr-2" /> Limpiar
              </Button>
            </div>
          </Card>

          <div className="rounded-xl border overflow-hidden shadow-sm bg-[var(--card)] border-[var(--border)] flex-1 flex flex-col min-h-0">
            <div className="overflow-x-auto flex-1">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-bold w-[120px]">
                      Devolución
                    </TableHead>
                    <TableHead className="font-bold">Fecha</TableHead>
                    <TableHead className="font-bold">Venta Orig.</TableHead>
                    <TableHead className="font-bold">Cliente</TableHead>
                    <TableHead className="font-bold">Motivo</TableHead>
                    <TableHead className="font-bold text-right">
                      Reintegro
                    </TableHead>
                    <TableHead className="font-bold text-center">
                      Estado
                    </TableHead>
                    <TableHead className="font-bold text-center">
                      Nota de Crédito
                    </TableHead>
                    <TableHead className="font-bold text-right w-[80px]">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {returnsLoading ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <TableRow key={idx}>
                        <TableCell>
                          <div className="h-4 bg-muted animate-pulse rounded w-16" />
                        </TableCell>
                        <TableCell>
                          <div className="h-4 bg-muted animate-pulse rounded w-28" />
                        </TableCell>
                        <TableCell>
                          <div className="h-4 bg-muted animate-pulse rounded w-12" />
                        </TableCell>
                        <TableCell>
                          <div className="h-4 bg-muted animate-pulse rounded w-32" />
                        </TableCell>
                        <TableCell>
                          <div className="h-4 bg-muted animate-pulse rounded w-20" />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="h-4 bg-muted animate-pulse rounded w-16 ml-auto" />
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="h-6 bg-muted animate-pulse rounded-full w-20 mx-auto" />
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="h-4 bg-muted animate-pulse rounded w-24 mx-auto" />
                        </TableCell>
                        <TableCell>
                          <div className="h-8 bg-muted animate-pulse rounded w-8 ml-auto" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : returnsList.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={9}
                        className="text-center py-12 text-[var(--text-sec)]"
                      >
                        No se encontraron devoluciones registradas con los
                        filtros seleccionados.
                      </TableCell>
                    </TableRow>
                  ) : (
                    returnsList.map((ret) => (
                      <TableRow
                        key={ret.id}
                        onClick={() => handleOpenReturnDetail(ret)}
                        className="hover:bg-muted/10 transition-colors cursor-pointer"
                      >
                        <TableCell className="font-bold text-[var(--primary)]">
                          #DEV-{ret.id.toString().padStart(6, "0")}
                        </TableCell>
                        <TableCell className="text-xs">
                          {new Date(ret.createdAt).toLocaleDateString()}{" "}
                          {new Date(ret.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </TableCell>
                        <TableCell className="font-bold text-xs">
                          #{ret.saleId.toString().padStart(6, "0")}
                        </TableCell>
                        <TableCell className="font-semibold text-xs text-[var(--text-main)]">
                          {ret.sale?.customer?.name || "Cliente General"}
                        </TableCell>
                        <TableCell className="text-xs text-[var(--text-sec)]">
                          {getReasonBadge(ret.reason)}
                        </TableCell>
                        <TableCell className="text-right font-black text-emerald-600">
                          ${Number(ret.totalRefund).toFixed(4)}
                        </TableCell>
                        <TableCell className="text-center">
                          {getReturnStatusBadge(ret.status)}
                        </TableCell>
                        <TableCell className="text-center text-xs">
                          {ret.dteCreditNoteCode ? (
                            <div className="flex flex-col items-center">
                              <Badge
                                variant="outline"
                                className="bg-indigo-500/10 text-indigo-500 border-indigo-500/20 font-mono text-[10px]"
                              >
                                {ret.dteCreditNoteCode.substring(0, 8)}...
                              </Badge>
                              <span className="text-[9px] text-[var(--text-sec)] mt-0.5">
                                DTE 05 Emitido
                              </span>
                            </div>
                          ) : (
                            <span className="text-[var(--text-sec)] text-xs">
                              —
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleOpenReturnDetail(ret)}
                            className="h-8 w-8 hover:bg-[var(--accent)] hover:text-[var(--primary)] cursor-pointer"
                          >
                            <Eye size={16} />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <PaginationBar
              page={returnsPagination.page}
              totalPages={returnsPagination.totalPages || 1}
              total={returnsPagination.total}
              itemName="devoluciones"
              onPageChange={(newPage) =>
                setReturnsPagination((p) => ({ ...p, page: newPage }))
              }
            />
          </div>
        </>
      )}

      {/* --- MODAL DETALLE --- */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent
          className="flex flex-col p-0 overflow-hidden bg-[var(--card)] border-[var(--border)]"
          style={{ maxWidth: "900px", width: "90vw", maxHeight: "90vh" }}
        >
          {selectedSale && (
            <>
              <style>{`
                @media print {
                  body * { visibility: hidden; }
                  #dte-print-section, #dte-print-section * { visibility: visible; }
                  #dte-print-section {
                    position: absolute;
                    left: 0;
                    top: 0;
                    width: 100%;
                    background: white !important;
                    color: black !important;
                  }
                  .hide-on-print { display: none !important; }
                  
                  /* Override Radix Dialog for printing */
                  div[role="dialog"] {
                    position: absolute !important;
                    top: 0 !important;
                    left: 0 !important;
                    transform: none !important;
                    width: 100% !important;
                    max-width: 100% !important;
                    max-height: none !important;
                    height: auto !important;
                    overflow: visible !important;
                    padding: 0 !important;
                    border: none !important;
                    box-shadow: none !important;
                  }
                  .overflow-y-auto {
                    overflow: visible !important;
                    max-height: none !important;
                  }
                }
              `}</style>
              <div
                id="dte-print-section"
                className="w-full flex flex-col flex-1 min-h-0"
              >
                <div className="p-6 border-b border-[var(--border)] bg-[var(--bg)]/50 relative">
                  <div className="flex items-start gap-4">
                    <div className="size-12 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                      <FileText size={24} />
                    </div>
                    <div>
                      <h2 className="text-lg font-black text-[var(--text-main)] uppercase tracking-wide">
                        Detalle de Factura Electrónica
                      </h2>
                      <p className="text-sm font-mono text-[var(--text-sec)]">
                        {selectedSale.dteResponse?.codigoGeneracion ||
                          `Venta Interna #${selectedSale.id.toString().padStart(6, "0")}`}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto min-h-0 p-6">
                  <div className="space-y-8">
                    {/* ESTADO BANNER */}
                    <div className="flex flex-col sm:flex-row items-center justify-between p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5">
                      <div className="flex items-center gap-3">
                        <CheckCircle2
                          className={
                            selectedSale.dteResponse?.estado === "PROCESADO"
                              ? "text-emerald-500"
                              : "text-[var(--text-sec)]"
                          }
                          size={24}
                        />
                        <div>
                          <p className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider">
                            Estado en Hacienda
                          </p>
                          <p
                            className={cn(
                              "text-sm font-black uppercase",
                              selectedSale.dteResponse?.estado === "PROCESADO"
                                ? "text-emerald-600"
                                : "text-[var(--text-main)]",
                            )}
                          >
                            {selectedSale.dteResponse?.estado || "NO ENVIADO"}
                          </p>
                        </div>
                      </div>
                      <div className="text-right mt-4 sm:mt-0">
                        <p className="text-sm font-bold text-[var(--text-main)]">
                          {new Date(selectedSale.createdAt).toLocaleString(
                            "es-ES",
                          )}
                        </p>
                        <p className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider">
                          Fecha Procesamiento
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {/* IDENTIFICACION */}
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                          <Hash size={16} className="text-[var(--text-sec)]" />
                          <h3 className="text-xs font-black text-[var(--text-sec)] uppercase tracking-widest">
                            Identificación
                          </h3>
                        </div>

                        <div className="space-y-4">
                          <div>
                            <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider mb-1">
                              Número de Control
                            </p>
                            <div className="bg-[var(--bg)] px-3 py-2 rounded-md border border-[var(--border)] font-mono text-sm text-[var(--text-main)]">
                              {selectedSale.dteResponse?.numeroControl || "N/A"}
                            </div>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider mb-1">
                              Código de Generación
                            </p>
                            <div className="bg-[var(--bg)] px-3 py-2 rounded-md border border-[var(--border)] font-mono text-sm text-amber-600 font-bold break-all">
                              {selectedSale.dteResponse?.codigoGeneracion ||
                                "N/A"}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider mb-1">
                                Serie / POS
                              </p>
                              <p className="font-bold text-[var(--text-main)] uppercase">
                                {selectedSale.dteResponse?.serie || "P001"}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider mb-1">
                                Ambiente
                              </p>
                              <p className="font-bold text-[var(--text-main)] uppercase">
                                {selectedSale.dteResponse?.ambiente || "N/A"}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* RECEPTOR */}
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                          <div className="flex items-center gap-2">
                            <User size={16} className="text-[var(--text-sec)]" />
                            <h3 className="text-xs font-black text-[var(--text-sec)] uppercase tracking-widest">
                              Receptor / Cliente
                            </h3>
                          </div>
                          {selectedSale.customer && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={async () => {
                                const custId = selectedSale.customer?.id || selectedSale.customerId;
                                if (custId) {
                                  try {
                                    const full = await apiRequest(`/customers/${custId}`);
                                    setEditingCustomer(full);
                                  } catch {
                                    setEditingCustomer(selectedSale.customer);
                                  }
                                } else {
                                  setEditingCustomer(selectedSale.customer);
                                }
                                setCustomerDialogOpen(true);
                              }}
                              className="h-6 px-2 text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:bg-blue-500/10 gap-1 cursor-pointer"
                              title="Editar perfil del cliente de esta venta"
                            >
                              <UserCog size={12} /> Editar Perfil
                            </Button>
                          )}
                        </div>

                        <div className="bg-[var(--bg)] rounded-xl border border-[var(--border)] p-4 space-y-4">
                          <div>
                            <p className="font-bold text-[var(--text-main)] text-base">
                              {selectedSale.customer?.name ||
                                "Consumidor Final"}
                            </p>
                            <p className="text-sm text-[var(--text-sec)]">
                              {selectedSale.customer?.email || "Sin correo"}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-4">
                            <div>
                              <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider mb-1">
                                Documento
                              </p>
                              <p className="font-medium text-[var(--text-main)] text-sm">
                                {selectedSale.customer?.nit ||
                                  selectedSale.customer?.documentNumber ||
                                  "S/N"}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider mb-1">
                                NRC
                              </p>
                              <p className="font-medium text-[var(--text-main)] text-sm">
                                {selectedSale.customer?.nrc || "S/N"}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* PRODUCTOS */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                        <Package size={16} className="text-[var(--text-sec)]" />
                        <h3 className="text-xs font-black text-[var(--text-sec)] uppercase tracking-widest">
                          Detalle de Productos / Servicios
                        </h3>
                      </div>

                      <div className="rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--bg)]">
                        <Table>
                          <TableHeader>
                            <TableRow className="border-b border-[var(--border)] hover:bg-transparent">
                              <TableHead className="text-[10px] font-black tracking-widest uppercase text-[var(--text-sec)]">
                                Cant
                              </TableHead>
                              <TableHead className="text-[10px] font-black tracking-widest uppercase text-[var(--text-sec)]">
                                Descripción
                              </TableHead>
                              <TableHead className="text-[10px] font-black tracking-widest uppercase text-[var(--text-sec)] text-right">
                                P. Unit
                              </TableHead>
                              <TableHead className="text-[10px] font-black tracking-widest uppercase text-[var(--text-sec)] text-right">
                                Total
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {selectedSale.items?.map((item) => (
                              <TableRow
                                key={item.id}
                                className="border-b border-[var(--border)]/50 hover:bg-transparent"
                              >
                                <TableCell className="font-bold text-[var(--text-main)]">
                                  {item.quantity}
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-bold text-[var(--text-main)] uppercase">
                                      {formatSaleItemName(item as any)}
                                    </p>
                                    {(item as any).comboSnapshot && (
                                      <Badge
                                        variant="outline"
                                        className={
                                          (item as any).comboSnapshot.offerType === "OFERTA"
                                            ? "text-[9px] px-1.5 py-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-black"
                                            : "text-[9px] px-1.5 py-0 bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 font-black"
                                        }
                                      >
                                        {(item as any).comboSnapshot.offerType === "OFERTA" ? "OFERTA" : "COMBO"}
                                      </Badge>
                                    )}
                                    {(item as any).soldWithoutStock && (
                                      <Badge
                                        variant="outline"
                                        className="text-[9px] px-1.5 py-0 bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 font-bold"
                                        title="Esta línea fue vendida sin existencia previa disponible"
                                      >
                                        Sin stock previo
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-[var(--text-sec)] uppercase">
                                    Cód: {item.product?.id}
                                  </p>
                                  {(item as any).comboSnapshot?.items?.length > 0 && (
                                    <div className="mt-1.5 pl-2.5 border-l-2 border-amber-500/40 space-y-0.5 text-[11px] text-[var(--text-sec)]">
                                      <p className="text-[9px] font-black uppercase text-amber-600 dark:text-amber-400">
                                        Componentes descontados ({(item as any).comboSnapshot.comboQtySold || item.quantity}× combo):
                                      </p>
                                      {(item as any).comboSnapshot.items.map((ci: any, cIdx: number) => (
                                        <p key={cIdx} className="leading-tight">
                                          • <strong className="text-[var(--text-main)]">{ci.totalQuantityDeducted}</strong> {ci.unitType || ''} — {ci.productName}
                                          {ci.isBonus ? ' (Bonificación · $0.00)' : ''}
                                        </p>
                                      ))}
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell className="text-right text-[var(--text-sec)] font-medium">
                                  ${Number(item.unitPrice).toFixed(4)}
                                </TableCell>
                                <TableCell className="text-right font-black text-amber-500">
                                  ${Number(item.totalPrice).toFixed(4)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                        <div className="p-4 border-t border-[var(--border)] flex justify-end bg-[var(--bg)]/50">
                          <div className="flex items-center gap-8">
                            <p className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-widest">
                              Total a Pagar
                            </p>
                            <p className="text-xl font-black text-amber-500">
                              ${Number(selectedSale.totalAmount).toFixed(4)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* FOOTER */}
                    <div className="flex items-center justify-between pt-4">
                      <div className="flex items-center gap-2 text-[var(--text-sec)]">
                        <Building2 size={14} />
                        <span className="text-[10px] font-black uppercase tracking-widest">
                          Emisor: Agroferr D'Campo
                        </span>
                      </div>
                      <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-sec)]">
                        MH-API-V2 / DTE-01
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/50 flex justify-end gap-4 hide-on-print">
                <Button
                  onClick={() => setDetailModalOpen(false)}
                  variant="outline"
                  className="font-bold px-8"
                >
                  CERRAR DETALLE
                </Button>
                {selectedSale.status === "COMPLETADA" && (
                  <Button
                    onClick={() => printSaleTicket(selectedSale)}
                    disabled={printingTicketId === selectedSale.id}
                    className="font-bold px-8 gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Printer size={18} />
                    IMPRIMIR TICKET
                  </Button>
                )}
                {selectedSale.dteResponse?.codigoGeneracion &&
                  (selectedSale.dteResponse.estado === "PROCESADO" ||
                    selectedSale.dteResponse.estado === "INVALIDO") && (
                    <Button
                      onClick={() => handleDtePdf(selectedSale, "view")}
                      disabled={pdfLoadingId !== null}
                      className="font-bold px-8 gap-2 bg-rose-600 hover:bg-rose-700 text-white"
                    >
                      {pdfLoadingId === selectedSale.id ? (
                        <RefreshCcw size={18} className="animate-spin" />
                      ) : (
                        <ExternalLink size={18} />
                      )}
                      PDF OFICIAL
                    </Button>
                  )}
                <Button
                  onClick={() => printFacturaSheet(selectedSale)}
                  className="font-bold px-8 gap-2 bg-amber-600 hover:bg-amber-700 text-white"
                >
                  <Printer size={18} />
                  IMPRIMIR / PDF
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* --- MODAL ANULACIÓN --- */}
      <Dialog open={voidModalOpen} onOpenChange={(o) => o ? setVoidModalOpen(true) : confirmExit(() => setVoidModalOpen(false))}>
        <DialogContent className="max-w-4xl w-[95vw] p-0 overflow-hidden bg-[var(--card)] border-[var(--border)]">
          {/* HEADER */}
          <div className="p-6 border-b border-[var(--border)] flex items-start gap-4">
            <div className="size-12 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
              <AlertCircle size={24} />
            </div>
            <div>
              <h2 className="text-lg font-black text-[var(--text-main)] uppercase tracking-wide">
                {saleNeedsDteVoid ? "Anular Factura" : "Anular Venta"}
              </h2>
              <p className="text-sm font-mono text-[var(--text-sec)]">
                {selectedSale?.dteResponse?.codigoGeneracion ||
                  `FAC-${selectedSale?.id.toString().padStart(5, "0")}`}
              </p>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* ALERT BANNER */}
            <div className="flex items-center gap-3 p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 text-amber-600">
              <AlertCircle size={20} className="shrink-0" />
              <p className="text-sm font-medium">
                {saleNeedsDteVoid ? (
                  <>Esta acción enviará una solicitud de <b>Invalidación</b> a Hacienda. Completa los datos requeridos.</>
                ) : (
                  <>La venta quedará <b>ANULADA</b> con tu usuario, la fecha y el motivo. Se devuelve el stock y se revierte su movimiento de caja.</>
                )}
              </p>
            </div>

            <form onSubmit={handleVoidSubmit} className="space-y-6">
              {/* MOTIVO */}
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-sec)]">
                  Motivo de anulación (Descripción)
                </Label>
                <Input
                  required
                  placeholder="Ej. Error en datos del receptor"
                  value={voidForm.motivoAnulacion}
                  onChange={(e) =>
                    setVoidForm({
                      ...voidForm,
                      motivoAnulacion: e.target.value,
                    })
                  }
                  className="bg-[var(--bg)]"
                />
              </div>

              {saleNeedsDteVoid && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* RESPONSABLE */}
                <div className="space-y-4">
                  <div className="border-b border-[var(--border)] pb-2">
                    <Label className="text-xs font-black uppercase tracking-widest text-blue-500">
                      Responsable (Cajero)
                    </Label>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-sec)]">
                      Nombre Completo
                    </Label>
                    <Input
                      required
                      value={voidForm.nombreResponsable}
                      onChange={(e) =>
                        setVoidForm({
                          ...voidForm,
                          nombreResponsable: e.target.value,
                        })
                      }
                      className="bg-[var(--bg)]"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-1 space-y-2">
                      <Label className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-sec)]">
                        Tipo Doc.
                      </Label>
                      <Select
                        value={voidForm.tipDocResponsable}
                        onValueChange={(v) =>
                          setVoidForm({ ...voidForm, tipDocResponsable: v })
                        }
                      >
                        <SelectTrigger className="bg-[var(--bg)]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="13">DUI</SelectItem>
                          <SelectItem value="36">NIT</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2 space-y-2">
                      <Label className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-sec)]">
                        No. Documento
                      </Label>
                      <Input
                        required
                        placeholder="00000000-0"
                        value={voidForm.numDocResponsable}
                        onChange={(e) =>
                          setVoidForm({
                            ...voidForm,
                            numDocResponsable: e.target.value,
                          })
                        }
                        className="bg-[var(--bg)]"
                      />
                    </div>
                  </div>
                </div>

                {/* SOLICITANTE */}
                <div className="space-y-4">
                  <div className="border-b border-[var(--border)] pb-2">
                    <Label className="text-xs font-black uppercase tracking-widest text-emerald-500">
                      Solicitante (Cliente)
                    </Label>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-sec)]">
                      Nombre Completo
                    </Label>
                    <Input
                      required
                      value={voidForm.nombreSolicita}
                      onChange={(e) =>
                        setVoidForm({
                          ...voidForm,
                          nombreSolicita: e.target.value,
                        })
                      }
                      className="bg-[var(--bg)]"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-1 space-y-2">
                      <Label className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-sec)]">
                        Tipo Doc.
                      </Label>
                      <Select
                        value={voidForm.tipDocSolicita}
                        onValueChange={(v) =>
                          setVoidForm({ ...voidForm, tipDocSolicita: v })
                        }
                      >
                        <SelectTrigger className="bg-[var(--bg)]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="13">DUI</SelectItem>
                          <SelectItem value="36">NIT</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2 space-y-2">
                      <Label className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-sec)]">
                        No. Documento
                      </Label>
                      <Input
                        required
                        placeholder="00000000-0"
                        value={voidForm.numDocSolicita}
                        onChange={(e) =>
                          setVoidForm({
                            ...voidForm,
                            numDocSolicita: e.target.value,
                          })
                        }
                        className="bg-[var(--bg)]"
                      />
                    </div>
                  </div>
                </div>
              </div>
              )}

              <div className="pt-6 grid grid-cols-2 gap-4">
                <Button
                  type="button"
                  variant="outline"
                  className="font-bold py-6"
                  onClick={() => confirmExit(() => setVoidModalOpen(false))}
                >
                  REGRESAR
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  className="font-bold py-6"
                  disabled={voiding}
                >
                  {voiding ? "PROCESANDO..." : saleNeedsDteVoid ? "INVALIDAR DOCUMENTO" : "ANULAR VENTA"}
                </Button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {/* --- MODAL EMAIL --- */}
      <Dialog open={emailModalOpen} onOpenChange={setEmailModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reenviar DTE</DialogTitle>
            <DialogDescription>
              Se reenviará el DTE con su PDF y Sello de Recepción.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Correo electrónico (opcional)</Label>
              <Input
                type="email"
                placeholder={selectedSale?.customer?.email || "Correo registrado en el DTE"}
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleResendEmail()}
                aria-invalid={emailInputInvalid}
              />
              <p className={cn("text-xs", emailInputInvalid ? "text-destructive" : "text-[var(--text-sec)]")}>
                {emailInputInvalid
                  ? "Ingresa un correo válido"
                  : "Si lo dejas vacío se usará el correo del receptor registrado en el DTE. Un correo distinto solo aplica a este reenvío."}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEmailModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleResendEmail} disabled={sendingEmail || emailInputInvalid}>
              {sendingEmail ? "Enviando..." : "Enviar Correo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- MODAL NOTA DE CRÉDITO/DÉBITO --- */}
      <Dialog open={noteModalOpen} onOpenChange={(o) => o ? setNoteModalOpen(true) : confirmExit(() => setNoteModalOpen(false))}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {noteType === "CREDITO" ? (
                <FileMinus2 className="text-amber-500" />
              ) : (
                <FilePlus2 className="text-blue-500" />
              )}
              Emitir Nota de {noteType === "CREDITO" ? "Crédito" : "Débito"} -
              Venta #{selectedSale?.id.toString().padStart(6, "0")}
            </DialogTitle>
            <DialogDescription>
              Ajuste las cantidades de los productos para emitir la nota de{" "}
              {noteType.toLowerCase()}. Los productos con cantidad 0 serán
              excluidos.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 rounded-xl border border-[var(--border)] overflow-hidden">
            <Table>
              <TableHeader className="bg-[var(--bg)]">
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead className="text-center">Cant. Original</TableHead>
                  <TableHead className="text-right">Precio</TableHead>
                  <TableHead className="text-center w-32">
                    Cant. Ajustar
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {noteItems.map((item, index) => (
                  <TableRow key={item.id || index}>
                    <TableCell className="font-bold">
                      {item.customName || item.product?.name}
                    </TableCell>
                    <TableCell className="text-center">
                      {item.quantity}
                    </TableCell>
                    <TableCell className="text-right">
                      ${Number(item.unitPrice).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        className="w-20 mx-auto text-center h-8"
                        value={item.adjustQuantity}
                        onChange={(e) => {
                          const val = e.target.value;
                          const newItems = [...noteItems];
                          newItems[index].adjustQuantity = val;
                          setNoteItems(newItems);
                        }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => confirmExit(() => setNoteModalOpen(false))}>
              Cancelar
            </Button>
            <Button
              onClick={handleNoteSubmit}
              disabled={sendingNote}
              className={
                noteType === "CREDITO"
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-blue-600 hover:bg-blue-700"
              }
            >
              {sendingNote ? "Procesando..." : `Confirmar Nota de ${noteType}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- MODAL REPORTE MENSUAL --- */}
      <Dialog open={reportModalOpen} onOpenChange={(o) => o ? setReportModalOpen(true) : confirmExit(() => setReportModalOpen(false))}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Solicitar Reporte Mensual</DialogTitle>
            <DialogDescription>
              Se enviará un archivo ZIP con todos los PDFs y JSONs del mes
              seleccionado a su correo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Mes</Label>
                <Select
                  value={reportForm.month.toString()}
                  onValueChange={(v) =>
                    setReportForm({ ...reportForm, month: parseInt(v) })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <SelectItem key={m} value={m.toString()}>
                        {new Date(2000, m - 1).toLocaleString("es-ES", {
                          month: "long",
                        })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Año</Label>
                <Select
                  value={reportForm.year.toString()}
                  onValueChange={(v) =>
                    setReportForm({ ...reportForm, year: parseInt(v) })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {reportYearOptions.map((y) => (
                      <SelectItem key={y} value={y.toString()}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Correo electrónico</Label>
              <Input
                type="email"
                required
                placeholder="admin@ferreteria.com"
                value={reportForm.email}
                onChange={(e) =>
                  setReportForm({ ...reportForm, email: e.target.value })
                }
              />
              <p className="text-xs text-[var(--text-sec)]">
                La generación puede tardar según el volumen de documentos. Recibirás un enlace seguro de descarga en este correo.
              </p>
            </div>

            {reportIsFutureMonth && (
              <p className="text-xs font-medium text-destructive">
                No se puede solicitar el reporte de un mes futuro.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => confirmExit(() => setReportModalOpen(false))}>
              Cancelar
            </Button>
            <Button
              onClick={handleRequestReport}
              disabled={requestingReport || !reportEmailValid || reportIsFutureMonth}
            >
              {requestingReport ? "Enviando..." : "Solicitar Reporte"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- MODAL CREACIÓN DE DEVOLUCIÓN --- */}
      <Dialog
        open={createReturnModalOpen}
        onOpenChange={(open) =>
          open
            ? setCreateReturnModalOpen(true)
            : confirmExit(() => {
                setCreateReturnModalOpen(false);
                resetCreateFlow();
              })
        }
      >
        <DialogContent
          className="max-w-4xl w-[95vw] p-0 overflow-hidden bg-[var(--card)] border-[var(--border)]"
          style={{ maxWidth: "900px", width: "90vw" }}
        >
          {/* HEADER */}
          <div className="p-6 border-b border-[var(--border)] flex items-start gap-4 bg-[var(--bg)]/50">
            <div className="size-12 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
              <RotateCcw size={24} />
            </div>
            <div>
              <h2 className="text-lg font-black text-[var(--text-main)] uppercase tracking-wide">
                Registrar Devolución
              </h2>
              <p className="text-sm font-mono text-[var(--text-sec)]">
                {activeSale
                  ? `Venta #${activeSale.id.toString().padStart(6, "0")}`
                  : "Buscar Venta"}
              </p>
            </div>
          </div>

          <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
            {/* SEARCH SALE IF NOT PRE-LOADED */}
            {!activeSale && (
              <div className="space-y-4">
                <div className="flex gap-4">
                  <div className="flex-1 space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-sec)]">
                      Buscar Venta por ID
                    </Label>
                    <Input
                      placeholder="Ej. 13"
                      value={searchSaleId}
                      onChange={(e) => setSearchSaleId(e.target.value)}
                      className="bg-[var(--bg)]"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSearchSale();
                      }}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      onClick={handleSearchSale}
                      disabled={searchingSale || !searchSaleId}
                      className="font-bold"
                    >
                      {searchingSale ? "Buscando..." : "Buscar Venta"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {activeSale && (
              <div className="space-y-6">
                {/* INFO PANEL */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/30">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-sec)] block">
                      Cliente
                    </span>
                    <span className="font-bold text-[var(--text-main)] text-sm">
                      {activeSale.customer?.name || "Cliente General"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-sec)] block">
                      Fecha de Venta
                    </span>
                    <span className="font-bold text-[var(--text-main)] text-sm">
                      {new Date(activeSale.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-sec)] block">
                      Monto Total
                    </span>
                    <span className="font-bold text-amber-500 text-sm">
                      ${Number(activeSale.totalAmount).toFixed(4)}
                    </span>
                  </div>
                </div>

                {/* ITEMS TABLE */}
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-sec)]">
                    Productos a Devolver
                  </Label>
                  <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                    <Table>
                      <TableHeader className="bg-[var(--bg)]/50">
                        <TableRow>
                          <TableHead className="font-bold text-xs uppercase">
                            Producto
                          </TableHead>
                          <TableHead className="font-bold text-center text-xs uppercase">
                            Comprado
                          </TableHead>
                          <TableHead className="font-bold text-center text-xs uppercase">
                            Devuelto
                          </TableHead>
                          <TableHead className="font-bold text-right text-xs uppercase">
                            Precio Unit.
                          </TableHead>
                          <TableHead className="font-bold text-center w-32 text-xs uppercase">
                            A Devolver
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {itemsToReturn.map((item, index) => {
                          const qtyDevuelta = returnedMap[item.saleItemId] || 0;
                          return (
                            <TableRow key={item.saleItemId}>
                              <TableCell className="font-bold text-sm">
                                {item.productName}
                              </TableCell>
                              <TableCell className="text-center text-sm font-semibold text-[var(--text-main)]">
                                {item.quantityPurchased}
                              </TableCell>
                              <TableCell className="text-center text-sm text-rose-500 font-semibold">
                                {qtyDevuelta}
                              </TableCell>
                              <TableCell className="text-right text-sm font-bold text-[var(--text-main)]">
                                ${Number(item.unitPrice).toFixed(4)}
                              </TableCell>
                              <TableCell className="text-center">
                                <div className="flex items-center justify-center gap-2">
                                  <Button
                                    variant="outline"
                                    size="icon"
                                    type="button"
                                    className="h-7 w-7 border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--accent)] text-[var(--text-main)] font-black"
                                    onClick={() => {
                                      const newItems = [...itemsToReturn];
                                      newItems[index].quantity = Math.max(
                                        0,
                                        newItems[index].quantity - 1,
                                      );
                                      setItemsToReturn(newItems);
                                    }}
                                    disabled={item.quantity <= 0}
                                  >
                                    -
                                  </Button>
                                  <span className="w-8 text-center font-bold text-sm text-[var(--text-main)]">
                                    {item.quantity}
                                  </span>
                                  <Button
                                    variant="outline"
                                    size="icon"
                                    type="button"
                                    className="h-7 w-7 border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--accent)] text-[var(--text-main)] font-black"
                                    onClick={() => {
                                      const newItems = [...itemsToReturn];
                                      newItems[index].quantity = Math.min(
                                        item.maxQuantity,
                                        newItems[index].quantity + 1,
                                      );
                                      setItemsToReturn(newItems);
                                    }}
                                    disabled={item.quantity >= item.maxQuantity}
                                  >
                                    +
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* FORM FIELDS */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-sec)]">
                      Motivo de Devolución
                    </Label>
                    <Select
                      value={returnReason}
                      onValueChange={(v: any) => setReturnReason(v)}
                    >
                      <SelectTrigger className="bg-[var(--bg)]">
                        <SelectValue placeholder="Seleccione motivo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PRODUCTO_DEFECTUOSO">
                          Producto Defectuoso
                        </SelectItem>
                        <SelectItem value="ERROR_EN_VENTA">
                          Error en Venta / Cajero
                        </SelectItem>
                        <SelectItem value="CAMBIO_DE_PRODUCTO">
                          Cambio de Producto
                        </SelectItem>
                        <SelectItem value="INSATISFACCION_CLIENTE">
                          Insatisfacción del Cliente
                        </SelectItem>
                        <SelectItem value="OTRO">Otro Motivo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-sec)]">
                      Notas / Observaciones
                    </Label>
                    <Input
                      placeholder="Ej. El empaque venía roto o dañado"
                      value={returnNotes}
                      onChange={(e) => setReturnNotes(e.target.value)}
                      className="bg-[var(--bg)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* FOOTER */}
          <div className="p-6 border-t border-[var(--border)] bg-[var(--bg)]/30 flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() =>
                confirmExit(() => {
                  setCreateReturnModalOpen(false);
                  resetCreateFlow();
                })
              }
              className="font-bold px-6"
            >
              CANCELAR
            </Button>
            {activeSale && (
              <Button
                onClick={handleCreateReturnSubmit}
                disabled={savingReturn}
                className="font-bold px-6"
              >
                {savingReturn ? "REGISTRANDO..." : "REGISTRAR DEVOLUCIÓN"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* --- MODAL DETALLE Y EVALUACIÓN DE DEVOLUCIÓN --- */}
      <Dialog
        open={detailReturnModalOpen}
        onOpenChange={setDetailReturnModalOpen}
      >
        <DialogContent
          className="max-w-4xl w-[95vw] p-0 overflow-hidden bg-[var(--card)] border-[var(--border)]"
          style={{ maxWidth: "900px", width: "90vw" }}
        >
          {/* HEADER */}
          <div className="p-6 border-b border-[var(--border)] flex items-start gap-4 bg-[var(--bg)]/50">
            <div className="size-12 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
              <RotateCcw size={24} />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-[var(--text-main)] uppercase tracking-wide">
                  Detalle de Devolución
                </h2>
                {selectedReturn && getReturnStatusBadge(selectedReturn.status)}
              </div>
              <p className="text-sm font-mono text-[var(--text-sec)]">
                {selectedReturn
                  ? `DEV-${selectedReturn.id.toString().padStart(6, "0")}`
                  : ""}
              </p>
            </div>
          </div>

          {selectedReturn && (
            <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
              {/* METADATA CARDS */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* GENERAL INFO */}
                <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/30 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-sec)] block">
                    Información General
                  </span>
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-[var(--text-main)]">
                      <span className="text-[var(--text-sec)] font-normal">
                        Venta Origen:
                      </span>{" "}
                      Venta #{selectedReturn.saleId.toString().padStart(6, "0")}
                    </p>
                    <p className="font-semibold text-[var(--text-main)]">
                      <span className="text-[var(--text-sec)] font-normal">
                        Fecha Solicitud:
                      </span>{" "}
                      {new Date(selectedReturn.createdAt).toLocaleDateString()}{" "}
                      {new Date(selectedReturn.createdAt).toLocaleTimeString()}
                    </p>
                    <p className="font-semibold text-[var(--text-main)]">
                      <span className="text-[var(--text-sec)] font-normal">
                        Cajero:
                      </span>{" "}
                      {selectedReturn.user?.fullName || "Desconocido"}
                    </p>
                  </div>
                </div>

                {/* CLIENT INFO */}
                <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/30 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-sec)] block">
                    Cliente
                  </span>
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-sm text-[var(--text-main)]">
                      {selectedReturn.sale?.customer?.name ||
                        "Consumidor Final"}
                    </p>
                    {selectedReturn.sale?.customer?.nit && (
                      <p className="font-mono text-[var(--text-sec)]">
                        NIT: {selectedReturn.sale.customer.nit}
                      </p>
                    )}
                    {selectedReturn.sale?.customer?.documentNumber && (
                      <p className="font-mono text-[var(--text-sec)]">
                        DUI/DOC: {selectedReturn.sale.customer.documentNumber}
                      </p>
                    )}
                  </div>
                </div>

                {/* MOTIVO & OBSERVACIONES */}
                <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/30 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-sec)] block">
                    Motivo & Observaciones
                  </span>
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-amber-600">
                      {getReasonBadge(selectedReturn.reason)}
                    </p>
                    <p className="text-[var(--text-sec)] italic">
                      "{selectedReturn.notes || "Sin observaciones"}"
                    </p>
                  </div>
                </div>
              </div>

              {/* ITEMS TABLE */}
              <div className="space-y-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-sec)]">
                  Artículos a Devolver
                </span>
                <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                  <Table>
                    <TableHeader className="bg-[var(--bg)]/50">
                      <TableRow>
                        <TableHead className="font-bold">Producto</TableHead>
                        <TableHead className="font-bold text-center">
                          Cantidad
                        </TableHead>
                        <TableHead className="font-bold text-right">
                          Precio Unit.
                        </TableHead>
                        <TableHead className="font-bold text-right">
                          Total Devolución
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedReturn.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-bold text-sm text-[var(--text-main)]">
                            {item.saleItem?.customName || item.product?.name || "Producto Desconocido"}
                          </TableCell>
                          <TableCell className="text-center text-sm font-semibold text-[var(--text-main)]">
                            {item.quantity}
                          </TableCell>
                          <TableCell className="text-right text-sm font-semibold text-[var(--text-main)]">
                            ${Number(item.unitPrice).toFixed(4)}
                          </TableCell>
                          <TableCell className="text-right text-sm font-black text-emerald-600">
                            ${Number(item.subtotal).toFixed(4)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <div className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/50 flex justify-end">
                    <div className="flex items-center gap-8">
                      <span className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-widest">
                        Total Reintegro
                      </span>
                      <span className="text-xl font-black text-emerald-600">
                        ${Number(selectedReturn.totalRefund).toFixed(4)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* DTE CREDIT NOTE DETAILS IF EMITTED */}
              {selectedReturn.dteCreditNoteCode && (
                <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/5 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-500 block">
                    Nota de Crédito Electrónica (DTE 05)
                  </span>
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-[var(--text-main)]">
                      <span className="text-[var(--text-sec)] font-normal">
                        Código de Generación:
                      </span>{" "}
                      <span className="font-mono text-indigo-600 font-bold">
                        {selectedReturn.dteCreditNoteCode}
                      </span>
                    </p>
                    {selectedReturn.dteCreditNoteSello && (
                      <p className="font-semibold text-[var(--text-main)]">
                        <span className="text-[var(--text-sec)] font-normal">
                          Sello de Recepción:
                        </span>{" "}
                        <span className="font-mono text-indigo-600 font-bold">
                          {selectedReturn.dteCreditNoteSello}
                        </span>
                      </p>
                    )}
                    <p className="font-semibold text-[var(--text-main)]">
                      <span className="text-[var(--text-sec)] font-normal">
                        Estado en Hacienda:
                      </span>{" "}
                      <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200">
                        {selectedReturn.dteCreditNoteEstado || "PROCESADO"}
                      </Badge>
                    </p>
                  </div>
                </div>
              )}

              {/* PENDING APPROVAL WORKFLOW PANEL */}
              {selectedReturn.status === "PENDIENTE" && canApprove && (
                <div className="p-6 rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 space-y-4">
                  <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-sec)] block">
                    Panel de Evaluación de Supervisor
                  </span>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="text-xs font-bold text-[var(--text-sec)]">
                        Notas del Evaluador (Requerido para rechazo)
                      </Label>
                      <Input
                        placeholder="Ej. Devolución aceptada tras revisión física de la mercancía"
                        value={approvalNotes}
                        onChange={(e) => setApprovalNotes(e.target.value)}
                        className="bg-[var(--bg)]"
                      />
                    </div>

                    {/* DTE 05 CHECKBOX */}
                    {selectedReturn.sale?.dteResponse?.codigoGeneracion && (
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          id="emit-credit-note-chk"
                          checked={emitCreditNote}
                          onChange={(e) => setEmitCreditNote(e.target.checked)}
                          className="h-4 w-4 rounded border-gray-300 text-[var(--primary)] focus:ring-[var(--primary)]"
                        />
                        <Label
                          htmlFor="emit-credit-note-chk"
                          className="text-xs font-semibold cursor-pointer text-[var(--text-main)]"
                        >
                          Emitir Nota de Crédito Electrónica en Hacienda (DTE
                          05) de forma automática al aprobar
                        </Label>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4 pt-2">
                      <Button
                        variant="outline"
                        onClick={() => handleUpdateReturnStatus("RECHAZADA")}
                        disabled={submittingStatus}
                        className="border-rose-500/30 text-rose-600 hover:bg-rose-500/10 font-bold"
                      >
                        RECHAZAR SOLICITUD
                      </Button>
                      <Button
                        onClick={() => handleUpdateReturnStatus("APROBADA")}
                        disabled={submittingStatus}
                        className="bg-emerald-600 hover:bg-emerald-700 font-bold text-white"
                      >
                        {submittingStatus
                          ? "PROCESANDO..."
                          : "APROBAR Y LIQUIDAR"}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* NON-PENDING LOGS */}
              {selectedReturn.status !== "PENDIENTE" && (
                <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/10 space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-sec)] block">
                    Detalle de Resolución
                  </span>
                  <p className="text-xs font-semibold text-[var(--text-main)]">
                    <span className="text-[var(--text-sec)] font-normal">
                      Estado Final:
                    </span>{" "}
                    <span
                      className={
                        selectedReturn.status === "APROBADA" ||
                        selectedReturn.status === "COMPLETADA"
                          ? "text-emerald-600 font-bold"
                          : "text-rose-600 font-bold"
                      }
                    >
                      {selectedReturn.status}
                    </span>
                  </p>
                  {selectedReturn.notes && (
                    <p className="text-xs font-semibold text-[var(--text-main)]">
                      <span className="text-[var(--text-sec)] font-normal">
                        Comentarios de Supervisor:
                      </span>{" "}
                      "{selectedReturn.notes}"
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* FOOTER */}
          <div className="p-6 border-t border-[var(--border)] bg-[var(--bg)]/30 flex justify-end">
            <Button
              variant="outline"
              onClick={() => setDetailReturnModalOpen(false)}
              className="font-bold px-8"
            >
              CERRAR
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CustomerDialog
        open={customerDialogOpen}
        onOpenChange={setCustomerDialogOpen}
        customer={editingCustomer}
        onSuccess={async () => {
          toast.success("Perfil del cliente actualizado exitosamente");
          await fetchSales();
          if (selectedSale && editingCustomer && selectedSale.customerId === editingCustomer.id) {
            try {
              const refreshed = await getSaleDetail(selectedSale.id);
              setSelectedSale(refreshed);
            } catch {}
          }
        }}
      />

      <UnsavedChangesDialog open={exitDialogOpen} onConfirm={confirmDiscard} onCancel={cancelDiscard} />
    </div>
  );
}
