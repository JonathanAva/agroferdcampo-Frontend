import React, { useState, useEffect, useMemo } from 'react';
import logo from '../../assets/logo.png';
import {
  Search, FileText, Eye, EyeOff, CheckCircle2, AlertCircle, Calendar as CalendarIcon, RefreshCcw, Filter, X,
  Mail, UserCog, Clock, Send, Plus, Banknote, CreditCard, Smartphone, Trash2, Truck as TruckIcon, Printer, PackageCheck, Edit3, Copy, MapPin
, Store, Layers, Loader2, Lock, Ban, AlertTriangle, FileDown, Tag as TagIcon
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { quotesService, QuoteResponse, QuoteTag, CostAccessResponse } from '../services/quotes.service';
import { CostAccessDialog } from '../components/quotes/CostAccessDialog';
import { CancelQuoteDialog } from '../components/quotes/CancelQuoteDialog';
import { QuoteTagSelector, QuoteTagBadge } from '../components/quotes/QuoteTagSelector';
import { cashRegistersService } from '../services/cash-registers.service';
import { CashRegister } from '../services/cash-shifts.service';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { cn } from '../components/ui/utils';
import { Input } from '../components/ui/input';
import { Card } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { apiRequest } from '../config/api';
import { TransportSelector, TransportData, addressRefToData, validateTransport } from '../components/transport/TransportSelector';
import { addressMapLink } from '../components/transport/mapUtils';
import { SmartFilter, FilterConfig } from '../components/ui/smart-filter';
import { PaginationBar } from '../components/ui/pagination';
import { useAuth } from '../context/AuthContext';
import { ProductDescriptionPopover } from '../components/products/ProductDescriptionPopover';
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem
} from '../components/ui/command';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/ui/unsaved-changes-dialog';
import { printSaleTicket as printSaleTicketUtil } from '../utils/printSaleTicket';
import { printSaleInvoiceLetter, printQuoteLetter, downloadQuotePdf } from '../utils/printLetterDocuments';
import { CreditLimitDialog } from '../components/customers/CreditLimitDialog';
import { CustomerDialog } from '../components/customers/CustomerDialog';
import { Checkbox } from '../components/ui/checkbox';
import { printSequentialQuoteTickets } from '../utils/printBatchDocuments';

function _qEnteroALetras(n: number): string {
  if (n === 0) return 'Cero';
  const w29 = ['','Uno','Dos','Tres','Cuatro','Cinco','Seis','Siete','Ocho','Nueve',
    'Diez','Once','Doce','Trece','Catorce','Quince','Dieciséis','Diecisiete','Dieciocho','Diecinueve',
    'Veinte','Veintiuno','Veintidós','Veintitrés','Veinticuatro','Veinticinco',
    'Veintiséis','Veintisiete','Veintiocho','Veintinueve'];
  const dec = ['','','Veinte','Treinta','Cuarenta','Cincuenta','Sesenta','Setenta','Ochenta','Noventa'];
  const cen = ['','Ciento','Doscientos','Trescientos','Cuatrocientos','Quinientos',
    'Seiscientos','Setecientos','Ochocientos','Novecientos'];
  const w1  = ['','Uno','Dos','Tres','Cuatro','Cinco','Seis','Siete','Ocho','Nueve'];
  if (n <= 29) return w29[n];
  if (n < 100) return dec[Math.floor(n / 10)] + (n % 10 ? ' Y ' + w1[n % 10] : '');
  if (n === 100) return 'Cien';
  if (n < 1000) return cen[Math.floor(n / 100)] + (n % 100 ? ' ' + _qEnteroALetras(n % 100) : '');
  if (n < 2000) return 'Mil' + (n % 1000 ? ' ' + _qEnteroALetras(n % 1000) : '');
  if (n < 1_000_000) return _qEnteroALetras(Math.floor(n / 1000)) + ' Mil' + (n % 1000 ? ' ' + _qEnteroALetras(n % 1000) : '');
  return n.toString();
}
function _qNumerosALetras(n: number): string {
  const intPart = Math.floor(n);
  const cents = Math.round((n - intPart) * 100);
  return `${_qEnteroALetras(intPart)} dólares${cents > 0 ? ` con ${cents}/100` : ''}`;
}

/** Formatea un UnitType del backend (ej. "MEDIA_ARROBA") a una etiqueta legible ("Media Arroba"). */
function formatUnitLabel(unitType?: string | null): string {
  if (!unitType) return '';
  return unitType
    .split('_')
    .map(w => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

const quotesFilters: FilterConfig[] = [
  { id: 'search', label: 'Buscar Cotización', type: 'text', placeholder: 'N°, Cliente, Total...' },
  { id: 'status', label: 'Estado', type: 'category', options: [
    { label: 'Pendientes', value: 'PENDIENTE' },
    { label: 'Confirmadas', value: 'CONFIRMADA' },
    { label: 'Canceladas', value: 'CANCELADA' },
    { label: 'Expiradas', value: 'EXPIRADA' }
  ]},
  { id: 'date', label: 'Fecha Específica', type: 'date_range' },
  { id: 'showCancelled', label: 'Solo canceladas', type: 'boolean' }
];
export function Quotes() {
  const { user } = useAuth();
  const [quotes, setQuotes] = useState<QuoteResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  
  const [searchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || 'all';
  const dateFilter = searchParams.get('date') || '';
  const searchTerm = searchParams.get('search') || '';
  const showCancelled = searchParams.get('showCancelled') === 'true';
  const tagFilter = searchParams.get('tagId') || '';

  // Etiquetas personalizadas de cotizaciones
  const [availableTags, setAvailableTags] = useState<QuoteTag[]>([]);
  const [savingDetailTags, setSavingDetailTags] = useState(false);
  const [confirmTagIds, setConfirmTagIds] = useState<number[]>([]);

  const fetchAvailableTags = async () => {
    try {
      const list = await quotesService.getTags();
      setAvailableTags(Array.isArray(list) ? list : []);
    } catch {
      // Silencioso si aún no está aplicada la migración o hay error de red puntual
    }
  };

  const dynamicQuotesFilters = useMemo<FilterConfig[]>(() => {
    const base = [...quotesFilters];
    if (availableTags.length > 0) {
      base.splice(2, 0, {
        id: 'tagId',
        label: 'Etiqueta',
        type: 'category',
        options: availableTags.map((t) => ({ label: t.name, value: String(t.id) })),
      });
    }
    return base;
  }, [availableTags]);

  const navigate = useNavigate();

  const canSeeCosts = !!user && (
    (user.roleId !== undefined && user.roleId <= 3) ||
    ["PROPIETARIO", "ADMINISTRADOR", "SUPERVISOR"].includes(user.role?.toUpperCase() || "")
  );

  // Modales
  const [selectedQuote, setSelectedQuote] = useState<QuoteResponse | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  // Costos y márgenes: ocultos por defecto al abrir cualquier cotización; se revelan al pulsar el botón
  const [costAccess, setCostAccess] = useState<CostAccessResponse | null>(null);
  const [costDialogOpen, setCostDialogOpen] = useState(false);
  const [showCostsExplicitly, setShowCostsExplicitly] = useState(false);
  const showMargin = showCostsExplicitly && (canSeeCosts || costAccess !== null);
  const hideCosts = () => {
    setCostAccess(null);
    setShowCostsExplicitly(false);
  };
  const showCosts = () => {
    setShowCostsExplicitly(true);
  };
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [cancelingId, setCancelingId] = useState<number | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [quoteToCancel, setQuoteToCancel] = useState<QuoteResponse | null>(null);

  const handleOpenCancelModal = (quote: QuoteResponse) => {
    setQuoteToCancel(quote);
    setCancelModalOpen(true);
  };

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [quoteToConfirm, setQuoteToConfirm] = useState<QuoteResponse | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('EFECTIVO');
  const [cashRegisters, setCashRegisters] = useState<CashRegister[]>([]);
  const [selectedCashRegisterId, setSelectedCashRegisterId] = useState<number | null>(null);
  const [transportData, setTransportData] = useState<TransportData | null>(null);
  const [confirmAllowNegativeStock, setConfirmAllowNegativeStock] = useState<boolean>(false);
  const [creditDaysTerm, setCreditDaysTerm] = useState<number>(30);
  const [customCreditDays, setCustomCreditDays] = useState<string>('');
  const [isCustomDays, setIsCustomDays] = useState<boolean>(false);
  const [quickCreditDialogOpen, setQuickCreditDialogOpen] = useState<boolean>(false);
  const [editingCustomerProfile, setEditingCustomerProfile] = useState<any | null>(null);
  const [customerProfileDialogOpen, setCustomerProfileDialogOpen] = useState<boolean>(false);

  // --- Estados para Crear Cotización ---
  const [createQuoteModalOpen, setCreateQuoteModalOpen] = useState(false);
  const [newQuote, setNewQuote] = useState({
    customerId: undefined as number | undefined,
    validDays: 7,
    notes: '',
    items: [] as { productId: number; productName: string; quantity: number; unitPrice: number }[],
    requiresTransport: false,
    vehicleId: undefined as number | undefined,
    deliveryAddress: '',
    tagIds: [] as number[],
  });
  const [productSearchCreate, setProductSearchCreate] = useState('');
  const [productResultsCreate, setProductResultsCreate] = useState<any[]>([]);
  const [customerSearchCreate, setCustomerSearchCreate] = useState('');
  const [customerResultsCreate, setCustomerResultsCreate] = useState<any[]>([]);
  const [selectedCustomerCreate, setSelectedCustomerCreate] = useState<any>(null);
  const [savingQuote, setSavingQuote] = useState(false);

  // --- Estados para Modales Extras de la Guía ---
  const [editCustomerModalOpen, setEditCustomerModalOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<QuoteResponse | null>(null);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [customerResults, setCustomerResults] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [updatingCustomer, setUpdatingCustomer] = useState(false);

  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailQuote, setEmailQuote] = useState<QuoteResponse | null>(null);
  const [destinationEmail, setDestinationEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const [sysConfig, setSysConfig] = useState<any>(null);

  useEffect(() => {
    apiRequest<any>('/system-config').then(setSysConfig).catch(() => {});
    fetchAvailableTags();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchQuotes();
    }, 300);
    return () => clearTimeout(timer);
  }, [pagination.page, statusFilter, dateFilter, searchTerm, showCancelled, tagFilter]);

  // --- Estados para Selección Múltiple y Acciones Masivas ---
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<number[]>([]);
  const [openMenuQuoteId, setOpenMenuQuoteId] = useState<number | null>(null);
  const [batchConfirmModalOpen, setBatchConfirmModalOpen] = useState(false);
  const [batchPaymentMethod, setBatchPaymentMethod] = useState('EFECTIVO');
  const [batchCashRegisterId, setBatchCashRegisterId] = useState<number | null>(null);
  const [batchConfirming, setBatchConfirming] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });

  const fetchQuotes = async () => {
    setLoading(true);
    try {
      const filters: any = { page: pagination.page, limit: pagination.limit };
      if (statusFilter !== 'all') filters.status = statusFilter;
      else if (showCancelled) filters.status = 'CANCELADA';
      else filters.excludeCancelled = true;
      if (dateFilter) filters.startDate = dateFilter;
      if (searchTerm) filters.search = searchTerm;
      if (tagFilter && !isNaN(Number(tagFilter))) filters.tagId = Number(tagFilter);

      const res = await quotesService.getQuotes(filters);
      setQuotes(res.data);
      setPagination({
        page: res.page,
        limit: res.limit,
        total: res.total,
        totalPages: res.totalPages
      });
    } catch (error) {
      toast.error('Error al cargar cotizaciones');
    } finally {
      setLoading(false);
    }
  };

  // Cotizaciones seleccionadas completas (objetos)
  const selectedQuotes = quotes.filter(q => selectedQuoteIds.includes(q.id));
  
  // Cotizaciones elegibles para confirmación: PENDIENTE y vigentes
  const eligibleQuotesForConfirm = selectedQuotes.filter(q => {
    if (q.status !== 'PENDIENTE') return false;
    if (q.validUntil && new Date(q.validUntil) < new Date()) return false;
    return true;
  });

  const allVisibleSelected = quotes.length > 0 && quotes.every(q => selectedQuoteIds.includes(q.id));
  const someVisibleSelected = quotes.some(q => selectedQuoteIds.includes(q.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(quotes.map(q => q.id));
      setSelectedQuoteIds(prev => prev.filter(id => !visibleIds.has(id)));
    } else {
      const visibleIds = quotes.map(q => q.id);
      setSelectedQuoteIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleSelectQuote = (id: number) => {
    setSelectedQuoteIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleOpenBatchConfirmModal = async () => {
    if (eligibleQuotesForConfirm.length === 0) {
      toast.error('Ninguna de las cotizaciones seleccionadas está en estado Pendiente y vigente.');
      return;
    }
    setBatchPaymentMethod('EFECTIVO');
    setBatchCashRegisterId(null);
    setBatchConfirmModalOpen(true);
    try {
      const registers = await cashRegistersService.findAll();
      const active = registers.filter(r => r.isActive);
      setCashRegisters(active);
      if (active.length === 1) setBatchCashRegisterId(active[0].id);
    } catch {
      toast.error('Error al cargar las cajas disponibles');
    }
  };

  const handleProcessBatchConfirm = async () => {
    const requiresCashRegister = batchPaymentMethod !== 'CREDITO' && batchPaymentMethod !== 'CONTRAENTREGA';
    if (requiresCashRegister && !batchCashRegisterId) {
      toast.error('Selecciona la caja a la que se registrará el ingreso');
      return;
    }

    setBatchConfirming(true);
    setBatchProgress({ current: 0, total: eligibleQuotesForConfirm.length });

    let successCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < eligibleQuotesForConfirm.length; i++) {
      const quote = eligibleQuotesForConfirm[i];
      setBatchProgress({ current: i + 1, total: eligibleQuotesForConfirm.length });
      try {
        await quotesService.confirmQuote(quote.id, {
          paymentMethod: batchPaymentMethod,
          ...(requiresCashRegister ? { cashRegisterId: batchCashRegisterId! } : {}),
          ...(quote.requiresTransport ? {
            requiresTransport: true,
            isUrgent: (quote as any).isUrgent ?? false,
            recipientName: (quote as any).recipientName || (quote as any).deliveryAddressRef?.recipientName || undefined,
            recipientPhone: (quote as any).recipientPhone || (quote as any).deliveryAddressRef?.recipientPhone || undefined,
            requiresUrbaneo: (quote as any).requiresUrbaneo ?? (quote as any).deliveryAddressRef?.requiresUrbaneo ?? false,
            urbaneoNotes: (quote as any).urbaneoNotes || (quote as any).deliveryAddressRef?.urbaneoNotes || undefined,
            vehicleId: quote.vehicleId || undefined,
            driverId: quote.driverId || undefined,
            deliveryAddress: quote.deliveryAddress || undefined,
            deliveryAddressData: addressRefToData((quote as any).deliveryAddressRef),
          } : {})
        });
        successCount++;
      } catch (err: any) {
        errors.push(`Cotización #${String(quote.id).padStart(6, '0')}: ${err.message || 'Error desconocido'}`);
      }
    }

    setBatchConfirming(false);
    setBatchConfirmModalOpen(false);
    setSelectedQuoteIds(prev => prev.filter(id => !eligibleQuotesForConfirm.some(q => q.id === id)));
    fetchQuotes();

    if (successCount > 0 && errors.length === 0) {
      toast.success(`${successCount} cotizaciones confirmadas y convertidas en ventas exitosamente.`);
    } else if (successCount > 0 && errors.length > 0) {
      toast.warning(`Se confirmaron ${successCount} cotizaciones. ${errors.length} fallaron:\n${errors.join('\n')}`);
    } else {
      toast.error(`No se pudo confirmar ninguna cotización:\n${errors.join('\n')}`);
    }
  };

  const handleBatchPrintQuoteTickets = async () => {
    if (selectedQuotes.length === 0) {
      toast.error('No hay cotizaciones seleccionadas');
      return;
    }
    await printSequentialQuoteTickets(selectedQuotes, sysConfig);
  };



  const printQuote = async (quote: QuoteResponse) => {
    let fullQuote = quote;
    try {
      fullQuote = await quotesService.getQuoteDetail(quote.id);
    } catch {
      toast.error('Error al cargar la cotización');
      return;
    }

    const fmt = (n: number) => `$${n.toFixed(2)}`;
    const totalNum  = Number(fullQuote.totalAmount);
    const createdAt = new Date(fullQuote.createdAt);
    const validUntil = new Date(fullQuote.validUntil);

    const companyName     = sysConfig?.companyName     || "AGROFERRETERÍA D'CAMPO";
    const companyAddress  = sysConfig?.companyAddress  || '';
    const companyNit      = sysConfig?.companyNit      || '';
    const companyNrc      = sysConfig?.companyNrc      || '';
    const companyPhone    = sysConfig?.companyPhone    || '';
    const companyActivity = sysConfig?.companyActivity || '';

    const customerName  = fullQuote.customer?.name  || 'CONSUMIDOR FINAL';
    const customerPhone = fullQuote.customer?.phone || '';
    const customerEmail = fullQuote.customer?.email || '';
    const customerNit   = fullQuote.customer?.nit   || '';

    const quoteNumber  = String(fullQuote.id).padStart(6, '0');
    const totalInWords = _qNumerosALetras(totalNum);
    const dateStr      = createdAt.toLocaleDateString('es-SV');
    const timeStr      = createdAt.toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' });
    const validStr     = validUntil.toLocaleDateString('es-SV');

    const notes = (fullQuote as any).notes || '';

    const statusLabel: Record<string, string> = {
      PENDIENTE:  'Pendiente',
      CONFIRMADA: 'Confirmada',
      EXPIRADA:   'Expirada',
      CANCELADA:  'Cancelada',
    };

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Cotización ${quoteNumber}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Courier New',monospace;font-size:12px;font-weight:bold;width:80mm;padding:8px;color:#000}
  h1{font-size:15px;text-align:center;font-weight:bold;margin-bottom:2px}
  h2{font-size:13px;text-align:center;font-weight:bold;letter-spacing:2px;margin:4px 0}
  .center{text-align:center} .bold{font-weight:bold}
  hr{border:none;border-top:1px solid #000;margin:5px 0}
  hr.d{border-top:1px dashed #000}
  table{width:100%;border-collapse:collapse;font-size:11px}
  th{font-weight:bold;text-align:left;padding:1px 2px}
  td{padding:1px 2px;vertical-align:top}
  .tr{text-align:right}
  .row{display:flex;justify-content:space-between;gap:4px;margin:1px 0;font-size:11.5px}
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
${companyPhone ? `<div class="center">Tel: ${companyPhone}</div>` : ''}

<hr>
<h2>— COTIZACIÓN —</h2>
<hr>

<div class="row"><span class="bold">No. Cotización:</span><span>${quoteNumber}</span></div>
<div class="row"><span>Fecha:</span><span>${dateStr} ${timeStr}</span></div>
<div class="row"><span>Válida hasta:</span><span class="bold">${validStr}</span></div>
<div class="row"><span>Estado:</span><span>${statusLabel[fullQuote.status] || fullQuote.status}</span></div>
<div class="row"><span>Elaborada por:</span><span>${fullQuote.user?.fullName || '-'}</span></div>

<hr>

<div class="stitle">Datos del cliente</div>
<div class="row"><span>Nombre:</span><span>${customerName}</span></div>
${customerNit   ? `<div class="row"><span>NIT:</span><span>${customerNit}</span></div>` : ''}
${customerPhone ? `<div class="row"><span>Teléfono:</span><span>${customerPhone}</span></div>` : ''}
${customerEmail ? `<div class="row"><span>Correo:</span><span>${customerEmail}</span></div>` : ''}

<hr>

<table>
  <thead><tr>
    <th>Cant</th><th>Descripción</th><th class="tr">P/Unit</th><th class="tr">Total</th>
  </tr></thead>
  <tbody>
    ${fullQuote.items.map(i => `<tr>
      <td>${Number(i.quantity)}${i.unitType ? ` ${formatUnitLabel(i.unitType)}` : ''}</td>
      <td>${i.customName || i.product?.name || ''}</td>
      <td class="tr">${fmt(Number(i.unitPrice))}</td>
      <td class="tr">${fmt(Number(i.totalPrice))}</td>
    </tr>`).join('')}
  </tbody>
</table>

<hr>

<div class="row bold" style="font-size:13px"><span>Total:</span><span>${fmt(totalNum)}</span></div>
<div class="row" style="margin-top:2px"><span class="bold">Total en letras:</span><span>${totalInWords}</span></div>

<hr>

${notes ? `<div class="stitle">Observaciones</div><div style="font-size:10px;margin-bottom:4px">${notes}</div><hr>` : ''}

<div class="center" style="font-size:9.5px;margin-top:4px">Esta cotización es válida hasta el <strong>${validStr}</strong>.</div>
<div class="center" style="font-size:9.5px">Los precios pueden variar sin previo aviso.</div>

<script>window.onload=function(){window.print();setTimeout(function(){window.close()},1500)}</script>
</body></html>`;

    const win = window.open('', '_blank', 'width=520,height=820');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const [printingSaleTicketId, setPrintingSaleTicketId] = useState<number | null>(null);
  const printQuoteSaleTicket = async (quote: QuoteResponse) => {
    if (!quote.sale?.id) {
      toast.error('Esta cotización todavía no tiene una venta asociada');
      return;
    }
    setPrintingSaleTicketId(quote.id);
    try {
      await printSaleTicketUtil({ id: quote.sale.id } as any, sysConfig);
    } catch {
      toast.error('Error al cargar los datos de la venta para imprimir el ticket');
    } finally {
      setPrintingSaleTicketId(null);
    }
  };

  /** Cotización en tamaño carta (el ticket de 80mm sigue disponible con printQuote) */
  const printQuoteLetterDoc = async (quote: QuoteResponse) => {
    try {
      const fullQuote = await quotesService.getQuoteDetail(quote.id);
      printQuoteLetter(fullQuote, sysConfig);
    } catch (e: any) {
      toast.error(e.message || 'Error al cargar la cotización');
    }
  };

  /** Factura / comprobante de venta en tamaño carta, sin datos del DTE */
  const [printingInvoiceId, setPrintingInvoiceId] = useState<number | null>(null);
  const printQuoteSaleInvoice = async (quote: QuoteResponse) => {
    if (!quote.sale?.id) {
      toast.error('Esta cotización todavía no tiene una venta asociada');
      return;
    }
    setPrintingInvoiceId(quote.id);
    try {
      await printSaleInvoiceLetter({ id: quote.sale.id } as any, sysConfig);
    } catch {
      toast.error('Error al cargar los datos de la venta para imprimir la factura');
    } finally {
      setPrintingInvoiceId(null);
    }
  };

  const handleOpenDetail = async (quote: QuoteResponse) => {
    try {
      const fullQuote = await quotesService.getQuoteDetail(quote.id);
      setCostAccess(null);
      setShowCostsExplicitly(false);
      setSelectedQuote(fullQuote);
      setDetailModalOpen(true);
    } catch (e) {
      toast.error('Error al cargar detalles de la cotización');
    }
  };

  const handleCopyProductList = (quote: QuoteResponse) => {
    if (!quote.items || quote.items.length === 0) {
      toast.error('La cotización no tiene productos');
      return;
    }
    const clientName = quote.customer?.name || 'Consumidor Final';
    const quoteNum = `#${quote.id.toString().padStart(6, '0')}`;
    let text = `*LISTADO DE PRODUCTOS — COTIZACIÓN ${quoteNum}*\n`;
    text += `*Cliente:* ${clientName}\n`;
    if (quote.deliveryAddress) {
      text += `*Entrega:* ${quote.deliveryAddress}\n`;
    }
    text += `*Fecha:* ${new Date(quote.createdAt).toLocaleDateString('es-SV')}\n`;
    text += `----------------------------------------\n`;
    quote.items.forEach((item, idx) => {
      const prodName = item.customName || item.product?.name || 'Producto';
      const unit = item.unitType ? `(${formatUnitLabel(item.unitType)})` : '';
      const code = item.product?.internalCode ? `[${item.product.internalCode}] ` : '';
      text += `${idx + 1}. *${item.quantity}* ${unit} — ${code}${prodName}\n`;
    });
    text += `----------------------------------------\n`;
    text += `*Total Cotizado:* $${Number(quote.totalAmount).toFixed(2)}\n`;
    text += `\n_Generado por Agroferr D'Campo_`;

    navigator.clipboard.writeText(text);
    toast.success('Listado de productos copiado al portapapeles', {
      description: 'Listo para compartir por WhatsApp',
    });
  };

  const buildTransportDataFromQuote = (q?: QuoteResponse | null): TransportData => {
    const refData = addressRefToData((q as any)?.deliveryAddressRef);
    const recipientPhone =
      (q as any)?.recipientPhone ||
      refData?.recipientPhone ||
      (q?.customer as any)?.phone ||
      undefined;
    const recipientName =
      (q as any)?.recipientName ||
      refData?.recipientName ||
      q?.customer?.name ||
      undefined;
    const isUrgent = Boolean((q as any)?.isUrgent ?? refData?.isUrgent ?? false);
    const requiresUrbaneo = Boolean((q as any)?.requiresUrbaneo ?? refData?.requiresUrbaneo ?? false);
    const urbaneoNotes = (q as any)?.urbaneoNotes || refData?.urbaneoNotes || undefined;

    return {
      requiresTransport: true,
      isUrgent,
      recipientName,
      recipientPhone,
      requiresUrbaneo,
      urbaneoNotes,
      deliveryAddress: q?.deliveryAddress || (q?.customer as any)?.address || '',
      deliveryAddressData: refData
        ? {
            ...refData,
            recipientName,
            recipientPhone,
            isUrgent,
            requiresUrbaneo,
            urbaneoNotes,
          }
        : undefined,
      vehicleId: q?.vehicleId || undefined,
      driverId: q?.driverId || undefined,
    };
  };

  const handleOpenConfirmModal = async (quote: QuoteResponse) => {
    let fullQuote = quote;
    try {
      fullQuote = await quotesService.getQuoteDetail(quote.id);
    } catch (e) {
      console.error("Error al cargar detalles de la cotización para confirmar:", e);
    }
    setQuoteToConfirm(fullQuote);
    setConfirmTagIds((fullQuote.tags || []).map((t) => t.tagId));
    setConfirmAllowNegativeStock(sysConfig?.allowNegativeStock ?? false);
    setSelectedPaymentMethod('EFECTIVO');
    setTransportData(fullQuote.requiresTransport ? buildTransportDataFromQuote(fullQuote) : null);
    setSelectedCashRegisterId(null);
    setPaymentModalOpen(true);
    try {
      const registers = await cashRegistersService.findAll();
      const active = registers.filter(r => r.isActive);
      setCashRegisters(active);
      if (active.length === 1) setSelectedCashRegisterId(active[0].id);
    } catch (e) {
      toast.error('Error al cargar las cajas disponibles');
    }
  };

  const handleUpdateSelectedQuoteTags = async (tagIds: number[]) => {
    if (!selectedQuote) return;
    setSavingDetailTags(true);
    try {
      const updated = await quotesService.setQuoteTags(selectedQuote.id, tagIds);
      setSelectedQuote(updated);
      setQuotes((prev) => prev.map((q) => (q.id === updated.id ? { ...q, tags: updated.tags } : q)));
    } catch (e: any) {
      toast.error(e?.message || 'No se pudieron actualizar las etiquetas');
    } finally {
      setSavingDetailTags(false);
    }
  };

  const handleConfirmQuote = async () => {
    if (!quoteToConfirm) return;
    const requiresCashRegister = selectedPaymentMethod !== 'CREDITO' && selectedPaymentMethod !== 'CONTRAENTREGA';
    if (requiresCashRegister && !selectedCashRegisterId) {
      toast.error('Selecciona la caja a la que se registrará el ingreso');
      return;
    }
    if (transportData?.requiresTransport) {
      const err = validateTransport(transportData);
      if (err) {
        toast.error(err);
        return;
      }
    }

    if (selectedPaymentMethod === 'CREDITO') {
      if (!quoteToConfirm.customerId) {
        toast.error('Para confirmar una venta a crédito, la cotización debe tener un cliente asignado');
        return;
      }
      const limit = Number(quoteToConfirm.customer?.creditLimit || 0);
      if (limit <= 0) {
        toast.error('Este cliente no posee crédito habilitado. Asígnale crédito antes de confirmar');
        setQuickCreditDialogOpen(true);
        return;
      }
      const days = isCustomDays ? Number(customCreditDays) : creditDaysTerm;
      if (!days || days <= 0) {
        toast.error('Debes definir un plazo válido en días para la venta a crédito');
        return;
      }
    }

    setConfirmingId(quoteToConfirm.id);
    try {
      const effCreditDays = isCustomDays ? Number(customCreditDays) : creditDaysTerm;
      await quotesService.confirmQuote(quoteToConfirm.id, {
        paymentMethod: selectedPaymentMethod,
        allowNegativeStock: confirmAllowNegativeStock,
        tagIds: confirmTagIds,
        ...(requiresCashRegister ? { cashRegisterId: selectedCashRegisterId! } : {}),
        ...(selectedPaymentMethod === 'CREDITO' ? {
          creditDays: effCreditDays,
          dueDate: new Date(Date.now() + effCreditDays * 86400000).toISOString(),
        } : {}),
        ...(transportData && transportData.requiresTransport ? {
          requiresTransport: true,
          vehicleId: transportData.vehicleId,
          driverId: transportData.driverId,
          isUrgent: transportData.isUrgent,
          recipientName: transportData.recipientName,
          recipientPhone: transportData.recipientPhone,
          requiresUrbaneo: transportData.requiresUrbaneo,
          urbaneoNotes: transportData.urbaneoNotes,
          deliveryAddress: transportData.deliveryAddress,
          deliveryAddressData: transportData.deliveryAddressData,
          scheduledAt: transportData.scheduledDeliveryAt,
        } : {
          requiresTransport: false,
        })
      });
      toast.success('Cotización confirmada y venta generada');
      fetchQuotes();
      setPaymentModalOpen(false);
    } catch (error: any) {
      toast.error(error.message || 'Error al confirmar la cotización');
    } finally {
      setConfirmingId(null);
    }
  };

  const handleCancelQuote = (quote: QuoteResponse) => {
    handleOpenCancelModal(quote);
  };


  useEffect(() => {
    if (productSearchCreate.trim().length >= 2) {
      const delay = setTimeout(async () => {
        try {
          const res = await apiRequest<any>(`/catalog/products/search?q=${encodeURIComponent(productSearchCreate.trim())}`);
          setProductResultsCreate(res.data || res || []);
        } catch (e) { console.error(e); }
      }, 400);
      return () => clearTimeout(delay);
    } else {
      setProductResultsCreate([]);
    }
  }, [productSearchCreate]);

  const handleCreateQuote = async () => {
    if (!newQuote.items.length) {
      toast.error('Agrega al menos un producto a la cotización');
      return;
    }
    if (newQuote.requiresTransport) {
      const err = validateTransport({
        requiresTransport: true,
        recipientPhone: (newQuote as any).recipientPhone || (newQuote as any).deliveryAddressData?.recipientPhone,
        deliveryAddressData: (newQuote as any).deliveryAddressData,
      });
      if (err) {
        toast.error(err);
        return;
      }
    }
    setSavingQuote(true);
    try {
      await quotesService.createQuote({
        customerId: selectedCustomerCreate?.id,
        validDays: newQuote.validDays || 7,
        notes: newQuote.notes || undefined,
        requiresTransport: newQuote.requiresTransport,
        isUrgent: newQuote.requiresTransport ? (newQuote as any).isUrgent : undefined,
        recipientName: newQuote.requiresTransport ? (newQuote as any).recipientName : undefined,
        recipientPhone: newQuote.requiresTransport ? (newQuote as any).recipientPhone : undefined,
        requiresUrbaneo: newQuote.requiresTransport ? (newQuote as any).requiresUrbaneo : undefined,
        urbaneoNotes: newQuote.requiresTransport ? (newQuote as any).urbaneoNotes : undefined,
        vehicleId: newQuote.requiresTransport ? newQuote.vehicleId : undefined,
        deliveryAddress: newQuote.requiresTransport ? newQuote.deliveryAddress : undefined,
        deliveryAddressData: newQuote.requiresTransport ? (newQuote as any).deliveryAddressData : undefined,
        tagIds: newQuote.tagIds.length > 0 ? newQuote.tagIds : undefined,
        items: newQuote.items.map(i => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
        })),
      });
      toast.success('Cotización creada exitosamente');
      setCreateQuoteModalOpen(false);
      setNewQuote({ customerId: undefined, validDays: 7, notes: '', items: [], requiresTransport: false, vehicleId: undefined, deliveryAddress: '', tagIds: [] });
      setSelectedCustomerCreate(null);
      setProductSearchCreate('');
      fetchQuotes();
    } catch (e: any) {
      toast.error(e.message || 'Error al crear la cotización');
    } finally {
      setSavingQuote(false);
    }
  };

  // Buscar clientes con debounce
  const searchCustomers = async (query: string) => {
    if (!query || query.trim().length < 2) {
      setCustomerResults([]);
      return;
    }
    setSearchingCustomers(true);
    try {
      const res = await apiRequest<any>(`/customers/search?q=${encodeURIComponent(query)}`);
      setCustomerResults(Array.isArray(res) ? res : []);
    } catch (e) {
      console.error(e);
    } finally {
      setSearchingCustomers(false);
    }
  };

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      searchCustomers(customerSearchQuery);
    }, 300);
    return () => clearTimeout(delayDebounce);
  }, [customerSearchQuery]);



  const handleOpenEditCustomer = (quote: QuoteResponse) => {
    setEditingQuote(quote);
    setSelectedCustomerId(quote.customerId || null);
    setCustomerSearchQuery('');
    setCustomerResults([]);
    setEditCustomerModalOpen(true);
  };

  const handleUpdateCustomer = async () => {
    if (!editingQuote || !selectedCustomerId) {
      toast.error('Seleccione un cliente válido');
      return;
    }
    setUpdatingCustomer(true);
    try {
      await quotesService.updateQuote(editingQuote.id, { customerId: selectedCustomerId });
      toast.success('Cliente de la cotización actualizado con éxito');
      setEditCustomerModalOpen(false);
      fetchQuotes();
      if (selectedQuote && selectedQuote.id === editingQuote.id) {
        const fullQuote = await quotesService.getQuoteDetail(editingQuote.id);
        setSelectedQuote(fullQuote);
      }
    } catch (e: any) {
      toast.error(e.message || 'Error al actualizar cliente');
    } finally {
      setUpdatingCustomer(false);
    }
  };

  const handleOpenEmailModal = (quote: QuoteResponse) => {
    setEmailQuote(quote);
    setDestinationEmail(quote.customer?.email || '');
    setEmailModalOpen(true);
  };

  const handleSendEmail = async () => {
    if (!emailQuote) return;
    if (!destinationEmail || !destinationEmail.includes('@')) {
      toast.error('Ingrese un correo electrónico válido');
      return;
    }
    setSendingEmail(true);
    try {
      await quotesService.resendEmail(emailQuote.id, destinationEmail);
      toast.success('Correo de cotización enviado correctamente');
      setEmailModalOpen(false);
    } catch (e: any) {
      toast.error(e.message || 'Error al enviar correo');
    } finally {
      setSendingEmail(false);
    }
  };

  // Nota: `createQuoteModalOpen` (modal "Nueva Cotización") es código muerto — nunca se abre
  // desde ningún botón, solo se cierra. No se le aplica el guard de cambios sin guardar.
  const isDirty =
    (paymentModalOpen && (
      selectedPaymentMethod !== 'EFECTIVO' ||
      !!(transportData && transportData.requiresTransport)
    )) ||
    (editCustomerModalOpen && selectedCustomerId !== (editingQuote?.customerId ?? null)) ||
    (emailModalOpen && destinationEmail.trim() !== '');
  const { confirmExit, isOpen: exitDialogOpen, handleConfirm: confirmDiscard, handleCancel: cancelDiscard } = useUnsavedChangesGuard(isDirty);

  const getStatusBadge = (quote: QuoteResponse) => {
    if (quote.status === 'EXPIRADA') {
      return <Badge variant="outline" className="border-red-500/30 text-red-500 bg-red-500/5">Expirada</Badge>;
    }
    if (quote.status === 'CANCELADA') {
      return <Badge variant="destructive">Cancelada</Badge>;
    }
    if (quote.status === 'CONFIRMADA') {
      return <Badge variant="success">Confirmada</Badge>;
    }

    // Para PENDIENTE: verificar si está próxima a vencer (3 días)
    const now = new Date();
    const expiry = new Date(quote.validUntil);
    const diffTime = expiry.getTime() - now.getTime();
    const diffDays = diffTime / (1000 * 60 * 60 * 24);

    if (diffDays < 0) {
      return <Badge variant="outline" className="border-rose-500 text-rose-500 bg-rose-500/10 font-bold">Vencida</Badge>;
    }
    if (diffDays <= 3) {
      return <Badge variant="warning" className="animate-pulse bg-amber-500/20 border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold">Por vencer ({Math.ceil(diffDays)}d)</Badge>;
    }
    return <Badge variant="secondary" className="bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20 font-bold">Vigente</Badge>;
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[var(--text-main)]">Cotizaciones</h1>
          <p className="text-[var(--text-sec)]">Gestiona las cotizaciones de clientes y conviértelas en ventas.</p>
        </div>
        <Button onClick={() => navigate('/quotes/new')} className="font-bold whitespace-nowrap bg-[var(--primary)] text-white hover:bg-[var(--primary)]/90">
          <Plus size={16} className="mr-2" /> Nueva Cotización
        </Button>
      </div>

      <div className="bg-[var(--card)] p-4 rounded-xl border border-[var(--border)] shadow-sm">
        <SmartFilter config={dynamicQuotesFilters} />
      </div>

      <div className="rounded-xl border overflow-hidden shadow-sm bg-[var(--card)] border-[var(--border)] flex-1 flex flex-col min-h-0">
        <div className="overflow-x-auto flex-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 text-center">
                  <Checkbox
                    checked={allVisibleSelected ? true : someVisibleSelected ? 'indeterminate' : false}
                    onCheckedChange={toggleSelectAll}
                    aria-label="Seleccionar todas las cotizaciones"
                  />
                </TableHead>
                <TableHead>N° Cotiz</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Vence En</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                <TableHead className="text-center">Envío</TableHead>
                <TableHead className="text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-[var(--text-sec)] animate-pulse">
                    Cargando cotizaciones...
                  </TableCell>
                </TableRow>
              ) : quotes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-[var(--text-sec)] font-medium">
                    No se encontraron cotizaciones con estos filtros
                  </TableCell>
                </TableRow>
              ) : (
                quotes.map(quote => {
                  const isSelected = selectedQuoteIds.includes(quote.id);
                  return (
                  <TableRow
                    key={quote.id}
                    onClick={() => setOpenMenuQuoteId(prev => (prev === quote.id ? null : quote.id))}
                    className={cn(
                      "group hover:bg-[var(--bg)]/30 transition-colors cursor-pointer",
                      isSelected && "bg-[var(--primary)]/5 dark:bg-[var(--primary)]/10"
                    )}
                  >
                    <TableCell className="w-12 text-center" onClick={e => e.stopPropagation()}>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelectQuote(quote.id)}
                        aria-label={`Seleccionar cotización ${quote.id}`}
                      />
                    </TableCell>
                    <TableCell className="font-bold text-[var(--primary)]">
                      #{quote.id.toString().padStart(6, '0')}
                    </TableCell>
                    <TableCell className="text-[var(--text-main)] text-sm">
                      {new Date(quote.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <span className="font-bold text-[var(--text-main)] block">
                        {quote.customer ? quote.customer.name : 'Consumidor Final'}
                      </span>
                      {quote.tags && quote.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {quote.tags.map((qt) => (
                            <QuoteTagBadge key={qt.id} tag={qt.tag} size="xs" />
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="text-sm font-medium">
                        {quote.validDays} días
                      </span>
                      <br/>
                      <span className="text-[10px] text-[var(--text-sec)]">
                        {quote.validUntil ? new Date(quote.validUntil).toLocaleDateString() : 'Sin fecha'}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-black text-[var(--text-main)]">
                      ${Number(quote.totalAmount).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-center">
                      {getStatusBadge(quote)}
                    </TableCell>
                    <TableCell className="text-center">
                      {(() => {
                        if (!quote.requiresTransport) return <span className="text-gray-400 text-xs font-medium">N/A</span>;
                        const dNotes = quote.sale?.deliveryNotes || [];
                        if (dNotes.length > 0) {
                          const dn = dNotes[0];
                          if (dn.status === 'ENTREGADO') return <span className="text-emerald-500 font-bold text-[11px] bg-emerald-500/10 px-2 py-1 rounded-md border border-emerald-500/20">Entregado</span>;
                          if (dn.status === 'EN_RUTA') return <span className="text-blue-500 font-bold text-[11px] bg-blue-500/10 px-2 py-1 rounded-md border border-blue-500/20">En Ruta</span>;
                          if (dn.status === 'CANCELADO') return <span className="text-rose-500 font-bold text-[11px] bg-rose-500/10 px-2 py-1 rounded-md border border-rose-500/20">Cancelado</span>;
                          return <span className="text-amber-500 font-bold text-[11px] bg-amber-500/10 px-2 py-1 rounded-md border border-amber-500/20">Pendiente Envío</span>;
                        }
                        if (quote.status === 'CONFIRMADA') {
                          return <span className="text-amber-500 font-bold text-[11px] bg-amber-500/10 px-2 py-1 rounded-md border border-amber-500/20">Pendiente Envío</span>;
                        }
                        return <span className="text-indigo-500 font-bold text-[11px] bg-indigo-500/10 px-2 py-1 rounded-md border border-indigo-500/20">Con Envío</span>;
                      })()}
                    </TableCell>
                    <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu
                        open={openMenuQuoteId === quote.id}
                        onOpenChange={(isOpen) => setOpenMenuQuoteId(isOpen ? quote.id : null)}
                      >
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">Opciones</Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleOpenDetail(quote)} className="font-bold cursor-pointer">
                            <Eye size={14} className="mr-2 text-[var(--primary)]" /> Ver Detalle
                          </DropdownMenuItem>

                          {quote.status === 'CONFIRMADA' && quote.sale?.id && (
                            <>
                              <DropdownMenuItem
                                onClick={() => printQuoteSaleInvoice(quote)}
                                disabled={printingInvoiceId === quote.id}
                                className="font-bold cursor-pointer"
                              >
                                <FileText size={14} className="mr-2 text-emerald-600" /> Imprimir Factura (Carta)
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => printQuoteSaleTicket(quote)}
                                disabled={printingSaleTicketId === quote.id}
                                className="font-bold cursor-pointer"
                              >
                                <Printer size={14} className="mr-2 text-blue-600" /> Imprimir Ticket de Venta
                              </DropdownMenuItem>
                            </>
                          )}
                          <DropdownMenuItem onClick={() => printQuoteLetterDoc(quote)} className="font-bold cursor-pointer">
                            <FileText size={14} className="mr-2 text-blue-600" /> Imprimir Cotización (Carta)
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={async () => {
                              try {
                                const fullQuote = await quotesService.getQuoteDetail(quote.id);
                                downloadQuotePdf(fullQuote, sysConfig);
                                toast.success(`Descargando Cotización #${quote.id.toString().padStart(6, '0')} en PDF`);
                              } catch {
                                toast.error('Error al generar el PDF de la cotización');
                              }
                            }}
                            className="font-bold cursor-pointer text-emerald-600 focus:text-emerald-700"
                          >
                            <FileDown size={14} className="mr-2 text-emerald-600" /> Descargar en PDF
                          </DropdownMenuItem>
                          {quote.status !== 'CONFIRMADA' && (
                            <DropdownMenuItem onClick={() => printQuote(quote)} className="font-bold cursor-pointer">
                              <Printer size={14} className="mr-2 text-blue-600" /> Imprimir Cotización (Ticket)
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuItem onClick={() => handleOpenEmailModal(quote)} className="font-bold cursor-pointer">
                            <Mail size={14} className="mr-2 text-indigo-600" /> Enviar por Correo
                          </DropdownMenuItem>

                          <DropdownMenuItem onClick={() => navigate('/quotes/new?clone=' + quote.id)} className="font-bold cursor-pointer">
                            <Copy size={14} className="mr-2 text-purple-600" /> Reabrir / Clonar
                          </DropdownMenuItem>
                          
                          {(quote.status === 'PENDIENTE' || (quote.status === 'CONFIRMADA' && user?.roleId === 4 && (!quote.validUntil || new Date(quote.validUntil) >= new Date()))) && (
                            <DropdownMenuItem onClick={() => navigate('/quotes/edit/' + quote.id)} className="font-bold cursor-pointer text-blue-600 focus:text-blue-700">
                              <Edit3 size={14} className="mr-2" /> Editar Cotización
                            </DropdownMenuItem>
                          )}
                          {quote.status === 'PENDIENTE' && (
                            <>
                              <DropdownMenuItem 
                                onClick={() => handleOpenEditCustomer(quote)} 
                                className="font-bold cursor-pointer text-amber-600 focus:text-amber-700"
                              >
                                <UserCog size={14} className="mr-2" />
                                Reasignar Cliente
                              </DropdownMenuItem>
                              {quote.customer && (
                                <DropdownMenuItem 
                                  onClick={async () => {
                                    const custId = quote.customer?.id || quote.customerId;
                                    if (custId) {
                                      try {
                                        const full = await apiRequest(`/customers/${custId}`);
                                        setEditingCustomerProfile(full);
                                      } catch {
                                        setEditingCustomerProfile(quote.customer);
                                      }
                                    } else {
                                      setEditingCustomerProfile(quote.customer);
                                    }
                                    setCustomerProfileDialogOpen(true);
                                  }} 
                                  className="font-bold cursor-pointer text-blue-600 focus:text-blue-700"
                                >
                                  <UserCog size={14} className="mr-2" />
                                  Editar perfil del cliente
                                </DropdownMenuItem>
                              )}
                              
                              {user?.roleId !== 4 && (
                                <DropdownMenuItem 
                                  onClick={() => handleOpenConfirmModal(quote)} 
                                  disabled={confirmingId === quote.id}
                                  className="font-bold cursor-pointer text-emerald-600 focus:text-emerald-700"
                                >
                                  {confirmingId === quote.id ? (
                                    <RefreshCcw size={14} className="mr-2 animate-spin" />
                                  ) : (
                                    <CheckCircle2 size={14} className="mr-2" />
                                  )}
                                  Confirmar a Venta
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem 
                                onClick={() => handleOpenCancelModal(quote)} 
                                className="font-bold cursor-pointer text-destructive focus:text-destructive"
                              >
                                <X size={14} className="mr-2" />
                                Cancelar Cotización
                              </DropdownMenuItem>
                            </>
                          )}
                          {quote.status === 'CONFIRMADA' && quote.sale?.status !== 'CANCELADA' && (
                            <DropdownMenuItem 
                              onClick={() => handleOpenCancelModal(quote)} 
                              className="font-bold cursor-pointer text-destructive focus:text-destructive"
                            >
                              <Ban size={14} className="mr-2" />
                              Cancelar Pedido / Factura
                            </DropdownMenuItem>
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
          itemName="cotizaciones"
          onPageChange={(newPage) =>
            setPagination((p) => ({ ...p, page: newPage }))
          }
        />
      </div>

      {/* Barra de Acciones Globales Flotante */}
      {selectedQuoteIds.length >= 2 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[var(--card)]/95 backdrop-blur-md border border-[var(--border)] shadow-2xl rounded-2xl px-5 py-3.5 flex flex-wrap items-center gap-4 animate-in slide-in-from-bottom-5 duration-200">
          <div className="flex items-center gap-2 pr-3 border-r border-[var(--border)]">
            <Badge variant="default" className="bg-[var(--primary)] text-white font-bold px-2.5 py-1">
              {selectedQuoteIds.length}
            </Badge>
            <div className="text-xs">
              <span className="font-bold text-[var(--text-main)] block">Cotizaciones seleccionadas</span>
              <span className="text-[var(--text-sec)]">
                {eligibleQuotesForConfirm.length} pendientes vigentes
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleOpenBatchConfirmModal}
              disabled={eligibleQuotesForConfirm.length === 0}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm"
            >
              <CheckCircle2 size={15} className="mr-1.5" />
              Confirmar Cotizaciones ({eligibleQuotesForConfirm.length})
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleBatchPrintQuoteTickets}
              className="font-bold border-[var(--border)] hover:bg-[var(--bg)]/50 text-[var(--text-main)]"
            >
              <Printer size={15} className="mr-1.5 text-blue-600" />
              Imprimir Tickets Secuenciales ({selectedQuoteIds.length})
            </Button>

            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedQuoteIds([])}
              className="text-xs text-[var(--text-sec)] hover:text-[var(--text-main)] hover:bg-[var(--bg)]/60"
            >
              <X size={14} className="mr-1" />
              Cancelar
            </Button>
          </div>
        </div>
      )}

      <Dialog open={detailModalOpen} onOpenChange={(open) => {
        setDetailModalOpen(open);
        if (!open) hideCosts();
      }}>
        <DialogContent
          className="flex flex-col p-0 overflow-hidden bg-[var(--card)] border-[var(--border)] w-[95vw] max-w-6xl sm:max-w-6xl max-h-[92vh]"
          style={{ maxWidth: '1250px', width: '95vw' }}
        >
          {selectedQuote && (
            <>
              <div className="p-5 border-b border-[var(--border)] bg-[var(--bg)]/50">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="size-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <FileText size={22} />
                    </div>
                    <div>
                      <h2 className="text-lg font-black text-[var(--text-main)] uppercase tracking-wide">
                        Detalle de Cotización
                      </h2>
                      <p className="text-xs font-mono text-[var(--text-sec)]">
                        #{selectedQuote.id.toString().padStart(6, '0')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyProductList(selectedQuote)}
                      className="font-bold text-xs gap-1.5 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10 cursor-pointer"
                    >
                      <Copy size={13} /> Copiar Listado WhatsApp
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => downloadQuotePdf(selectedQuote, sysConfig)}
                      className="font-bold text-xs gap-1.5 cursor-pointer"
                    >
                      <Printer size={13} /> PDF
                    </Button>
                  </div>
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto overflow-x-hidden p-6 space-y-6 min-w-0">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-[var(--bg)] p-4 rounded-xl border border-[var(--border)]">
                    <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase">Cliente</p>
                    <p className="font-bold text-[var(--text-main)] block truncate">
                      {selectedQuote.customer?.name || 'Consumidor Final'}
                    </p>
                    {selectedQuote.customer?.email && (
                      <span className="text-[10px] text-[var(--text-sec)] block truncate">
                        {selectedQuote.customer.email}
                      </span>
                    )}
                  </div>
                  
                  <div className="bg-[var(--bg)] p-4 rounded-xl border border-[var(--border)]">
                    <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase">Vendedor / Creado por</p>
                    <p className="font-bold text-[var(--text-main)]">{selectedQuote.user?.fullName || 'Sistema'}</p>
                    <span className="text-[10px] text-[var(--text-sec)] block">
                      {new Date(selectedQuote.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="bg-[var(--bg)] p-4 rounded-xl border border-[var(--border)]">
                    <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase">Fecha Límite</p>
                    <p className="font-bold text-[var(--text-main)]">
                      {selectedQuote.validUntil ? new Date(selectedQuote.validUntil).toLocaleDateString() : 'Sin fecha'}
                    </p>
                    <span className="text-[10px] text-[var(--text-sec)] block">
                      Vence en {selectedQuote.validDays} días
                    </span>
                  </div>

                  <div className="bg-[var(--bg)] p-4 rounded-xl border border-[var(--border)]">
                    <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase">Estado</p>
                    <div className="mt-1">{getStatusBadge(selectedQuote)}</div>
                  </div>
                </div>

                {/* Etiquetas personalizadas */}
                <div className="bg-[var(--bg)] p-3.5 rounded-xl border border-[var(--border)] flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider">
                    <TagIcon size={12} />
                    <span>Etiquetas de Cotización</span>
                  </div>
                  <QuoteTagSelector
                    availableTags={availableTags}
                    selectedTagIds={(selectedQuote.tags || []).map((t) => t.tagId)}
                    onChange={handleUpdateSelectedQuoteTags}
                    onTagsCatalogChanged={async () => {
                      await fetchAvailableTags();
                      await fetchQuotes();
                      if (selectedQuote) {
                        const refreshed = await quotesService.getQuoteDetail(selectedQuote.id);
                        setSelectedQuote(refreshed);
                      }
                    }}
                    saving={savingDetailTags}
                    buttonLabel="Añadir etiqueta"
                  />
                </div>

                {selectedQuote.requiresTransport && (
                  <div className="bg-blue-50/50 dark:bg-blue-900/10 p-4 rounded-xl border border-blue-200 dark:border-blue-800/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="size-10 rounded-full bg-blue-100 dark:bg-blue-800/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <TruckIcon size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-blue-900 dark:text-blue-300">Entrega a Domicilio Solicitada</p>
                        <p className="text-xs text-blue-700 dark:text-blue-400 mt-0.5">
                          <span className="font-semibold">Dirección:</span> {selectedQuote.deliveryAddress || 'No especificada'}
                        </p>
                      </div>
                    </div>
                    {(() => {
                      const link = addressMapLink((selectedQuote as any).deliveryAddressRef);
                      if (!link) return null;
                      return (
                        <a
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
                        >
                          <MapPin size={13} /> Ver en mapa
                        </a>
                      );
                    })()}
                  </div>
                )}

                <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                  <Table>
                    <TableHeader className="bg-[var(--bg)]">
                      <TableRow>
                        <TableHead>Cant</TableHead>
                        <TableHead>Producto</TableHead>
                        {showMargin && <TableHead className="text-right text-emerald-700 dark:text-emerald-400">Costo Unit.</TableHead>}
                        {showMargin && <TableHead className="text-right text-emerald-700 dark:text-emerald-400">Margen</TableHead>}
                        <TableHead className="text-right">Precio</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedQuote.items?.map(item => {
                        const factor = Number(item.unitFactor) || 1;
                        const costInfo = costAccess?.items.find(c => c.id === item.id);
                        const catalogCost = Number(item.product?.costPrice) || 0;
                        const rawCost = item.costPrice !== null && item.costPrice !== undefined ? Number(item.costPrice) : null;
                        const fallbackCost = (rawCost !== null && rawCost > 0) ? rawCost : catalogCost;
                        const itemBaseCost = costInfo?.costPrice ?? costInfo?.catalogCostPrice ?? fallbackCost;
                        const unitCost = itemBaseCost * factor;
                        const originalBase = costInfo?.catalogCostPrice ?? (Number(item.product?.costPrice) || 0);
                        const isCustomCost = (costInfo?.costPrice != null && originalBase > 0 && Math.abs(costInfo.costPrice - originalBase) > 0.0001) ||
                          (!costInfo && item.costPrice !== null && item.costPrice !== undefined && originalBase > 0 && Math.abs(Number(item.costPrice) - originalBase) > 0.0001);
                        const unitPrice = Number(item.unitPrice) || 0;
                        const lineMargin = unitCost > 0 ? ((unitPrice - unitCost) / unitCost) * 100 : (unitPrice > 0 ? 100 : 0);

                        return (
                          <TableRow key={item.id} className="hover:bg-[var(--bg)]/50 transition-colors">
                            <TableCell className="py-2 px-3 font-bold text-xs">
                              {item.quantity}
                              {item.unitType && <span className="ml-1 text-[10px] font-bold text-[var(--text-sec)] uppercase">{formatUnitLabel(item.unitType)}</span>}
                            </TableCell>
                            <TableCell className="py-2 px-3">
                              <div className="flex items-center gap-1.5">
                                <div className="font-medium text-xs text-[var(--text-main)] truncate max-w-md">{item.customName || item.product?.name}</div>
                                {item.product && <ProductDescriptionPopover product={item.product} />}
                              </div>
                              {item.product?.internalCode && (
                                <span className="text-[10px] text-[var(--text-sec)] font-mono">{item.product.internalCode}</span>
                              )}
                            </TableCell>
                            {showMargin && (
                              <TableCell className="py-2 px-3 text-right">
                                <div className="flex flex-col items-end">
                                  <span className="font-bold text-xs text-emerald-600 dark:text-emerald-400">
                                    ${unitCost.toFixed(4)}
                                  </span>
                                  {isCustomCost && (
                                    <span
                                      className="text-[9px] font-bold px-1 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 mt-0.5"
                                      title={`Costo ajustado para esta cotización (Original: $${(originalBase * factor).toFixed(4)})`}
                                    >
                                      Ajustado
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                            )}
                            {showMargin && (
                              <TableCell className="py-2 px-3 text-right">
                                <span className={cn(
                                  "font-bold text-xs px-1.5 py-0.5 rounded",
                                  lineMargin < 5 
                                    ? "bg-rose-500/10 text-rose-500" 
                                    : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                )}>
                                  {lineMargin.toFixed(1)}%
                                </span>
                              </TableCell>
                            )}
                            <TableCell className="py-2 px-3 text-right text-xs font-semibold">${unitPrice.toFixed(4)}</TableCell>
                            <TableCell className="py-2 px-3 text-right font-black text-xs text-[var(--primary)]">${Number(item.totalPrice).toFixed(4)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  <div className="p-4 border-t border-[var(--border)] bg-[var(--bg)] flex flex-col md:flex-row justify-between items-end gap-4">
                    <div className="text-[var(--text-sec)]">
                      {showMargin ? (
                        (() => {
                          let totalCost = 0;
                          selectedQuote.items?.forEach(i => {
                            const c = costAccess?.items.find(x => x.id === i.id);
                            const catalogCost = Number(i.product?.costPrice) || 0;
                            const rawCost = i.costPrice !== null && i.costPrice !== undefined ? Number(i.costPrice) : null;
                            const fallbackCost = (rawCost !== null && rawCost > 0) ? rawCost : catalogCost;
                            const cost = c?.costPrice ?? c?.catalogCostPrice ?? fallbackCost;
                            const factor = Number(i.unitFactor) || 1;
                            totalCost += cost * factor * Number(i.quantity);
                          });
                          const estimatedGain = Number(selectedQuote.totalAmount) - totalCost;
                          const gainPercent = totalCost > 0 ? (estimatedGain / totalCost) * 100 : 0;
                          return (
                            <div className="flex items-start gap-4 text-xs font-bold bg-[var(--card)] border border-[var(--border)] p-3 rounded-xl shadow-sm">
                              <div className="flex flex-col">
                                <span className="uppercase text-[10px] tracking-wider mb-1">Costo Total</span>
                                <span className="text-[var(--text-main)]">${totalCost.toFixed(4)}</span>
                              </div>
                              <div className="w-px self-stretch bg-[var(--border)]"></div>
                              <div className="flex flex-col">
                                <span className="uppercase text-[10px] tracking-wider mb-1 text-emerald-600">Ganancia Estimada</span>
                                <div className="flex items-center gap-2">
                                  <span className="text-emerald-600">${estimatedGain.toFixed(4)}</span>
                                  <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded-md border", gainPercent < 5 ? "text-rose-500 border-rose-500/30 bg-rose-500/10" : "text-emerald-600 border-emerald-500/30 bg-emerald-500/10")}>
                                    {gainPercent.toFixed(1)}%
                                  </span>
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-1 -mt-1 -mr-1">
                                <button
                                  type="button"
                                  onClick={hideCosts}
                                  className="h-7 px-2 text-[11px] font-bold rounded-md border border-[var(--border)] text-[var(--text-main)] hover:bg-[var(--bg)] flex items-center gap-1"
                                >
                                  <EyeOff size={13} /> Ocultar
                                </button>
                                {costAccess?.authorizedBy && (
                                  <span className="text-[9px] font-normal text-amber-600">Autorizado por {costAccess.authorizedBy}</span>
                                )}
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        canSeeCosts ? (
                          <button
                            type="button"
                            onClick={showCosts}
                            className="h-8 px-2.5 text-xs font-semibold text-[var(--text-sec)] hover:text-[var(--text-main)] flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] hover:bg-[var(--card)] transition-colors"
                          >
                            <Eye size={14} className="text-emerald-600" />
                            <span>Ver Costos / Márgenes</span>
                          </button>
                        ) : (
                          // Acceso discreto: solo un candado, sin texto que invite a activarlo frente al cliente
                          <button
                            type="button"
                            onClick={() => setCostDialogOpen(true)}
                            title="Información interna"
                            aria-label="Información interna"
                            className="size-7 flex items-center justify-center rounded-md text-[var(--text-sec)]/40 hover:text-[var(--text-sec)] hover:bg-[var(--card)] transition-colors"
                          >
                            <Lock size={13} />
                          </button>
                        )
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider mb-1">Total Cotización</p>
                      <p className="text-3xl font-black text-[var(--primary)]">${Number(selectedQuote.totalAmount).toFixed(4)}</p>
                    </div>
                  </div>
                </div>

                {selectedQuote.sale && (
                  <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 space-y-2 mt-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider">
                        Venta / Factura Asociada
                      </span>
                      <Badge variant={selectedQuote.sale.status === 'CANCELADA' ? 'destructive' : 'success'}>
                        {selectedQuote.sale.status === 'CANCELADA' ? 'Venta Cancelada' : `Venta #${selectedQuote.sale.id}`}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] font-bold text-[var(--text-sec)] uppercase block">Estado Fiscal</span>
                        <span className="font-bold text-[var(--text-main)]">
                          {selectedQuote.sale.dteResponse?.estado === 'PROCESADO'
                            ? `DTE Procesado (${selectedQuote.sale.dteResponse.codigoGeneracion?.slice(0, 8)}...)`
                            : selectedQuote.sale.dteResponse?.estado === 'RECHAZADO'
                            ? 'DTE Invalidado'
                            : 'Sin emitir a Hacienda (Directa)'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-[var(--text-sec)] uppercase block">Cuentas por Cobrar</span>
                        <span className="font-bold text-[var(--text-main)]">
                          {selectedQuote.sale.creditSale
                            ? selectedQuote.sale.creditSale.status === 'ANULADO'
                              ? 'Crédito Anulado'
                              : `Crédito Pendiente ($${Number(selectedQuote.sale.creditSale.remainingAmount).toFixed(2)})`
                            : `Venta Contado (${selectedQuote.sale.paymentMethod || 'Efectivo'})`}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-[var(--text-sec)] uppercase block">Condición</span>
                        <span className="font-bold text-[var(--text-main)]">{selectedQuote.sale.paymentMethod || 'Efectivo'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {selectedQuote.status === 'PENDIENTE' && (
                <div className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/30 flex justify-end gap-3 flex-wrap">
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      downloadQuotePdf(selectedQuote, sysConfig);
                      toast.success(`Descargando Cotización #${selectedQuote.id.toString().padStart(6, '0')} en PDF`);
                    }}
                    className="font-bold text-emerald-600 border-emerald-500/40 hover:bg-emerald-500/10"
                  >
                    <FileDown size={16} className="mr-2 text-emerald-600" /> Descargar PDF
                  </Button>
                  <Button 
                    type="button"
                    variant="outline" 
                    onClick={() => handleCopyProductList(selectedQuote)}
                    className="font-bold text-emerald-600 border-emerald-500/40 hover:bg-emerald-500/10 cursor-pointer"
                  >
                    <Copy size={16} className="mr-2 text-emerald-600" /> Copiar Listado WhatsApp
                  </Button>
                  {selectedQuote.customer && (
                    <Button 
                      variant="outline" 
                      onClick={async () => {
                        const custId = selectedQuote.customer?.id || selectedQuote.customerId;
                        if (custId) {
                          try {
                            const full = await apiRequest(`/customers/${custId}`);
                            setEditingCustomerProfile(full);
                          } catch {
                            setEditingCustomerProfile(selectedQuote.customer);
                          }
                        } else {
                          setEditingCustomerProfile(selectedQuote.customer);
                        }
                        setCustomerProfileDialogOpen(true);
                      }}
                      className="font-bold text-blue-600 border-blue-500/40 hover:bg-blue-500/10"
                    >
                      <UserCog size={16} className="mr-2 text-blue-600" /> Editar Perfil Cliente
                    </Button>
                  )}
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      handleOpenEmailModal(selectedQuote);
                      setDetailModalOpen(false);
                    }}
                    className="font-bold"
                  >
                    <Mail size={16} className="mr-2 text-indigo-600" /> Enviar por Correo
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      handleOpenEditCustomer(selectedQuote);
                      setDetailModalOpen(false);
                    }}
                    className="font-bold"
                  >
                    <UserCog size={16} className="mr-2 text-amber-600" /> Reasignar Cliente
                  </Button>
                  <Button 
                    variant="destructive" 
                    onClick={() => {
                      handleOpenCancelModal(selectedQuote);
                      setDetailModalOpen(false);
                    }}
                    className="font-bold"
                  >
                    Cancelar Cotización
                  </Button>
                  {user?.roleId !== 4 && (
                    <Button 
                      onClick={() => {
                        handleOpenConfirmModal(selectedQuote);
                        setDetailModalOpen(false);
                      }}
                      disabled={confirmingId === selectedQuote.id}
                      className="font-bold text-white bg-[var(--primary)] hover:bg-[var(--primary)]/90"
                    >
                      Confirmar Venta
                    </Button>
                  )}
                </div>
              )}

              {selectedQuote.status === 'CONFIRMADA' && selectedQuote.sale?.status !== 'CANCELADA' && (
                <div className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/30 flex justify-end gap-3 flex-wrap">
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      handleOpenEmailModal(selectedQuote);
                      setDetailModalOpen(false);
                    }}
                    className="font-bold"
                  >
                    <Mail size={16} className="mr-2 text-indigo-600" /> Enviar por Correo
                  </Button>
                  <Button 
                    variant="destructive" 
                    onClick={() => {
                      handleOpenCancelModal(selectedQuote);
                      setDetailModalOpen(false);
                    }}
                    className="font-bold"
                  >
                    <Ban size={16} className="mr-2" /> Cancelar Pedido / Factura
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* DIALOG DE EDITAR CLIENTE (PATCH) */}
      <Dialog open={editCustomerModalOpen} onOpenChange={(o) => o ? setEditCustomerModalOpen(true) : confirmExit(() => setEditCustomerModalOpen(false))}>
        <DialogContent className="sm:max-w-2xl bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCog className="text-amber-500" size={20} />
              Editar Cliente de Cotización
            </DialogTitle>
            <DialogDescription>
              Asocia un cliente de la base de datos a la cotización #{editingQuote?.id}.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase text-[var(--text-sec)]">Buscar Cliente</Label>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-sec)]" />
                <Input 
                  placeholder="Escribe el nombre o documento..." 
                  value={customerSearchQuery}
                  onChange={e => setCustomerSearchQuery(e.target.value)}
                  className="pl-9 bg-[var(--bg)]"
                />
              </div>
              {searchingCustomers && (
                <p className="text-xs text-[var(--text-sec)] animate-pulse">Buscando clientes...</p>
              )}
            </div>

            {customerResults.length > 0 ? (
              <div className="max-h-48 overflow-y-auto border rounded-lg divide-y bg-[var(--bg)]/10">
                {customerResults.map(cust => (
                  <div 
                    key={cust.id} 
                    onClick={() => setSelectedCustomerId(cust.id)}
                    className={cn(
                      "p-3 text-sm cursor-pointer transition-colors flex items-center justify-between",
                      selectedCustomerId === cust.id 
                        ? "bg-[var(--primary)]/10 font-bold border-l-4 border-[var(--primary)]" 
                        : "hover:bg-[var(--bg)]/40"
                    )}
                  >
                    <div>
                      <p className="text-[var(--text-main)] font-semibold">{cust.name}</p>
                      <p className="text-xs text-[var(--text-sec)]">{cust.documentNumber || cust.nit || 'Sin Documento'}</p>
                    </div>
                    {selectedCustomerId === cust.id && (
                      <CheckCircle2 size={16} className="text-[var(--primary)]" />
                    )}
                  </div>
                ))}
              </div>
            ) : customerSearchQuery.trim().length >= 2 ? (
              <p className="text-sm text-[var(--text-sec)] text-center py-4">No se encontraron clientes</p>
            ) : null}
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmExit(() => setEditCustomerModalOpen(false))}>
              Cancelar
            </Button>
            <Button
              onClick={handleUpdateCustomer}
              disabled={updatingCustomer || !selectedCustomerId}
              style={{ backgroundColor: 'var(--primary)', color: '#fff' }}
              className="font-bold"
            >
              {updatingCustomer ? 'Guardando...' : 'Asociar Cliente'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG DE ENVIAR CORREO (resend-email) */}
      <Dialog open={emailModalOpen} onOpenChange={(o) => o ? setEmailModalOpen(true) : confirmExit(() => setEmailModalOpen(false))}>
        <DialogContent className="max-w-md bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="text-indigo-500" size={20} />
              Enviar Cotización por Correo
            </DialogTitle>
            <DialogDescription>
              La cotización se enviará como un reporte al correo especificado.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase text-[var(--text-sec)]">Correo Destinatario</Label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-sec)]" />
                <Input 
                  type="email"
                  placeholder="ejemplo@correo.com" 
                  value={destinationEmail}
                  onChange={e => setDestinationEmail(e.target.value)}
                  className="pl-9 bg-[var(--bg)]"
                />
              </div>
              {emailQuote?.customer && !emailQuote.customer.email && (
                <p className="text-xs text-rose-500 font-bold flex items-center gap-1 mt-1">
                  <AlertCircle size={12} /> El cliente asociado no tiene un correo registrado.
                </p>
              )}
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmExit(() => setEmailModalOpen(false))}>
              Cancelar
            </Button>
            <Button
              onClick={handleSendEmail}
              disabled={sendingEmail || !destinationEmail}
              style={{ backgroundColor: 'var(--primary)', color: '#fff' }}
              className="font-bold flex items-center gap-2"
            >
              {sendingEmail ? (
                <>Enviando...</>
              ) : (
                <>
                  <Send size={14} /> Enviar Correo
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL DE CONFIRMACIÓN MASIVA DE COTIZACIONES */}
      <Dialog open={batchConfirmModalOpen} onOpenChange={setBatchConfirmModalOpen}>
        <DialogContent className="sm:max-w-lg bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-600">
              <CheckCircle2 size={22} />
              Confirmación Masiva de Cotizaciones
            </DialogTitle>
            <DialogDescription>
              Se convertirán en ventas <strong>{eligibleQuotesForConfirm.length}</strong> cotizaciones pendientes seleccionadas.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-2">
            {/* Resumen de documentos */}
            <div className="bg-[var(--bg)]/60 rounded-xl p-3 border border-[var(--border)] max-h-48 overflow-y-auto space-y-2">
              {eligibleQuotesForConfirm.map(q => (
                <div key={q.id} className="flex items-center justify-between text-xs py-1 border-b border-[var(--border)]/50 last:border-0">
                  <div>
                    <span className="font-bold text-[var(--primary)] mr-2">#{String(q.id).padStart(6, '0')}</span>
                    <span className="text-[var(--text-main)]">{q.customer?.name || 'Consumidor Final'}</span>
                    {q.requiresTransport && (
                      <span className="ml-2 text-[10px] text-blue-500 font-semibold">(Con envío)</span>
                    )}
                  </div>
                  <span className="font-mono font-bold">${Number(q.totalAmount).toFixed(2)}</span>
                </div>
              ))}
            </div>

            {/* Total acumulado */}
            <div className="flex items-center justify-between px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Total a Facturar:</span>
              <span className="text-lg font-black text-emerald-700 dark:text-emerald-400 font-mono">
                ${eligibleQuotesForConfirm.reduce((sum, q) => sum + Number(q.totalAmount), 0).toFixed(2)}
              </span>
            </div>

            {/* Selector de Método de Pago */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Método de Pago para las Ventas</Label>
              <Select value={batchPaymentMethod} onValueChange={setBatchPaymentMethod}>
                <SelectTrigger className="bg-[var(--bg)]">
                  <SelectValue placeholder="Seleccione método" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EFECTIVO">Efectivo</SelectItem>
                  <SelectItem value="TARJETA">Tarjeta</SelectItem>
                  <SelectItem value="TRANSFERENCIA">Transferencia</SelectItem>
                  <SelectItem value="CREDITO">Crédito</SelectItem>
                  <SelectItem value="CONTRAENTREGA">Contraentrega</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Selector de Caja Registradora (si no es crédito ni contraentrega) */}
            {batchPaymentMethod !== 'CREDITO' && batchPaymentMethod !== 'CONTRAENTREGA' && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Caja Registradora Receptora *</Label>
                <Select
                  value={batchCashRegisterId ? String(batchCashRegisterId) : ''}
                  onValueChange={v => setBatchCashRegisterId(Number(v))}
                >
                  <SelectTrigger className="bg-[var(--bg)]">
                    <SelectValue placeholder="Seleccione la caja registradora" />
                  </SelectTrigger>
                  <SelectContent>
                    {cashRegisters.map(cr => (
                      <SelectItem key={cr.id} value={String(cr.id)}>
                        {cr.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {cashRegisters.length === 0 && (
                  <p className="text-[11px] text-amber-500 font-medium">
                    No se detectaron cajas activas abiertas en esta sucursal.
                  </p>
                )}
              </div>
            )}

            {/* Barra de progreso si está confirmando */}
            {batchConfirming && (
              <div className="space-y-1.5 bg-[var(--bg)] p-3 rounded-lg border border-[var(--border)]">
                <div className="flex justify-between text-xs font-bold text-[var(--text-sec)]">
                  <span>Procesando cotizaciones...</span>
                  <span>{batchProgress.current} de {batchProgress.total}</span>
                </div>
                <div className="w-full bg-[var(--border)] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full transition-all duration-300"
                    style={{ width: `${(batchProgress.current / Math.max(batchProgress.total, 1)) * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              disabled={batchConfirming}
              onClick={() => setBatchConfirmModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleProcessBatchConfirm}
              disabled={batchConfirming || (batchPaymentMethod !== 'CREDITO' && batchPaymentMethod !== 'CONTRAENTREGA' && !batchCashRegisterId)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {batchConfirming ? (
                <>
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Confirmando...
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} className="mr-2" />
                  Confirmar {eligibleQuotesForConfirm.length} Cotizaciones
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG CONFIRMAR VENTA Y MÉTODO DE PAGO */}
      <Dialog open={paymentModalOpen} onOpenChange={(o) => o ? setPaymentModalOpen(true) : confirmExit(() => setPaymentModalOpen(false))}>
        <DialogContent
          className="sm:max-w-5xl w-[94vw] max-h-[92vh] overflow-y-auto overflow-x-hidden bg-[var(--card)] border-[var(--border)] text-[var(--text-main)] p-6 sm:p-7 flex flex-col"
          style={{ maxWidth: transportData?.requiresTransport ? "1060px" : "860px", width: "94vw" }}
        >
          <DialogHeader className="pb-3 border-b border-[var(--border)]">
            <DialogTitle className="flex items-center gap-2.5 text-lg font-bold text-emerald-600">
              <CheckCircle2 size={22} />
              Confirmar Cotización a Venta
            </DialogTitle>
            <DialogDescription className="text-sm text-[var(--text-sec)]">
              Seleccione el método de pago con el que el cliente liquidará la cotización. Esta venta se sumará a su caja actual.
            </DialogDescription>
          </DialogHeader>

          <div className="py-3 space-y-4 min-w-0 w-full">
            {quoteToConfirm && (
              <div className="p-4 rounded-xl bg-[var(--bg)]/80 border border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black text-sm">
                    #{quoteToConfirm.id}
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[var(--text-sec)] block">Cliente</span>
                    <span className="text-sm font-bold text-[var(--text-main)]">{quoteToConfirm.clientName || 'Cliente General'}</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-[var(--text-sec)] block">Total a cobrar</span>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    ${Number(quoteToConfirm.totalAmount).toFixed(4)}
                  </span>
                </div>
              </div>
            )}

            <div>
              <Label className="text-xs font-bold uppercase text-[var(--text-sec)] tracking-wider mb-2.5 block">
                Método de Pago
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div
                  onClick={() => setSelectedPaymentMethod('EFECTIVO')}
                  className={cn(
                    "border rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all text-center",
                    selectedPaymentMethod === 'EFECTIVO' 
                      ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold shadow-sm ring-1 ring-emerald-500" 
                      : "border-[var(--border)] text-[var(--text-sec)] hover:bg-[var(--bg)] hover:border-emerald-500/40"
                  )}
                >
                  <Banknote size={22} />
                  <span className="text-xs font-semibold">Efectivo</span>
                </div>
                <div 
                  onClick={() => setSelectedPaymentMethod('TRANSFERENCIA')}
                  className={cn(
                    "border rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all text-center",
                    selectedPaymentMethod === 'TRANSFERENCIA' 
                      ? "border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold shadow-sm ring-1 ring-sky-500" 
                      : "border-[var(--border)] text-[var(--text-sec)] hover:bg-[var(--bg)] hover:border-sky-500/40"
                  )}
                >
                  <Smartphone size={22} />
                  <span className="text-xs font-semibold">Transf.</span>
                </div>
                <div 
                  onClick={() => setSelectedPaymentMethod('TARJETA')}
                  className={cn(
                    "border rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all text-center",
                    selectedPaymentMethod === 'TARJETA' 
                      ? "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold shadow-sm ring-1 ring-indigo-500" 
                      : "border-[var(--border)] text-[var(--text-sec)] hover:bg-[var(--bg)] hover:border-indigo-500/40"
                  )}
                >
                  <CreditCard size={22} />
                  <span className="text-xs font-semibold">Tarjeta</span>
                </div>
                <div 
                  onClick={() => setSelectedPaymentMethod('CREDITO')}
                  className={cn(
                    "border rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all text-center",
                    selectedPaymentMethod === 'CREDITO' 
                      ? "border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold shadow-sm ring-1 ring-orange-500" 
                      : "border-[var(--border)] text-[var(--text-sec)] hover:bg-[var(--bg)] hover:border-orange-500/40"
                  )}
                >
                  <Clock size={22} />
                  <span className="text-xs font-semibold">Crédito</span>
                </div>
                <div
                  onClick={() => setSelectedPaymentMethod('CONTRAENTREGA')}
                  className={cn(
                    "border rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all text-center col-span-2 sm:col-span-1",
                    selectedPaymentMethod === 'CONTRAENTREGA'
                      ? "border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-400 font-bold shadow-sm ring-1 ring-purple-500"
                      : "border-[var(--border)] text-[var(--text-sec)] hover:bg-[var(--bg)] hover:border-purple-500/40"
                  )}
                >
                  <PackageCheck size={22} />
                  <span className="text-xs font-semibold">Contraentrega</span>
                </div>
              </div>
              {selectedPaymentMethod === 'CONTRAENTREGA' && (
                <div className="mt-3 p-3 rounded-xl bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 text-xs flex items-center gap-2.5">
                  <Clock size={16} className="text-purple-600 shrink-0" />
                  <span className="text-purple-800 dark:text-purple-300 font-medium">
                    Se registrará como pago pendiente con vencimiento fijo de 2 días. Requiere un cliente registrado.
                  </span>
                </div>
              )}

              {selectedPaymentMethod === 'CREDITO' && (
                <div className="mt-3 space-y-3">
                  {Number(quoteToConfirm?.customer?.creditLimit || 0) <= 0 ? (
                    <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="size-5 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-sm">
                            Este cliente no posee crédito habilitado. ¿Desea asignarle crédito ahora?
                          </p>
                          <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5">
                            Para confirmar la venta al crédito, el cliente debe tener una línea activa y un límite asignado.
                          </p>
                        </div>
                      </div>
                      <div className="flex justify-end pt-1">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setQuickCreditDialogOpen(true)}
                          className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5 cursor-pointer"
                        >
                          <CreditCard size={14} /> Asignar Crédito Ahora
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 space-y-3">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-sec)]">
                          Plazo de Crédito (Requerido)
                        </Label>
                        <span className="text-[11px] font-bold text-emerald-600">
                          Límite: ${Number(quoteToConfirm?.customer?.creditLimit || 0).toFixed(2)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {[3, 7, 15, 30].map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => {
                              setCreditDaysTerm(days);
                              setIsCustomDays(false);
                            }}
                            className={cn(
                              "py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer text-center",
                              !isCustomDays && creditDaysTerm === days
                                ? "border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm ring-1 ring-[var(--primary)]"
                                : "border-[var(--border)] bg-[var(--card)] text-[var(--text-main)] hover:border-[var(--primary)]/50"
                            )}
                          >
                            {days} días
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setIsCustomDays(true)}
                          className={cn(
                            "py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer text-center",
                            isCustomDays
                              ? "border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm ring-1 ring-[var(--primary)]"
                              : "border-[var(--border)] bg-[var(--card)] text-[var(--text-main)] hover:border-[var(--primary)]/50"
                          )}
                        >
                          Personalizado
                        </button>
                      </div>

                      {isCustomDays && (
                        <div className="pt-1 flex items-center gap-2">
                          <Input
                            type="number"
                            min="1"
                            placeholder="Número de días..."
                            value={customCreditDays}
                            onChange={(e) => setCustomCreditDays(e.target.value)}
                            className="h-9 w-36 bg-[var(--card)] font-bold text-sm"
                          />
                          <span className="text-xs text-[var(--text-sec)]">días de plazo</span>
                        </div>
                      )}

                      <div className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--border)] flex items-center justify-between text-xs">
                        <span className="text-[var(--text-sec)] flex items-center gap-1.5">
                          <CalendarIcon size={14} className="text-[var(--primary)]" /> Vencimiento calculado:
                        </span>
                        <span className="font-bold text-[var(--primary)] capitalize">
                          {new Date(Date.now() + (isCustomDays ? (Number(customCreditDays) || 0) : creditDaysTerm) * 86400000).toLocaleDateString('es-SV', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {selectedPaymentMethod !== 'CREDITO' && selectedPaymentMethod !== 'CONTRAENTREGA' && (
              <div className="p-3.5 rounded-xl bg-[var(--bg)]/50 border border-[var(--border)]">
                <Label className="text-xs font-bold uppercase text-[var(--text-sec)] mb-2 block">Caja de Destino</Label>
                <Select
                  value={selectedCashRegisterId ? String(selectedCashRegisterId) : undefined}
                  onValueChange={(v) => setSelectedCashRegisterId(Number(v))}
                >
                  <SelectTrigger className="w-full bg-[var(--card)]">
                    <SelectValue placeholder={cashRegisters.length === 0 ? "No hay cajas activas" : "Selecciona una caja..."} />
                  </SelectTrigger>
                  <SelectContent>
                    {cashRegisters.map(r => (
                      <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-[var(--text-sec)] mt-1.5">El ingreso de esta venta se registrará automáticamente en la caja seleccionada.</p>
              </div>
            )}

            {(() => {
              const zeroStockItemsInQuote = (quoteToConfirm?.items || []).filter((item: any) => {
                const isService = item.product?.isService || item.product?.category?.name?.trim().toLowerCase() === 'servicios';
                if (!item.product?.trackStock || isService) return false;
                const invQty = item.product?.inventory?.[0]?.quantity !== undefined
                  ? Number(item.product.inventory[0].quantity)
                  : (item.product?.stock !== undefined ? Number(item.product.stock) : 0);
                const neededQty = Number(item.quantity) * (Number(item.unitFactor) || 1);
                return invQty <= 0 || invQty < neededQty;
              });

              if (zeroStockItemsInQuote.length === 0) return null;

              return (
                <div className="p-4 rounded-2xl border border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300 space-y-3.5 animate-in fade-in w-full">
                  <div className="flex items-start gap-3">
                    <div className="size-9 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                      <AlertTriangle size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-black text-xs sm:text-sm uppercase tracking-wide text-amber-900 dark:text-amber-200">
                        Advertencia: Venta sin existencia en inventario
                      </h4>
                      <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5 leading-relaxed">
                        Esta cotización contiene productos que <strong>no tienen existencia disponible</strong>. Esta venta quedará registrada como encargo en Kardex y en la bitácora de auditoría.
                      </p>
                    </div>
                  </div>

                  <div className="bg-[var(--card)] rounded-xl p-3 border border-amber-500/30 space-y-2 w-full">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-sec)] block">
                      Productos sin existencia en esta venta:
                    </span>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {zeroStockItemsInQuote.map((item: any) => {
                        const invQty = item.product?.inventory?.[0]?.quantity !== undefined
                          ? Number(item.product.inventory[0].quantity)
                          : (item.product?.stock !== undefined ? Number(item.product.stock) : 0);
                        const neededQty = Number(item.quantity) * (Number(item.unitFactor) || 1);
                        return (
                          <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-1.5 sm:gap-4 py-2 px-3 rounded-lg bg-[var(--bg)]/80 border border-[var(--border)]">
                            <span className="font-semibold text-[var(--text-main)] truncate min-w-0 flex-1">
                              {item.customName || item.product?.name || `Producto #${item.productId}`}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                                Stock actual: {invQty}
                              </span>
                              <span className="text-[var(--text-sec)] text-xs">
                                → Vendiendo: <strong className="text-[var(--text-main)]">{neededQty} {item.product?.unit || item.unitType || 'UNIDAD'}</strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Opciones de Existencia en 0 vs Negativo */}
                  <div className="w-full text-left space-y-2 pt-0.5">
                    <Label className="text-xs font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wider block">
                      ¿Desea dejar la existencia en 0 o permitir existencia negativa?
                    </Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setConfirmAllowNegativeStock(false)}
                        className={cn(
                          "p-3.5 rounded-xl border text-left transition-all flex flex-col gap-1 cursor-pointer",
                          !confirmAllowNegativeStock
                            ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--text-main)] font-bold shadow-sm ring-1 ring-[var(--primary)]"
                            : "border-[var(--border)] bg-[var(--card)] text-[var(--text-sec)] hover:border-[var(--primary)]/40 hover:bg-[var(--bg)]/50"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold flex items-center gap-2 text-xs text-[var(--text-main)]">
                            <span className={cn("size-2.5 rounded-full", !confirmAllowNegativeStock ? "bg-[var(--primary)]" : "bg-zinc-400")} />
                            Dejar en 0
                          </span>
                          {!confirmAllowNegativeStock && (
                            <span className="text-[10px] font-bold text-[var(--primary)] uppercase tracking-wider">Activo</span>
                          )}
                        </div>
                        <span className="text-[11px] text-[var(--text-sec)] font-normal leading-relaxed">
                          La existencia no bajará a números negativos tras confirmar.
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmAllowNegativeStock(true)}
                        className={cn(
                          "p-3.5 rounded-xl border text-left transition-all flex flex-col gap-1 cursor-pointer",
                          confirmAllowNegativeStock
                            ? "border-amber-500 bg-amber-500/10 text-[var(--text-main)] font-bold shadow-sm ring-1 ring-amber-500"
                            : "border-[var(--border)] bg-[var(--card)] text-[var(--text-sec)] hover:border-amber-400 hover:bg-[var(--bg)]/50"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
                            <span className={cn("size-2.5 rounded-full", confirmAllowNegativeStock ? "bg-amber-500" : "bg-zinc-400")} />
                            Permitir negativo
                          </span>
                          {confirmAllowNegativeStock && (
                            <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">Activo</span>
                          )}
                        </div>
                        <span className="text-[11px] text-[var(--text-sec)] font-normal leading-relaxed">
                          Refleja saldo negativo (ej. -1) para reponer existencia en próximas entradas.
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* SELECTOR INTEGRADO DE TIPO DE DESPACHO */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider">
                  Método de Entrega / Despacho
                </Label>
                {transportData?.requiresTransport ? (
                  <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800 flex items-center gap-1.5">
                    <TruckIcon size={12} /> Despacho a Domicilio
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
                    <Store size={12} /> Retiro en Tienda
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 p-1.5 bg-[var(--bg)] rounded-xl border border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setTransportData((prev) => (prev ? { ...prev, requiresTransport: false } : null))}
                  className={cn(
                    "flex items-center justify-center gap-2.5 py-3 px-4 rounded-lg font-bold text-sm transition-all cursor-pointer",
                    !transportData?.requiresTransport
                      ? "bg-emerald-600 text-white shadow-md ring-2 ring-emerald-500/20"
                      : "text-[var(--text-sec)] hover:text-[var(--text-main)] hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                  )}
                >
                  <Store size={18} />
                  <span>Retiro en Tienda</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (transportData?.requiresTransport) return;
                    setTransportData((prev) =>
                      prev
                        ? { ...prev, requiresTransport: true }
                        : buildTransportDataFromQuote(quoteToConfirm),
                    );
                  }}
                  className={cn(
                    "flex items-center justify-center gap-2.5 py-3 px-4 rounded-lg font-bold text-sm transition-all cursor-pointer",
                    transportData?.requiresTransport
                      ? "bg-blue-600 text-white shadow-md ring-2 ring-blue-500/20"
                      : "text-[var(--text-sec)] hover:text-[var(--text-main)] hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                  )}
                >
                  <TruckIcon size={18} />
                  <span>Entrega a Domicilio</span>
                </button>
              </div>

              {!transportData?.requiresTransport ? (
                <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/40 text-xs flex items-center gap-3 text-emerald-800 dark:text-emerald-300">
                  <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 shrink-0">
                    <Store size={18} />
                  </div>
                  <div>
                    <p className="font-bold">Retiro en Tienda Seleccionado</p>
                    <p className="opacity-90 mt-0.5">El cliente retirará los productos directamente en el mostrador de tienda. No se generará albarán de transporte.</p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-900/20 border border-blue-200/80 dark:border-blue-800/40 text-xs flex items-center gap-3 text-blue-800 dark:text-blue-300">
                  <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 shrink-0">
                    <TruckIcon size={18} />
                  </div>
                  <div>
                    <p className="font-bold">Entrega a Domicilio Seleccionada</p>
                    <p className="opacity-90 mt-0.5">Al confirmar, se generará la venta y automáticamente el albarán de entrega con los datos logísticos y geográficos indicados abajo.</p>
                  </div>
                </div>
              )}
            </div>

            {transportData?.requiresTransport && (
              <div id="quote-transport-section" className="scroll-mt-4 pt-1">
                <TransportSelector
                  customerId={quoteToConfirm?.customerId}
                  value={transportData}
                  onChange={setTransportData}
                  disabled={!!confirmingId}
                  hideHeaderToggle={true}
                  wideLayout={true}
                />
              </div>
            )}

            {/* Etiquetas personalizadas al confirmar */}
            <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider flex items-center gap-1.5">
                  <TagIcon size={13} /> Etiquetas de Cotización (Opcional)
                </Label>
                <span className="text-[10px] text-[var(--text-sec)]">
                  No modifica estados financieros
                </span>
              </div>
              <QuoteTagSelector
                availableTags={availableTags}
                selectedTagIds={confirmTagIds}
                onChange={setConfirmTagIds}
                onTagsCatalogChanged={fetchAvailableTags}
                disabled={!!confirmingId}
                buttonLabel="Añadir etiqueta"
              />
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-[var(--border)] flex sm:justify-end gap-3">
            <Button variant="outline" onClick={() => confirmExit(() => setPaymentModalOpen(false))} disabled={!!confirmingId}>
              Cancelar
            </Button>
            <Button
              onClick={handleConfirmQuote}
              disabled={!!confirmingId || (selectedPaymentMethod !== 'CREDITO' && selectedPaymentMethod !== 'CONTRAENTREGA' && !selectedCashRegisterId)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-2 px-6"
            >
              {confirmingId ? (
                <><RefreshCcw size={16} className="animate-spin" /> Procesando...</>
              ) : (
                <><CheckCircle2 size={18} /> Confirmar Venta</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL CREAR COTIZACIÓN */}
      <Dialog open={createQuoteModalOpen} onOpenChange={setCreateQuoteModalOpen}>
        <DialogContent
          className="w-[94vw] sm:max-w-5xl max-h-[90vh] flex flex-col p-0 bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]"
          style={{ maxWidth: "1060px", width: "94vw" }}
        >
          <DialogHeader className="p-6 border-b border-[var(--border)]">
            <DialogTitle className="flex items-center gap-2 text-2xl text-[var(--primary)]">
              <FileText /> Nueva Cotización
            </DialogTitle>
            <DialogDescription>
              Crea una cotización para un cliente. Puedes indicar si requiere entrega a domicilio.
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-6 space-y-6 min-w-0">
            {/* Fila 1: Cliente + Vigencia */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Búsqueda de cliente */}
              <div className="space-y-2">
                <Label className="font-bold text-xs uppercase text-[var(--text-sec)]">Cliente (Opcional)</Label>
                {selectedCustomerCreate ? (
                  <div className="flex items-center justify-between p-3 rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                    <div>
                      <p className="font-bold text-sm">{selectedCustomerCreate.name}</p>
                      <p className="text-xs text-[var(--text-sec)]">{selectedCustomerCreate.documentNumber || selectedCustomerCreate.nit || 'Sin documento'}</p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => { setSelectedCustomerCreate(null); setCustomerSearchCreate(''); }}>
                      <X size={14} />
                    </Button>
                  </div>
                ) : (
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-sec)]" />
                    <Input
                      className="pl-9 bg-[var(--bg)]"
                      placeholder="Buscar cliente por nombre..."
                      value={customerSearchCreate}
                      onChange={e => {
                        setCustomerSearchCreate(e.target.value);
                        if (e.target.value.length > 1) {
                          apiRequest<any>(`/customers/search?q=${encodeURIComponent(e.target.value)}`)
                            .then(res => setCustomerResultsCreate(Array.isArray(res) ? res : []))
                            .catch(console.error);
                        } else {
                          setCustomerResultsCreate([]);
                        }
                      }}
                    />
                    {customerResultsCreate.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-[var(--card)] border border-[var(--border)] rounded-lg shadow-xl z-50 max-h-40 overflow-y-auto">
                        {customerResultsCreate.map(c => (
                          <div
                            key={c.id}
                            className="p-3 hover:bg-[var(--bg)]/50 cursor-pointer flex justify-between border-b border-[var(--border)] text-sm"
                            onClick={() => { setSelectedCustomerCreate(c); setCustomerResultsCreate([]); setCustomerSearchCreate(''); }}
                          >
                            <span className="font-bold">{c.name}</span>
                            <span className="text-[var(--text-sec)] text-xs">{c.documentNumber || c.nit || ''}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              
              {/* Vigencia en días */}
              <div className="space-y-2">
                <Label className="font-bold text-xs uppercase text-[var(--text-sec)]">Vigencia (días)</Label>
                <Select
                  value={String(newQuote.validDays)}
                  onValueChange={v => setNewQuote(prev => ({ ...prev, validDays: Number(v) }))}
                >
                  <SelectTrigger className="bg-[var(--bg)]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3">3 días</SelectItem>
                    <SelectItem value="7">7 días</SelectItem>
                    <SelectItem value="15">15 días</SelectItem>
                    <SelectItem value="30">30 días</SelectItem>
                    <SelectItem value="60">60 días</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Fila 2: Transporte + Notas */}
            <div className="space-y-4">
              <TransportSelector
                customerId={selectedCustomerCreate?.id}
                wideLayout={true}
                value={newQuote.requiresTransport ? {
                  requiresTransport: true,
                  deliveryAddress: newQuote.deliveryAddress,
                  deliveryAddressData: (newQuote as any).deliveryAddressData,
                  isUrgent: (newQuote as any).isUrgent,
                  recipientName: (newQuote as any).recipientName,
                  recipientPhone: (newQuote as any).recipientPhone,
                  requiresUrbaneo: (newQuote as any).requiresUrbaneo,
                  urbaneoNotes: (newQuote as any).urbaneoNotes,
                  vehicleId: newQuote.vehicleId,
                } : null}
                onChange={val => {
                  setNewQuote(prev => ({
                    ...prev,
                    requiresTransport: !!val?.requiresTransport,
                    deliveryAddress: val?.deliveryAddress || '',
                    deliveryAddressData: val?.deliveryAddressData,
                    isUrgent: val?.isUrgent,
                    recipientName: val?.recipientName,
                    recipientPhone: val?.recipientPhone,
                    requiresUrbaneo: val?.requiresUrbaneo,
                    urbaneoNotes: val?.urbaneoNotes,
                    vehicleId: val?.vehicleId,
                  } as any));
                }}
              />

              {/* Notas */}
              <div className="space-y-2">
                <Label className="font-bold text-xs uppercase text-[var(--text-sec)]">Notas (Opcional)</Label>
                <Input
                  placeholder="Condiciones especiales, comentarios..."
                  value={newQuote.notes}
                  onChange={e => setNewQuote(prev => ({ ...prev, notes: e.target.value }))}
                  className="bg-[var(--bg)]"
                />
              </div>
            </div>

            {/* Búsqueda de productos mejorada con soporte de teclado */}
            <div className="border border-[var(--border)] rounded-xl overflow-hidden bg-[var(--card)] shadow-sm">
              <Command shouldFilter={false} className="w-full bg-transparent">
                <CommandInput 
                  placeholder="Buscar producto por nombre o código... (Usa las flechas y Enter)"
                  value={productSearchCreate}
                  onValueChange={setProductSearchCreate}
                  className="h-12 text-sm"
                />
                <CommandList className={cn("transition-all", productSearchCreate.trim().length >= 2 ? "max-h-80 overflow-y-auto border-t border-[var(--border)]" : "max-h-0 hidden")}>
                  {productSearchCreate.trim().length >= 2 && productResultsCreate.length === 0 ? (
                    <CommandEmpty className="py-6 text-center text-sm text-[var(--text-sec)]">
                      No se encontraron productos.
                    </CommandEmpty>
                  ) : (
                    <CommandGroup heading={`Resultados (${productResultsCreate.length}) — Presiona Enter para seleccionar`}>
                      {productResultsCreate.map(p => {
                        const price = p.price || (p.prices?.[0]?.price) || 0;
                        const stock = p.inventory?.[0]?.quantity ?? p.stock ?? 'N/A';
                        return (
                          <CommandItem
                            key={p.id}
                            value={p.id.toString()}
                            onSelect={() => {
                              const existing = newQuote.items.find(i => i.productId === p.id);
                              if (existing) { toast.info('Producto ya agregado'); return; }
                              
                              setNewQuote(prev => ({
                                ...prev,
                                items: [...prev.items, {
                                  productId: p.id,
                                  productName: p.name,
                                  quantity: 1,
                                  unitPrice: Number(price),
                                }]
                              }));
                              setProductSearchCreate('');
                              setProductResultsCreate([]);
                            }}
                            className="flex justify-between items-center py-3 cursor-pointer"
                          >
                            <div className="flex flex-col">
                              <span className="font-bold text-[var(--text-main)] text-sm leading-tight">{p.name}</span>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-[10px] bg-[var(--bg)] border border-[var(--border)] px-1.5 py-0.5 rounded text-[var(--text-sec)] font-mono">
                                  {p.internalCode || p.barcode || 'S/C'}
                                </span>
                                <span className={cn(
                                  "text-[10px] font-bold", 
                                  Number(stock) > 0 ? "text-emerald-600" : "text-rose-500"
                                )}>
                                  Stock: {stock}
                                </span>
                              </div>
                            </div>
                            <span className="text-[var(--primary)] font-black text-sm">
                              ${Number(price).toFixed(4)}
                            </span>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  )}
                </CommandList>
              </Command>
            </div>

            {/* Lista de items */}
            {newQuote.items.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--card)]">
                <Table>
                  <TableHeader className="bg-[var(--bg)]">
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead className="w-28 text-center">Cantidad</TableHead>
                      <TableHead className="w-32 text-center">Precio Unit.</TableHead>
                      <TableHead className="w-28 text-right">Subtotal</TableHead>
                      <TableHead className="w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {newQuote.items.map((item, idx) => (
                      <TableRow key={item.productId}>
                        <TableCell className="font-bold text-sm">{item.productName}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 justify-center">
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => {
                              const items = [...newQuote.items];
                              if (items[idx].quantity > 1) items[idx].quantity--;
                              setNewQuote(prev => ({ ...prev, items }));
                            }}>-</Button>
                            <span className="w-8 text-center font-bold">{item.quantity}</span>
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => {
                              const items = [...newQuote.items];
                              items[idx].quantity++;
                              setNewQuote(prev => ({ ...prev, items }));
                            }}>+</Button>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            className="w-24 text-center h-8 bg-[var(--bg)]"
                            value={item.unitPrice}
                            min={0}
                            step={0.01}
                            onChange={e => {
                              const items = [...newQuote.items];
                              items[idx].unitPrice = Number(e.target.value);
                              setNewQuote(prev => ({ ...prev, items }));
                            }}
                          />
                        </TableCell>
                        <TableCell className="text-right font-bold text-[var(--primary)]">
                          ${(item.quantity * item.unitPrice).toFixed(4)}
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" className="text-destructive h-7 w-7" onClick={() => {
                            setNewQuote(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
                          }}>
                            <Trash2 size={14} />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="p-4 bg-[var(--bg)] flex justify-end border-t border-[var(--border)]">
                  <div className="text-right">
                    <p className="text-sm text-[var(--text-sec)]">Total Cotización</p>
                    <p className="text-2xl font-black text-[var(--primary)]">
                      ${newQuote.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0).toFixed(4)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] space-y-2">
              <Label className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider flex items-center gap-1.5">
                <TagIcon size={13} /> Etiquetas (Opcional)
              </Label>
              <QuoteTagSelector
                availableTags={availableTags}
                selectedTagIds={newQuote.tagIds}
                onChange={(ids) => setNewQuote((prev) => ({ ...prev, tagIds: ids }))}
                onTagsCatalogChanged={fetchAvailableTags}
                buttonLabel="Añadir etiqueta"
              />
            </div>
          </div>
          
          <DialogFooter className="p-6 border-t border-[var(--border)] bg-[var(--card)]">
            <Button variant="outline" onClick={() => setCreateQuoteModalOpen(false)}>Cancelar</Button>
            <Button
              onClick={handleCreateQuote}
              disabled={savingQuote || !newQuote.items.length}
              style={{ backgroundColor: 'var(--primary)', color: '#fff' }}
              className="font-bold"
            >
              {savingQuote ? 'Guardando...' : 'Crear Cotización'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CostAccessDialog
        open={costDialogOpen}
        onOpenChange={setCostDialogOpen}
        quoteId={selectedQuote?.id ?? null}
        onGranted={(access) => {
          setCostAccess(access);
          setShowCostsExplicitly(true);
        }}
      />

      <CancelQuoteDialog
        open={cancelModalOpen}
        onOpenChange={setCancelModalOpen}
        quote={quoteToCancel}
        currentUser={user}
        onSuccess={() => {
          fetchQuotes();
          if (selectedQuote && quoteToCancel && selectedQuote.id === quoteToCancel.id) {
            quotesService.getQuoteById(selectedQuote.id).then(setSelectedQuote).catch(() => {});
          }
        }}
      />

      <CreditLimitDialog
        open={quickCreditDialogOpen}
        onOpenChange={setQuickCreditDialogOpen}
        customer={quoteToConfirm?.customer}
        onSuccess={async () => {
          toast.success('Línea de crédito activada correctamente');
          if (quoteToConfirm) {
            const refreshed = await quotesService.getQuoteDetail(quoteToConfirm.id);
            setQuoteToConfirm(refreshed);
          }
          await fetchQuotes();
        }}
      />

      <CustomerDialog
        open={customerProfileDialogOpen}
        onOpenChange={setCustomerProfileDialogOpen}
        customer={editingCustomerProfile}
        onSuccess={async () => {
          toast.success('Perfil del cliente guardado exitosamente');
          await fetchQuotes();
          if (selectedQuote && editingCustomerProfile && selectedQuote.customerId === editingCustomerProfile.id) {
            const refreshed = await quotesService.getQuoteDetail(selectedQuote.id);
            setSelectedQuote(refreshed);
          }
          if (quoteToConfirm && editingCustomerProfile && quoteToConfirm.customerId === editingCustomerProfile.id) {
            const refreshed = await quotesService.getQuoteDetail(quoteToConfirm.id);
            setQuoteToConfirm(refreshed);
          }
        }}
      />

      <UnsavedChangesDialog open={exitDialogOpen} onConfirm={confirmDiscard} onCancel={cancelDiscard} />
    </div>
  );
}
