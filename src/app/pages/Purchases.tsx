import React, { useState, useEffect, useMemo } from 'react';
import { 
  Search, FileText, CheckCircle2, AlertCircle, Eye, Plus, 
  Trash2, RefreshCcw, Filter, Calendar as CalendarIcon, Store, Package, Download, X,
  ArrowDownToLine, DollarSign, Printer, Check, ChevronsUpDown, Paperclip, Loader2,
  Pencil, History, Clock, User as UserIcon, ShieldAlert, ChevronDown, ChevronUp
} from 'lucide-react';
import { useSearchParams } from 'react-router';
import { SupplierManager } from '../components/suppliers/SupplierManager';
import { Payables } from './Payables';
import { purchasesService, PurchaseResponse, CreatePurchaseDto, UpdatePurchaseDto, PurchaseAuditLog, getSuppliers, UnlinkedPayment } from '../services/purchases.service';
import { searchProducts } from '../services/sales.service';
import { uploadsService } from '../services/uploads.service';
import { SupplierInvoiceViewer } from '../components/purchases/SupplierInvoiceViewer';
import { ProductFormDialog } from '../components/products/ProductFormDialog';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { cn } from '../components/ui/utils';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { NumberInput } from '../components/ui/number-input';
import { Card } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../components/ui/command';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { Label } from '../components/ui/label';
import { SmartFilter, FilterConfig } from '../components/ui/smart-filter';
import { Switch } from '../components/ui/switch';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/ui/unsaved-changes-dialog';

import { Checkbox } from '../components/ui/checkbox';
import { PaginationBar } from '../components/ui/pagination';
import { printSequentialPurchaseOrders, printSequentialPurchasePaymentReceipts } from '../utils/printBatchDocuments';

function AuditComparison({ previous, modified }: { previous: any; modified: any }) {
  const [open, setOpen] = useState(false);

  if (!previous || !modified) return null;

  return (
    <div className="pt-2 border-t border-[var(--border)]">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(!open)}
        className="text-xs font-semibold text-[var(--primary)] hover:underline p-0 h-auto flex items-center gap-1"
      >
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {open ? 'Ocultar comparativa completa' : 'Ver comparativa completa (Anterior vs Modificado)'}
      </Button>

      {open && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 text-xs">
          <div className="p-3 rounded-lg border border-red-500/20 bg-red-500/5 space-y-2">
            <p className="font-bold text-red-600 flex items-center gap-1">
              <span>● Estado Anterior</span>
            </p>
            <p><strong>Proveedor:</strong> {previous.supplierName || `ID ${previous.supplierId}`}</p>
            <p><strong>Total:</strong> ${Number(previous.totalAmount).toFixed(2)}</p>
            {previous.referenceDoc && <p><strong>Doc Ref:</strong> {previous.referenceDoc}</p>}
            {previous.notes && <p><strong>Notas:</strong> {previous.notes}</p>}
            <div className="border-t pt-2 space-y-1">
              <p className="font-semibold text-muted-foreground text-[11px]">Productos ({previous.items?.length || 0}):</p>
              {previous.items?.map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between text-[11px] py-0.5 border-b last:border-0 border-red-500/10">
                  <span className="truncate pr-2">{item.productName || `Prod #${item.productId}`}</span>
                  <span className="font-mono shrink-0">{item.quantity} x ${Number(item.unitCost).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 space-y-2">
            <p className="font-bold text-emerald-600 flex items-center gap-1">
              <span>● Estado Modificado</span>
            </p>
            <p><strong>Proveedor:</strong> {modified.supplierName || `ID ${modified.supplierId}`}</p>
            <p><strong>Total:</strong> ${Number(modified.totalAmount).toFixed(2)}</p>
            {modified.referenceDoc && <p><strong>Doc Ref:</strong> {modified.referenceDoc}</p>}
            {modified.notes && <p><strong>Notas:</strong> {modified.notes}</p>}
            <div className="border-t pt-2 space-y-1">
              <p className="font-semibold text-muted-foreground text-[11px]">Productos ({modified.items?.length || 0}):</p>
              {modified.items?.map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between text-[11px] py-0.5 border-b last:border-0 border-emerald-500/10">
                  <span className="truncate pr-2">{item.productName || `Prod #${item.productId}`}</span>
                  <span className="font-mono shrink-0">{item.quantity} x ${Number(item.unitCost).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Purchases() {
  const [activeTab, setActiveTab] = useState<'compras' | 'proveedores' | 'pagar'>('compras');

  const [purchases, setPurchases] = useState<PurchaseResponse[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  
  // Selección Múltiple y Acciones Masivas
  const [selectedPurchaseIds, setSelectedPurchaseIds] = useState<number[]>([]);
  const [openMenuPurchaseId, setOpenMenuPurchaseId] = useState<number | null>(null);

  const selectedPurchases = purchases.filter((p: any) => selectedPurchaseIds.includes(p.id));
  const paidSelectedPurchases = selectedPurchases.filter((p: any) => p.isPaid);
  const draftSelectedPurchases = selectedPurchases.filter((p: any) => p.status === 'BORRADOR');

  const allVisiblePurchasesSelected =
    purchases.length > 0 && purchases.every((p: any) => selectedPurchaseIds.includes(p.id));
  const someVisiblePurchasesSelected = purchases.some((p: any) =>
    selectedPurchaseIds.includes(p.id)
  );

  const toggleSelectAllPurchases = () => {
    if (allVisiblePurchasesSelected) {
      const visibleIds = new Set(purchases.map((p: any) => p.id));
      setSelectedPurchaseIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const visibleIds = purchases.map((p: any) => p.id);
      setSelectedPurchaseIds((prev) =>
        Array.from(new Set([...prev, ...visibleIds]))
      );
    }
  };

  const toggleSelectPurchase = (id: number) => {
    setSelectedPurchaseIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBatchPrintPurchaseOrders = async () => {
    if (selectedPurchases.length === 0) {
      toast.error('No hay órdenes de compra seleccionadas');
      return;
    }
    await printSequentialPurchaseOrders(selectedPurchases);
  };

  const handleBatchPrintPaymentReceipts = async () => {
    if (paidSelectedPurchases.length === 0) {
      toast.error('Ninguna de las órdenes seleccionadas está pagada');
      return;
    }
    await printSequentialPurchasePaymentReceipts(paidSelectedPurchases);
  };

  const handleBatchConfirmPurchases = async () => {
    if (draftSelectedPurchases.length === 0) {
      toast.error('Ninguna de las órdenes seleccionadas está en estado Borrador');
      return;
    }
    const toastId = toast.loading(`Confirmando ${draftSelectedPurchases.length} órdenes...`);
    let successCount = 0;
    let failCount = 0;
    for (const purchase of draftSelectedPurchases) {
      try {
        await purchasesService.confirmPurchase(purchase.id);
        successCount++;
      } catch (err) {
        failCount++;
      }
    }
    toast.dismiss(toastId);
    if (successCount > 0) {
      toast.success(`${successCount} ${successCount === 1 ? 'orden confirmada' : 'órdenes confirmadas'} con éxito`);
      fetchPurchases();
      setSelectedPurchaseIds([]);
    }
    if (failCount > 0) {
      toast.error(`${failCount} ${failCount === 1 ? 'orden falló' : 'órdenes fallaron'} al confirmarse`);
    }
  };

  const [searchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || 'all';
  const supplierFilter = searchParams.get('supplier') || 'all';
  const dateFilter = searchParams.get('date') || '';

  const purchasesFilters: FilterConfig[] = useMemo(() => [
    { id: 'supplier', label: 'Proveedor', type: 'category', options: suppliers.map(s => ({ label: s.name, value: s.id.toString() })) },
    { id: 'status', label: 'Estado', type: 'category', options: [
      { label: 'Borrador', value: 'BORRADOR' },
      { label: 'Confirmada', value: 'CONFIRMADA' },
      { label: 'Recibida', value: 'RECIBIDA' },
      { label: 'Cancelada', value: 'CANCELADA' }
    ]},
    { id: 'date', label: 'Fecha Específica', type: 'date_range' }
  ], [suppliers]);

  // Modales
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseResponse | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<'items' | 'receipts' | 'audit'>('items');

  // Nueva / Editar Compra
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<PurchaseResponse | null>(null);
  const [changeReason, setChangeReason] = useState("");
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [newPurchase, setNewPurchase] = useState<Partial<CreatePurchaseDto>>({ items: [] });
  const [productSearch, setProductSearch] = useState("");
  const [productResults, setProductResults] = useState<any[]>([]);
  const [savingPurchase, setSavingPurchase] = useState(false);
  const [newProductModalOpen, setNewProductModalOpen] = useState(false);

  // Recepción de Mercadería
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [receiveForm, setReceiveForm] = useState({ documentType: 'FACTURA' as any, documentNumber: '', notes: '' });
  const [receiving, setReceiving] = useState(false);
  const [receivedItems, setReceivedItems] = useState<Array<{ productId: number; productName: string; quantity: number; received: number; expirationDate: string; lotCode: string }>>([]);
  
  const [unlinkedPayments, setUnlinkedPayments] = useState<UnlinkedPayment[]>([]);
  const [loadingUnlinkedPayments, setLoadingUnlinkedPayments] = useState(false);
  const [selectedLinkedPaymentId, setSelectedLinkedPaymentId] = useState<string>('');

  // Factura del proveedor (foto o PDF) adjunta a la recepción
  const [receiveInvoiceFile, setReceiveInvoiceFile] = useState<File | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<{ url: string; subtitle: string } | null>(null);
  const [attachingReceiptId, setAttachingReceiptId] = useState<number | null>(null);

  const validateInvoiceFile = (file: File | undefined | null) => {
    if (!file) return null;
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) {
      toast.error('La factura debe ser una imagen (JPG, PNG, WEBP) o un PDF');
      return null;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('La factura no puede pesar más de 10 MB');
      return null;
    }
    return file;
  };

  /** Adjunta (o reemplaza) la factura de una recepción ya registrada, desde el detalle de la compra */
  const handleAttachInvoiceToReceipt = async (receiptId: number, file: File | undefined) => {
    const valid = validateInvoiceFile(file);
    if (!valid || !selectedPurchase) return;
    setAttachingReceiptId(receiptId);
    try {
      const { url } = await uploadsService.uploadSupplierInvoice(valid);
      await purchasesService.attachReceiptInvoice(selectedPurchase.id, receiptId, { invoiceUrl: url });
      setSelectedPurchase(await purchasesService.getPurchaseDetail(selectedPurchase.id));
      toast.success('Factura adjuntada a la recepción');
    } catch (e: any) {
      toast.error(e.message || 'Error al adjuntar la factura');
    } finally {
      setAttachingReceiptId(null);
    }
  };

  const isDirty =
    (createModalOpen && ((newPurchase.items?.length ?? 0) > 0 || !!newPurchase.supplierId)) ||
    (receiveModalOpen && (
      !!receiveForm.documentNumber?.trim() ||
      !!receiveForm.notes?.trim() ||
      !!receiveInvoiceFile ||
      receivedItems.some((i) => !!i.expirationDate || !!i.lotCode || i.received !== i.quantity)
    ));
  const { confirmExit, isOpen: exitDialogOpen, handleConfirm: confirmDiscard, handleCancel: cancelDiscard } = useUnsavedChangesGuard(isDirty);

  useEffect(() => {
    if (activeTab === 'compras') {
      fetchSuppliers();
    }
  }, [activeTab]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPurchases();
    }, 300);
    return () => clearTimeout(timer);
  }, [pagination.page, statusFilter, supplierFilter, dateFilter]);

  useEffect(() => {
    if (productSearch.length > 2) {
      const delay = setTimeout(async () => {
        try {
          const res = await searchProducts(productSearch, 1, 10);
          setProductResults(res?.data || []);
        } catch (e) {
          console.error(e);
        }
      }, 500);
      return () => clearTimeout(delay);
    } else {
      setProductResults([]);
    }
  }, [productSearch]);

  const fetchSuppliers = async () => {
    try {
      const res: any = await getSuppliers('', 'true');
      setSuppliers(res.data || res);
    } catch (e) {
      toast.error('Error al cargar proveedores');
    }
  };

  const fetchPurchases = async () => {
    setLoading(true);
    try {
      const filters: any = { page: pagination.page, limit: pagination.limit };
      if (statusFilter !== 'all') filters.status = statusFilter;
      if (supplierFilter !== 'all') filters.supplierId = Number(supplierFilter);
      if (dateFilter) filters.startDate = dateFilter;

      const res: any = await purchasesService.getPurchases(filters);
      const items = Array.isArray(res) ? res : res.data || [];
      setPurchases(items);
      setPagination({
        page: res.page || 1,
        limit: res.limit || 20,
        total: res.total || items.length,
        totalPages: res.totalPages || 1
      });
    } catch (error) {
      toast.error('Error al cargar historial de compras');
    } finally {
      setLoading(false);
    }
  };



  const handleOpenDetail = async (purchase: PurchaseResponse, initialTab: 'items' | 'receipts' | 'audit' = 'items') => {
    try {
      const fullPurchase = await purchasesService.getPurchaseDetail(purchase.id);
      setSelectedPurchase(fullPurchase);
      setDetailTab(initialTab);
      setDetailModalOpen(true);
    } catch (e) {
      toast.error('Error al cargar detalles de la compra');
    }
  };

  const handleOpenEdit = async (purchase: PurchaseResponse) => {
    try {
      const full = await purchasesService.getPurchaseDetail(purchase.id);
      setEditingPurchase(full);
      setChangeReason("");

      let refDoc = full.referenceDoc || '';
      let notes = full.notes || '';
      if (!refDoc && notes.startsWith('Ref: ')) {
        const parts = notes.split(' | ');
        refDoc = parts[0].replace('Ref: ', '');
        notes = parts.slice(1).join(' | ');
      }

      setNewPurchase({
        supplierId: full.supplierId,
        referenceDoc: refDoc,
        notes: notes,
        applyrent: full.applyrent || false,
        expectedDate: full.expectedDate ? full.expectedDate.split('T')[0] : '',
        items: (full.items || []).map((i: any) => ({
          productId: i.productId,
          productName: i.product?.name || `Producto #${i.productId}`,
          quantity: Number(i.quantity),
          unitCost: Number(i.unitCost),
          unitType: i.unitType || (i.product?.unit || 'UNIDAD'),
          unitFactor: Number(i.unitFactor) || 1,
          baseUnit: i.product?.unit || 'UNIDAD',
          productUnits: (i.product as any)?.units || [],
        }))
      });
      setCreateModalOpen(true);
    } catch (e: any) {
      toast.error(e.message || 'Error al cargar los datos de la compra para edición');
    }
  };

  const handleOpenCreate = () => {
    setEditingPurchase(null);
    setChangeReason("");
    setNewPurchase({ items: [] });
    setCreateModalOpen(true);
  };

  const handleConfirmPurchase = async (id: number) => {
    try {
      await purchasesService.confirmPurchase(id);
      toast.success('Orden de compra confirmada');
      fetchPurchases();
    } catch (e: any) {
      toast.error(e.message || 'Error al confirmar la orden');
    }
  };

  const handleCancelPurchase = async (id: number) => {
    if(!confirm("¿Estás seguro de cancelar esta orden?")) return;
    try {
      await purchasesService.cancelPurchase(id);
      toast.success('Orden cancelada');
      fetchPurchases();
    } catch (e: any) {
      toast.error(e.message || 'Error al cancelar');
    }
  };

  const handleOpenReceiveModal = async (purchase: PurchaseResponse) => {
    try {
      const fullPurchase = await purchasesService.getPurchaseDetail(purchase.id);
      setSelectedPurchase(fullPurchase);
      setReceivedItems(
        fullPurchase.items.map((item: any) => ({
          productId: item.productId,
          productName: item.product?.name || 'Producto',
          quantity: item.quantity,
          received: item.quantity,
          expirationDate: '',
          lotCode: ''
        }))
      );
      setReceiveForm({ documentType: 'FACTURA', documentNumber: '', notes: '' });
      setReceiveInvoiceFile(null);
      setSelectedLinkedPaymentId('');

      setLoadingUnlinkedPayments(true);
      try {
        const payments = await purchasesService.getUnlinkedPayments();
        setUnlinkedPayments(payments);
      } catch {
        setUnlinkedPayments([]);
      } finally {
        setLoadingUnlinkedPayments(false);
      }

      setReceiveModalOpen(true);
    } catch (e) {
      toast.error('Error al obtener los detalles de la orden');
    }
  };

  const handleReceivePurchaseSubmit = async () => {
    if (!selectedPurchase) return;
    if (!receiveForm.documentNumber) {
      toast.error("El número de documento es obligatorio");
      return;
    }

    for (const item of receivedItems) {
      if (item.received < 0) {
        toast.error(`La cantidad recibida de ${item.productName} no puede ser negativa.`);
        return;
      }
      if (item.received > item.quantity) {
        toast.error(`La cantidad recibida de ${item.productName} (${item.received}) no puede exceder la cantidad ordenada (${item.quantity}).`);
        return;
      }
    }

    setReceiving(true);
    try {
      // Primero se sube la factura; si falla, no se registra la recepción a medias
      const invoiceUrl = receiveInvoiceFile
        ? (await uploadsService.uploadSupplierInvoice(receiveInvoiceFile)).url
        : undefined;

      const payload = {
        notes: receiveForm.notes || `Doc: ${receiveForm.documentType} ${receiveForm.documentNumber}`,
        invoiceNumber: `${receiveForm.documentType} ${receiveForm.documentNumber}`.trim(),
        ...(invoiceUrl ? { invoiceUrl } : {}),
        items: receivedItems.map((item) => ({
          productId: item.productId,
          received: Number(item.received),
          ...(item.expirationDate ? { expirationDate: item.expirationDate } : {}),
          ...(item.lotCode ? { lotCode: item.lotCode } : {}),
        })),
        ...(selectedLinkedPaymentId ? { linkedCashEntryId: Number(selectedLinkedPaymentId) } : {}),
      };

      await purchasesService.receivePurchase(selectedPurchase.id, payload as any);
      toast.success('Mercadería recibida e inventario actualizado');
      setReceiveModalOpen(false);
      fetchPurchases();
    } catch (e: any) {
      toast.error(e.message || 'Error al recibir mercadería');
    } finally {
      setReceiving(false);
    }
  };

  const handleSavePurchase = async (confirmImmediately = false) => {
    if (!newPurchase.supplierId) {
      toast.error("Seleccione un proveedor");
      return;
    }
    if (!newPurchase.items || newPurchase.items.length === 0) {
      toast.error("Agregue al menos un producto");
      return;
    }

    const isConfirmed = editingPurchase?.status === 'CONFIRMADA';
    if (isConfirmed && (!changeReason || changeReason.trim().length < 4)) {
      toast.error("Debe ingresar el motivo de la corrección de la compra confirmada (mínimo 4 caracteres)");
      return;
    }

    setSavingPurchase(true);
    try {
      const payload: any = {
        supplierId: newPurchase.supplierId,
        referenceDoc: newPurchase.referenceDoc?.trim() || undefined,
        notes: newPurchase.notes?.trim() || undefined,
        applyrent: newPurchase.applyrent,
        expectedDate: newPurchase.expectedDate || undefined,
        items: newPurchase.items.map(i => ({
          productId: Number(i.productId),
          quantity: Number(i.quantity) || 1,
          unitCost: Number(i.unitCost) || 0,
          unitType: i.unitType,
          unitFactor: i.unitFactor ? Number(i.unitFactor) : 1,
        }))
      };

      if (editingPurchase) {
        if (isConfirmed) {
          payload.changeReason = changeReason.trim();
        }
        const updated = await purchasesService.updatePurchase(editingPurchase.id, payload);
        if (confirmImmediately && updated.status === 'BORRADOR') {
          await purchasesService.confirmPurchase(updated.id);
          toast.success(`Compra OC-${updated.id.toString().padStart(6, '0')} actualizada y confirmada`);
        } else {
          toast.success(
            isConfirmed
              ? `Compra confirmada OC-${updated.id.toString().padStart(6, '0')} corregida con éxito. Auditoría registrada.`
              : `Borrador OC-${updated.id.toString().padStart(6, '0')} actualizado`
          );
        }
      } else {
        const created = await purchasesService.createPurchase(payload);
        if (confirmImmediately) {
          await purchasesService.confirmPurchase(created.id);
          toast.success(`Compra OC-${created.id.toString().padStart(6, '0')} creada y confirmada`);
        } else {
          toast.success('Orden de compra creada como borrador');
        }
      }

      setCreateModalOpen(false);
      setEditingPurchase(null);
      setChangeReason("");
      setNewPurchase({ items: [] });
      fetchPurchases();

      if (selectedPurchase && editingPurchase && selectedPurchase.id === editingPurchase.id) {
        setSelectedPurchase(await purchasesService.getPurchaseDetail(editingPurchase.id));
      }
    } catch (e: any) {
      toast.error(e.message || 'Error al guardar la orden de compra');
    } finally {
      setSavingPurchase(false);
    }
  };

  const addProductToNewPurchase = async (product: any) => {
    const fallbackCost = Number(product.costPrice ?? 0);
    let alreadyExists = false;

    setNewPurchase(prev => {
      const items = prev.items || [];
      const existing = items.find(i => i.productId === product.id);
      if (existing) {
        alreadyExists = true;
        toast.info("El producto ya está en la lista");
        return prev;
      }
      return {
        ...prev,
        items: [...items, {
          productId: product.id,
          productName: product.name,
          quantity: 1,
          unitCost: fallbackCost,
          lastRealCost: fallbackCost > 0 ? fallbackCost : null,
          lastCostSource: fallbackCost > 0 ? 'COSTO_PRODUCTO' : 'SIN_HISTORIAL',
          lastCostDate: null,
          lastCostSupplier: null,
          unitType: product.unit,
          unitFactor: 1,
          baseUnit: product.unit,
          productUnits: product.units || []
        }]
      };
    });
    setProductSearch("");
    setProductResults([]);

    if (alreadyExists) return;

    // Consultar último costo real de compra (#27) para precargarlo como referencia editable
    try {
      const info = await purchasesService.getLastProductCost(
        product.id,
        newPurchase.supplierId ? Number(newPurchase.supplierId) : undefined,
      );
      if (info && info.lastCost !== null && info.lastCost !== undefined) {
        setNewPurchase(prev => ({
          ...prev,
          items: (prev.items || []).map((it: any) => {
            if (it.productId !== product.id) return it;
            const factor = Number(it.unitFactor || 1);
            const suggested = Number((Number(info.lastCost) * factor).toFixed(4));
            return {
              ...it,
              unitCost: suggested,
              lastRealCost: Number(info.lastCost),
              lastCostSource: info.source,
              lastCostDate: info.lastPurchaseDate,
              lastCostSupplier: info.supplierName,
            };
          }),
        }));
      }
    } catch {
      // Mantiene el costo de catálogo como respaldo
    }
  };

  const getStatusBadge = (status: string) => {
    switch(status) {
      case 'BORRADOR': return <Badge variant="secondary">Borrador</Badge>;
      case 'CONFIRMADA': return <Badge variant="warning" className="bg-blue-500/10 text-blue-600">Confirmada</Badge>;
      case 'RECIBIDA': return <Badge variant="success">Recibida</Badge>;
      case 'RECIBIDA_TOTAL': return <Badge variant="success">Recibida Total</Badge>;
      case 'RECIBIDA_PARCIAL': return <Badge variant="warning">Recibida Parcial</Badge>;
      case 'CANCELADA': return <Badge variant="destructive">Cancelada</Badge>;
      default: return <Badge variant="outline">{status.replace('_', ' ')}</Badge>;
    }
  };

  const printPurchaseOrder = async (purchaseItem: PurchaseResponse) => {
    try {
      const fullPurchase = await purchasesService.getPurchaseDetail(purchaseItem.id);
      
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentWindow?.document;
      if (!iframeDoc) {
        toast.error('Error al iniciar la impresión');
        document.body.removeChild(iframe);
        return;
      }

      const formatDate = (dateString?: Date | string) => {
        if (!dateString) return '';
        return new Date(dateString).toLocaleDateString('es-SV', {
          year: 'numeric', month: 'long', day: 'numeric'
        });
      };
      
      const formatMoney = (amount?: string | number) => {
        if (amount === undefined || amount === null) return '$0.00';
        return new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD' }).format(Number(amount));
      };

      const logoUrl = '/icon.png';
      
      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Orden de Abastecimiento OC-${fullPurchase.id}</title>
          <style>
            :root {
              --primary: #111827;
              --secondary: #6b7280;
              --accent: #d97706; /* Amber 600 */
              --border: #e5e7eb;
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
            h1, h2, h3, p { margin: 0; }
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
              <img src="${logoUrl}" class="header-logo" alt="Logo" onerror="this.style.display='none'" />
              <div class="logo-text">
                <h2>Agroferr D'Campo</h2>
                <p>Orden de Abastecimiento</p>
              </div>
            </div>
            <div class="header-title">
              <h1 style="color: var(--accent); font-size: 24px; font-weight: 900; text-transform: uppercase;">Orden de Compra</h1>
              <p style="font-size: 14px; font-weight: 700; color: var(--secondary); margin-top: 4px;">OC-${fullPurchase.id.toString().padStart(6, '0')}</p>
            </div>
          </div>

          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">Proveedor</span>
              <span class="info-value" style="font-size: 18px;">${fullPurchase.supplier?.name}</span>
            </div>
            <div class="info-item">
              <span class="info-label">Fecha de Emisión</span>
              <span class="info-value">${formatDate(fullPurchase.createdAt)}</span>
            </div>
            <div class="info-item">
              <span class="info-label">Estado</span>
              <span class="info-value">${fullPurchase.status}</span>
            </div>
            <div class="info-item">
              <span class="info-label">Notas</span>
              <span class="info-value" style="font-weight: normal; font-size: 12px;">${fullPurchase.notes || 'N/A'}</span>
            </div>
          </div>

          <h2 style="font-size: 16px; font-weight: 700; margin-bottom: 16px; text-transform: uppercase;">Detalle de Productos</h2>
          <table>
            <thead>
              <tr>
                <th style="width: 60px;">Cód.</th>
                <th>Descripción del Producto</th>
                <th class="center" style="width: 80px;">Cant.</th>
                <th class="right" style="width: 100px;">Costo U.</th>
                <th class="right" style="width: 100px;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${(fullPurchase.items || []).map((item: any) => `
                <tr>
                  <td style="font-size: 12px; color: var(--secondary);">${item.product?.id || '-'}</td>
                  <td style="font-weight: 700;">${item.product?.name || 'Producto Desconocido'}</td>
                  <td class="center" style="font-weight: 900; font-size: 16px;">${item.quantity}</td>
                  <td class="right">${formatMoney(item.unitCost)}</td>
                  <td class="right" style="font-weight: 700;">${formatMoney(item.totalCost)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          
          <div class="clearfix">
            <div class="totals-box">
              <div class="totals-row grand-total">
                <span>TOTAL:</span>
                <span>${formatMoney(fullPurchase.totalAmount)}</span>
              </div>
            </div>
          </div>
          
          <script>
            window.onload = () => {
              setTimeout(() => {
                window.print();
              }, 300);
            };
          </script>
        </body>
        </html>
      `;
      iframeDoc.open();
      iframeDoc.write(html);
      iframeDoc.close();

      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 60000);
    } catch (error: any) {
      toast.error('Error al generar la impresión');
    }
  };

  const printPaymentReceipt = async (purchaseItem: PurchaseResponse) => {
    try {
      const fullPurchase = await purchasesService.getPurchaseDetail(purchaseItem.id);
      
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentWindow?.document;
      if (!iframeDoc) {
        toast.error('Error al iniciar la impresión');
        document.body.removeChild(iframe);
        return;
      }

      const formatDate = (dateString?: Date | string) => {
        if (!dateString) return '';
        return new Date(dateString).toLocaleDateString('es-SV', {
          year: 'numeric', month: 'long', day: 'numeric'
        });
      };
      
      const formatMoney = (amount?: string | number) => {
        if (amount === undefined || amount === null) return '$0.00';
        return new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD' }).format(Number(amount));
      };

      const logoUrl = '/icon.png';
      
      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Recibo de Pago Proveedor - OC-${fullPurchase.id}</title>
          <style>
            :root {
              --primary: #111827;
              --secondary: #6b7280;
              --accent: #059669; /* Emerald 600 */
              --border: #e5e7eb;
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
            h1, h2, h3, p { margin: 0; }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 3px solid var(--accent);
              padding-bottom: 16px;
              margin-bottom: 30px;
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
            .receipt-amount {
              text-align: center;
              padding: 30px;
              background: #ecfdf5;
              border: 2px dashed #34d399;
              border-radius: 16px;
              margin-bottom: 40px;
            }
            .receipt-amount p {
              font-size: 14px;
              color: #065f46;
              font-weight: 700;
              text-transform: uppercase;
              margin-bottom: 8px;
            }
            .receipt-amount h2 {
              font-size: 48px;
              font-weight: 900;
              color: #047857;
            }
            .info-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 20px;
              margin-bottom: 60px;
            }
            .info-item { display: flex; flex-direction: column; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; }
            .info-label { font-size: 12px; font-weight: 700; color: var(--secondary); text-transform: uppercase; }
            .info-value { font-size: 16px; font-weight: 700; color: var(--primary); }
            
            .signatures {
              display: flex;
              justify-content: space-around;
              margin-top: 100px;
            }
            .signature-line {
              width: 250px;
              border-top: 2px solid var(--primary);
              text-align: center;
              padding-top: 8px;
              font-weight: 700;
              font-size: 14px;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="logo-container">
              <img src="${logoUrl}" class="header-logo" alt="Logo" onerror="this.style.display='none'" />
              <div class="logo-text">
                <h2>Agroferr D'Campo</h2>
                <p>Comprobante de Pago a Proveedor</p>
              </div>
            </div>
            <div class="header-title">
              <h1 style="color: var(--accent); font-size: 24px; font-weight: 900; text-transform: uppercase;">Recibo de Pago</h1>
              <p style="font-size: 14px; font-weight: 700; color: var(--secondary); margin-top: 4px;">Generado el ${new Date().toLocaleDateString('es-SV')}</p>
            </div>
          </div>

          <div class="receipt-amount">
            <p>Monto Pagado</p>
            <h2>${formatMoney(fullPurchase.totalAmount)}</h2>
          </div>

          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">Proveedor</span>
              <span class="info-value">${fullPurchase.supplier?.name}</span>
            </div>
            <div class="info-item">
              <span class="info-label">Fecha de Orden</span>
              <span class="info-value">${formatDate(fullPurchase.createdAt)}</span>
            </div>
            <div class="info-item">
              <span class="info-label">Orden Relacionada</span>
              <span class="info-value">OC-${fullPurchase.id.toString().padStart(6, '0')}</span>
            </div>
            <div class="info-item">
              <span class="info-label">Documento Referencia</span>
              <span class="info-value">${fullPurchase.referenceDoc || 'N/A'}</span>
            </div>
          </div>

          <div class="signatures">
            <div class="signature-line">Entregado por<br><span style="font-weight:400; font-size:12px; color:#666;">(Agroferr D'Campo)</span></div>
            <div class="signature-line">Recibido por<br><span style="font-weight:400; font-size:12px; color:#666;">(Nombre y Firma del Proveedor)</span></div>
          </div>
          
          <script>
            window.onload = () => {
              setTimeout(() => {
                window.print();
              }, 300);
            };
          </script>
        </body>
        </html>
      `;
      iframeDoc.open();
      iframeDoc.write(html);
      iframeDoc.close();

      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 60000);
    } catch (error: any) {
      toast.error('Error al generar la impresión');
    }
  };

  return (
    <div className="flex flex-col gap-6 min-h-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[var(--text-main)]">Compras y Abastecimiento</h1>
          <p className="text-[var(--text-sec)]">Gestiona las órdenes de compra y el directorio de proveedores.</p>
        </div>
        <div className="flex p-1 bg-[var(--bg)] rounded-lg border border-[var(--border)]">
          <button 
            className={`px-4 py-2 rounded-md font-bold text-sm transition-all ${activeTab === 'compras' ? 'bg-[var(--card)] shadow-sm text-[var(--primary)]' : 'text-[var(--text-sec)] hover:text-[var(--text-main)]'}`}
            onClick={() => setActiveTab('compras')}
          >
            Órdenes de Compra
          </button>
          <button 
            className={`px-4 py-2 rounded-md font-bold text-sm transition-all ${activeTab === 'proveedores' ? 'bg-[var(--card)] shadow-sm text-[var(--primary)]' : 'text-[var(--text-sec)] hover:text-[var(--text-main)]'}`}
            onClick={() => setActiveTab('proveedores')}
          >
            Proveedores
          </button>
          <button 
            className={`px-4 py-2 rounded-md font-bold text-sm transition-all ${activeTab === 'pagar' ? 'bg-[var(--card)] shadow-sm text-[var(--primary)]' : 'text-[var(--text-sec)] hover:text-[var(--text-main)]'}`}
            onClick={() => setActiveTab('pagar')}
          >
            Cuentas por Pagar
          </button>
        </div>
      </div>

      {activeTab === 'proveedores' && (
        <SupplierManager />
      )}
      
      {activeTab === 'pagar' && (
        <Payables />
      )}

      {activeTab === 'compras' && (
        <>
          <div className="flex justify-end">
            <Button onClick={handleOpenCreate} className="font-bold gap-2" variant="premium">
              <Plus size={18} /> Nueva Orden
            </Button>
          </div>

          <div className="bg-[var(--card)] p-4 rounded-xl border border-[var(--border)] shadow-sm">
            <SmartFilter config={purchasesFilters} />
          </div>

      <div className="rounded-xl border overflow-hidden shadow-sm bg-[var(--card)] border-[var(--border)] flex-1 flex flex-col min-h-0">
        <div className="overflow-x-auto flex-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 text-center">
                  <Checkbox
                    checked={
                      allVisiblePurchasesSelected
                        ? true
                        : someVisiblePurchasesSelected
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={toggleSelectAllPurchases}
                    aria-label="Seleccionar todas las órdenes"
                  />
                </TableHead>
                <TableHead>N° Orden</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                <TableHead className="text-center">Pago</TableHead>
                <TableHead className="text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-[var(--text-sec)] animate-pulse">
                    Cargando compras...
                  </TableCell>
                </TableRow>
              ) : purchases.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-[var(--text-sec)] font-medium">
                    No se encontraron órdenes con estos filtros
                  </TableCell>
                </TableRow>
              ) : (
                purchases.map(purchase => {
                  const isSelected = selectedPurchaseIds.includes(purchase.id);
                  return (
                    <TableRow 
                      key={purchase.id} 
                      onClick={() => setOpenMenuPurchaseId(prev => (prev === purchase.id ? null : purchase.id))}
                      className={cn(
                        "group hover:bg-[var(--bg)]/30 transition-colors cursor-pointer",
                        isSelected && "bg-[var(--primary)]/5"
                      )}
                    >
                      <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectPurchase(purchase.id)}
                          aria-label={`Seleccionar orden ${purchase.id}`}
                        />
                      </TableCell>
                      <TableCell className="font-bold text-[var(--primary)]">
                        OC-{purchase.id.toString().padStart(6, '0')}
                      </TableCell>
                      <TableCell className="text-[var(--text-main)] text-sm">
                        {new Date(purchase.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <span className="font-bold text-[var(--text-main)] block">
                          {purchase.supplier?.name}
                        </span>
                        {purchase.referenceDoc && <span className="text-[10px] text-muted-foreground">Ref: {purchase.referenceDoc}</span>}
                      </TableCell>
                      <TableCell className="text-right font-black text-[var(--text-main)]">
                        ${Number(purchase.totalAmount).toFixed(4)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex flex-col items-center gap-1">
                          {getStatusBadge(purchase.status)}
                          {((purchase as any)._count?.auditLogs > 0 || (purchase.auditLogs?.length ?? 0) > 0) && (
                            <Badge 
                              variant="outline" 
                              className="text-[10px] font-bold text-amber-600 border-amber-300 bg-amber-500/10 cursor-pointer hover:bg-amber-500/20"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenDetail(purchase, 'audit');
                              }}
                            >
                              Modificada ({(purchase as any)._count?.auditLogs || purchase.auditLogs?.length})
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={purchase.isPaid ? 'success' : 'warning'}>
                          {purchase.isPaid ? 'PAGADO' : 'PENDIENTE'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu
                          open={openMenuPurchaseId === purchase.id}
                          onOpenChange={(isOpen) => setOpenMenuPurchaseId(isOpen ? purchase.id : null)}
                        >
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm">Opciones</Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleOpenDetail(purchase)} className="font-bold cursor-pointer">
                              <Eye size={14} className="mr-2 text-[var(--primary)]" /> Ver Detalle
                            </DropdownMenuItem>

                            {((purchase as any)._count?.auditLogs > 0 || (purchase.auditLogs?.length ?? 0) > 0) && (
                              <DropdownMenuItem 
                                onClick={() => handleOpenDetail(purchase, 'audit')} 
                                className="font-bold cursor-pointer text-amber-600"
                              >
                                <History size={14} className="mr-2" /> Historial de Cambios ({(purchase as any)._count?.auditLogs || purchase.auditLogs?.length})
                              </DropdownMenuItem>
                            )}

                            {purchase.status === 'BORRADOR' && (
                              <DropdownMenuItem 
                                onClick={() => handleOpenEdit(purchase)}
                                className="font-bold cursor-pointer text-amber-600"
                              >
                                <Pencil size={14} className="mr-2" /> Editar Borrador
                              </DropdownMenuItem>
                            )}

                            {purchase.status === 'CONFIRMADA' && (!purchase.receipts || purchase.receipts.length === 0) && (
                              <DropdownMenuItem 
                                onClick={() => handleOpenEdit(purchase)}
                                className="font-bold cursor-pointer text-amber-600"
                              >
                                <Pencil size={14} className="mr-2" /> Corregir Compra
                              </DropdownMenuItem>
                            )}

                            <DropdownMenuItem onClick={() => printPurchaseOrder(purchase)} className="font-bold cursor-pointer text-[var(--primary)]">
                              <Printer size={14} className="mr-2" /> Imprimir Orden
                            </DropdownMenuItem>
                            
                            {purchase.isPaid && (
                              <DropdownMenuItem onClick={() => printPaymentReceipt(purchase)} className="font-bold cursor-pointer text-emerald-600">
                                <DollarSign size={14} className="mr-2" /> Imprimir Recibo Pago
                              </DropdownMenuItem>
                            )}
                            
                            {purchase.status === 'BORRADOR' && (
                              <>
                                <DropdownMenuItem 
                                  onClick={() => handleConfirmPurchase(purchase.id)}
                                  className="font-bold cursor-pointer text-blue-600"
                                >
                                  <CheckCircle2 size={14} className="mr-2" /> Confirmar Orden
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                  onClick={() => handleCancelPurchase(purchase.id)}
                                  className="font-bold cursor-pointer text-destructive"
                                >
                                  <Trash2 size={14} className="mr-2" /> Cancelar
                                </DropdownMenuItem>
                              </>
                            )}

                            {purchase.status === 'CONFIRMADA' && (
                              <DropdownMenuItem 
                                onClick={() => handleOpenReceiveModal(purchase)}
                                className="font-bold cursor-pointer text-emerald-600"
                              >
                                <ArrowDownToLine size={14} className="mr-2" /> Recibir Mercadería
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
          itemName="órdenes"
          onPageChange={(newPage) =>
            setPagination((p) => ({ ...p, page: newPage }))
          }
        />
      </div>

      {/* BARRA FLOTANTE DE ACCIONES MASIVAS */}
      {selectedPurchaseIds.length >= 2 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-5 duration-200">
          <div className="bg-[var(--card)] border border-[var(--border)] shadow-2xl rounded-2xl p-4 flex items-center gap-4 text-sm font-medium">
            <div className="flex items-center gap-2 pr-4 border-r border-[var(--border)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--primary)] text-white text-xs font-bold">
                {selectedPurchaseIds.length}
              </span>
              <span className="text-[var(--text-main)] font-semibold">
                órdenes seleccionadas
              </span>
              <span className="text-xs text-[var(--text-sec)]">
                (Total: ${selectedPurchases.reduce((acc, p) => acc + Number(p.totalAmount || 0), 0).toFixed(2)})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleBatchPrintPurchaseOrders}
                className="font-bold gap-2 text-[var(--primary)] border-[var(--primary)]/30 hover:bg-[var(--primary)]/10"
              >
                <Printer size={16} /> Imprimir Órdenes ({selectedPurchaseIds.length})
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleBatchPrintPaymentReceipts}
                disabled={paidSelectedPurchases.length === 0}
                className={cn(
                  "font-bold gap-2 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10",
                  paidSelectedPurchases.length === 0 && "opacity-50 cursor-not-allowed text-[var(--text-sec)] border-[var(--border)]"
                )}
                title={paidSelectedPurchases.length === 0 ? "Ninguna orden seleccionada está pagada" : "Imprimir recibos de pago en lote"}
              >
                <DollarSign size={16} /> Imprimir Recibos Pago ({paidSelectedPurchases.length})
              </Button>

              {draftSelectedPurchases.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBatchConfirmPurchases}
                  className="font-bold gap-2 text-blue-600 border-blue-500/30 hover:bg-blue-500/10"
                >
                  <CheckCircle2 size={16} /> Confirmar Órdenes ({draftSelectedPurchases.length})
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedPurchaseIds([])}
                className="text-[var(--text-sec)] hover:text-[var(--text-main)]"
              >
                <X size={16} className="mr-1" /> Cancelar
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog open={createModalOpen} onOpenChange={(o) => o ? setCreateModalOpen(true) : confirmExit(() => { setCreateModalOpen(false); setEditingPurchase(null); setChangeReason(""); })}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col p-0">
          <DialogHeader className="p-6 border-b">
            <DialogTitle className="flex items-center gap-2 text-2xl">
              <Package className="text-[var(--primary)]" />
              {editingPurchase
                ? (editingPurchase.status === 'CONFIRMADA'
                    ? `Corregir Compra Confirmada OC-${editingPurchase.id.toString().padStart(6, '0')}`
                    : `Editar Borrador OC-${editingPurchase.id.toString().padStart(6, '0')}`)
                : 'Nueva Orden de Compra'}
            </DialogTitle>
            <DialogDescription>
              {editingPurchase
                ? (editingPurchase.status === 'CONFIRMADA'
                    ? 'Modifica los productos, cantidades, costos o proveedor. Al ser una compra confirmada, es obligatorio detallar el motivo del cambio para el registro de auditoría.'
                    : 'Edita los productos, cantidades, costos y datos del proveedor en este borrador.')
                : 'Crea un borrador de compra para enviarlo o confirmarlo con el proveedor.'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[var(--bg)]/50">
            {editingPurchase?.status === 'CONFIRMADA' && (
              <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 space-y-1">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <ShieldAlert size={18} className="text-amber-600" />
                  <span>Atención: Modificación sobre Compra Confirmada</span>
                </div>
                <p className="text-xs">
                  Esta orden ya fue confirmada. Toda modificación en proveedor, productos, cantidades o costos quedará registrada con tu usuario, fecha, hora, estado anterior y nuevo. Es obligatorio detallar el motivo del cambio abajo.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label>Proveedor</Label>
                <Popover open={supplierOpen} onOpenChange={setSupplierOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={supplierOpen}
                      className="w-full justify-between bg-[var(--card)] font-normal border-input hover:bg-[var(--card)] text-left px-3 h-10"
                    >
                      <span className="truncate">
                        {newPurchase.supplierId
                          ? suppliers.find((s) => s.id === newPurchase.supplierId)?.name
                          : "Seleccione proveedor..."}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-full min-w-[300px] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Buscar proveedor..." />
                      <CommandList>
                        <CommandEmpty>No se encontró el proveedor.</CommandEmpty>
                        <CommandGroup>
                          {suppliers.map((s) => (
                            <CommandItem
                              key={s.id}
                              value={s.name}
                              onSelect={() => {
                                setNewPurchase({ ...newPurchase, supplierId: s.id });
                                setSupplierOpen(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  newPurchase.supplierId === s.id ? "opacity-100" : "opacity-0"
                                )}
                              />
                              {s.name}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>Documento Referencia (Opcional)</Label>
                <Input 
                  placeholder="Ej. Proforma 123" 
                  value={newPurchase.referenceDoc || ''} 
                  onChange={e => setNewPurchase({...newPurchase, referenceDoc: e.target.value})}
                  className="bg-[var(--card)]"
                />
              </div>
              <div className="space-y-2 flex flex-col justify-center">
                <div className="flex items-center gap-3 mt-4">
                  <Switch 
                    checked={newPurchase.applyrent || false} 
                    onCheckedChange={checked => setNewPurchase({...newPurchase, applyrent: checked})}
                    id="applyrent"
                  />
                  <Label htmlFor="applyrent" className="font-bold cursor-pointer">
                    Retener 10% de Renta (Sujeto Excluido)
                  </Label>
                </div>
                <p className="text-[10px] text-[var(--text-sec)]">
                  Marque esta opción si la compra es a un Sujeto Excluido y se trata de servicios u honorarios.
                </p>
              </div>
            </div>

            <Card className="p-4 border-[var(--border)]">
              <div className="flex items-center justify-between mb-2">
                <Label className="block font-bold">Buscar y Agregar Producto</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setNewProductModalOpen(true)}
                  className="h-8 gap-1.5 text-xs font-bold border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)]/10"
                >
                  <Plus size={14} />
                  Nuevo Producto
                </Button>
              </div>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input 
                  placeholder="Buscar por nombre o código..." 
                  value={productSearch}
                  onChange={e => setProductSearch(e.target.value)}
                  className="pl-9"
                />
                {productResults && productResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-[var(--card)] border rounded-lg shadow-xl z-50 max-h-48 overflow-y-auto">
                    {productResults.map(p => (
                      <div 
                        key={p.id} 
                        className="p-3 hover:bg-muted cursor-pointer flex justify-between border-b last:border-0"
                        onClick={() => addProductToNewPurchase(p)}
                      >
                        <span className="font-bold text-sm">{p.name}</span>
                        <span className="text-sm text-muted-foreground">Stock: {p.stock}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {newPurchase.items && newPurchase.items.length > 0 && (
              <div className="rounded-xl border overflow-hidden bg-[var(--card)]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead className="w-24">Cantidad</TableHead>
                      <TableHead className="w-32 text-right">Costo Unit.</TableHead>
                      <TableHead className="w-32 text-right">Subtotal</TableHead>
                      <TableHead className="w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {newPurchase.items.map((item: any, idx) => (
                      <TableRow key={item.productId}>
                        <TableCell className="font-bold text-sm">
                          <p>{item.productName}</p>
                          {item.productUnits && item.productUnits.length > 0 ? (
                            <Select 
                              value={item.unitType} 
                              onValueChange={(val) => {
                                const selectedUnit = item.productUnits.find((u: any) => u.unit === val);
                                const factor = selectedUnit ? selectedUnit.factor : 1;
                                const newItems = [...newPurchase.items!];
                                newItems[idx].unitType = val;
                                newItems[idx].unitFactor = factor;
                                setNewPurchase({...newPurchase, items: newItems});
                              }}
                            >
                              <SelectTrigger className="h-6 w-fit text-[10px] p-1 mt-1 bg-[var(--bg)] border-[var(--border)]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={item.baseUnit}>{item.baseUnit}</SelectItem>
                                {item.productUnits.map((u: any) => (
                                  <SelectItem key={u.id} value={u.unit}>{u.unit}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant="secondary" className="mt-1 text-[9px] w-fit font-black h-4 px-1 leading-none">
                              {item.unitType}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <NumberInput 
                            value={item.quantity} 
                            onValueChange={(val) => {
                              const newItems = [...newPurchase.items!];
                              newItems[idx].quantity = val || 1;
                              setNewPurchase({...newPurchase, items: newItems});
                            }}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <NumberInput 
                            value={item.unitCost} 
                            step={0.01}
                            onValueChange={(val) => {
                              const newItems = [...newPurchase.items!];
                              newItems[idx].unitCost = val || 0;
                              setNewPurchase({...newPurchase, items: newItems});
                            }}
                          />
                          {item.lastRealCost !== null && item.lastRealCost !== undefined && (
                            <p
                              className="text-[10px] text-[var(--text-sec)] mt-1 leading-tight"
                              title={
                                item.lastCostDate
                                  ? `Última compra: ${new Date(item.lastCostDate).toLocaleDateString('es-SV')}${item.lastCostSupplier ? ` (${item.lastCostSupplier})` : ''}`
                                  : 'Costo base de referencia'
                              }
                            >
                              Últ. costo real:{' '}
                              <strong className="text-emerald-600 dark:text-emerald-400">
                                ${(Number(item.lastRealCost) * Number(item.unitFactor || 1)).toFixed(4)}
                              </strong>
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-black text-[var(--primary)]">
                          ${(Number(item.quantity) * Number(item.unitCost)).toFixed(4)}
                        </TableCell>
                        <TableCell>
                          <Button 
                            variant="ghost" size="icon" 
                            className="text-destructive"
                            onClick={() => {
                              const newItems = newPurchase.items!.filter((_, i) => i !== idx);
                              setNewPurchase({...newPurchase, items: newItems});
                            }}
                          >
                            <Trash2 size={16} />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="p-4 bg-muted/30 border-t flex justify-end">
                  <p className="text-xl font-black">
                    Total: <span className="text-[var(--primary)]">
                      ${newPurchase.items.reduce((sum: number, i: any) => sum + (Number(i.quantity) * Number(i.unitCost)), 0).toFixed(4)}
                    </span>
                  </p>
                </div>
              </div>
            )}

            {editingPurchase?.status === 'CONFIRMADA' && (
              <div className="space-y-2 bg-[var(--card)] p-4 rounded-xl border border-amber-500/30 shadow-sm">
                <Label className="flex items-center gap-1.5 font-bold text-sm text-[var(--text-main)]">
                  <FileText size={15} className="text-amber-600" />
                  Motivo de la corrección / cambio <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  placeholder="Ej. Corrección por ajuste de precios de proveedor en factura final, rectificación de cantidad..."
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  className="min-h-[80px] bg-[var(--bg)] border-[var(--border)] text-sm"
                />
                <p className="text-[11px] text-[var(--text-sec)]">
                  Mínimo 4 caracteres. Este motivo quedará registrado en el historial de auditoría de la compra con tu usuario, fecha y hora.
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="p-6 border-t bg-[var(--card)] flex flex-wrap gap-2 justify-between sm:justify-end">
            <Button 
              variant="outline" 
              onClick={() => confirmExit(() => {
                setCreateModalOpen(false);
                setEditingPurchase(null);
                setChangeReason("");
              })}
            >
              Cancelar
            </Button>

            {editingPurchase?.status === 'CONFIRMADA' ? (
              <Button 
                onClick={() => handleSavePurchase(false)} 
                disabled={savingPurchase || !newPurchase.items?.length || !changeReason.trim()}
              >
                <CheckCircle2 size={16} className="mr-1.5" />
                {savingPurchase ? 'Guardando Corrección...' : 'Guardar Corrección'}
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button 
                  variant="outline"
                  onClick={() => handleSavePurchase(false)} 
                  disabled={savingPurchase || !newPurchase.items?.length}
                >
                  {savingPurchase ? 'Guardando...' : (editingPurchase ? 'Actualizar Borrador' : 'Guardar Borrador')}
                </Button>
                <Button 
                  onClick={() => handleSavePurchase(true)} 
                  disabled={savingPurchase || !newPurchase.items?.length}
                >
                  <CheckCircle2 size={16} className="mr-1.5" />
                  {savingPurchase ? 'Procesando...' : (editingPurchase ? 'Guardar y Confirmar' : 'Confirmar Directamente')}
                </Button>
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- MODAL DETALLE --- */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col p-0">
          {selectedPurchase && (
            <>
              <DialogHeader className="p-6 border-b">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-8">
                  <div>
                    <DialogTitle className="flex flex-wrap items-center gap-2 text-xl">
                      <span>Orden de Compra OC-{selectedPurchase.id.toString().padStart(6, '0')}</span>
                      {getStatusBadge(selectedPurchase.status)}
                      {((selectedPurchase as any)._count?.auditLogs > 0 || (selectedPurchase.auditLogs?.length ?? 0) > 0) && (
                        <Badge variant="outline" className="text-xs font-bold text-amber-600 border-amber-300 bg-amber-500/10">
                          Modificada ({(selectedPurchase as any)._count?.auditLogs || selectedPurchase.auditLogs?.length})
                        </Badge>
                      )}
                    </DialogTitle>
                    <DialogDescription className="flex flex-col gap-1 mt-1 text-xs">
                      <span>Proveedor: <strong>{selectedPurchase.supplier?.name}</strong></span>
                      {selectedPurchase.referenceDoc && (
                        <span>Doc. Referencia: <strong>{selectedPurchase.referenceDoc}</strong></span>
                      )}
                      {selectedPurchase.dueDate && (
                        <span className="text-amber-600 font-bold">
                          Vencimiento de Pago: {new Date(selectedPurchase.dueDate).toLocaleDateString()}
                        </span>
                      )}
                    </DialogDescription>
                  </div>
                  {(selectedPurchase.status === 'BORRADOR' || (selectedPurchase.status === 'CONFIRMADA' && (!selectedPurchase.receipts || selectedPurchase.receipts.length === 0))) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setDetailModalOpen(false);
                        handleOpenEdit(selectedPurchase);
                      }}
                      className="shrink-0 gap-1.5"
                    >
                      <Pencil size={14} />
                      {selectedPurchase.status === 'BORRADOR' ? 'Editar Borrador' : 'Corregir Compra'}
                    </Button>
                  )}
                </div>
              </DialogHeader>

              {/* Subtabs de Navegación en el Detalle */}
              <div className="px-6 pt-3 border-b flex gap-6 bg-[var(--card)] shrink-0">
                <button
                  type="button"
                  onClick={() => setDetailTab('items')}
                  className={cn(
                    "pb-3 text-sm font-bold border-b-2 transition-all flex items-center gap-1.5",
                    detailTab === 'items'
                      ? "border-[var(--primary)] text-[var(--primary)]"
                      : "border-transparent text-[var(--text-sec)] hover:text-[var(--text-main)]"
                  )}
                >
                  <Package size={15} /> Productos Solicitados ({selectedPurchase.items?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('receipts')}
                  className={cn(
                    "pb-3 text-sm font-bold border-b-2 transition-all flex items-center gap-1.5",
                    detailTab === 'receipts'
                      ? "border-[var(--primary)] text-[var(--primary)]"
                      : "border-transparent text-[var(--text-sec)] hover:text-[var(--text-main)]"
                  )}
                >
                  <ArrowDownToLine size={15} /> Recepciones ({selectedPurchase.receipts?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('audit')}
                  className={cn(
                    "pb-3 text-sm font-bold border-b-2 transition-all flex items-center gap-1.5",
                    detailTab === 'audit'
                      ? "border-[var(--primary)] text-[var(--primary)]"
                      : "border-transparent text-[var(--text-sec)] hover:text-[var(--text-main)]"
                  )}
                >
                  <History size={15} /> Historial de Cambios ({selectedPurchase.auditLogs?.length || (selectedPurchase as any)._count?.auditLogs || 0})
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6 flex-1">
                {detailTab === 'items' && (
                  <div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Producto</TableHead>
                          <TableHead className="text-center">Cant. Solicitada</TableHead>
                          <TableHead className="text-center">Cant. Recibida</TableHead>
                          <TableHead className="text-right">Costo Unit.</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedPurchase.items?.map(item => (
                          <TableRow key={item.id}>
                            <TableCell className="font-bold">{item.product?.name}</TableCell>
                            <TableCell className="text-center">{item.quantity}</TableCell>
                            <TableCell className="text-center text-emerald-600 font-bold">{item.receivedQuantity}</TableCell>
                            <TableCell className="text-right">${Number(item.unitCost).toFixed(4)}</TableCell>
                            <TableCell className="text-right font-black">${Number(item.totalCost).toFixed(4)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <div className="flex justify-end p-4 border-t mt-4">
                      <p className="text-xl font-black">Total: <span className="text-[var(--primary)]">${Number(selectedPurchase.totalAmount).toFixed(4)}</span></p>
                    </div>
                  </div>
                )}

                {detailTab === 'receipts' && (
                  <div className="space-y-3">
                    {(selectedPurchase.receipts?.length ?? 0) === 0 ? (
                      <div className="text-center py-10 text-[var(--text-sec)]">
                        <ArrowDownToLine size={36} className="mx-auto mb-2 opacity-30" />
                        <p className="font-bold text-sm">No se han registrado recepciones aún.</p>
                      </div>
                    ) : (
                      selectedPurchase.receipts!.map((receipt, idx) => (
                        <div key={receipt.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)]">
                          <div className="min-w-0">
                            <p className="text-sm font-bold">
                              Recepción #{idx + 1} · {new Date(receipt.receivedAt).toLocaleString()}
                            </p>
                            <p className="text-xs text-[var(--text-sec)] truncate">
                              {receipt.invoiceNumber ? `Documento: ${receipt.invoiceNumber}` : receipt.notes || 'Sin número de documento'}
                            </p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            {receipt.invoiceUrl && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-emerald-300 text-emerald-700"
                                onClick={() => setViewingInvoice({
                                  url: receipt.invoiceUrl!,
                                  subtitle: `OC-${selectedPurchase.id.toString().padStart(6, '0')} · ${selectedPurchase.supplier?.name || ''}${receipt.invoiceNumber ? ` · ${receipt.invoiceNumber}` : ''}`,
                                })}
                              >
                                <Eye size={14} className="mr-1.5" /> Ver factura adjunta
                              </Button>
                            )}
                            <label className={cn(
                              "inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-medium cursor-pointer hover:bg-[var(--card)]",
                              attachingReceiptId === receipt.id && "pointer-events-none opacity-60",
                            )}>
                              {attachingReceiptId === receipt.id
                                ? <Loader2 size={14} className="animate-spin" />
                                : <Paperclip size={14} />}
                              {receipt.invoiceUrl ? 'Reemplazar' : 'Adjuntar factura'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                className="hidden"
                                onChange={(e) => {
                                  handleAttachInvoiceToReceipt(receipt.id, e.target.files?.[0]);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'audit' && (
                  <div className="space-y-4">
                    {(!selectedPurchase.auditLogs || selectedPurchase.auditLogs.length === 0) ? (
                      <div className="text-center py-10 text-[var(--text-sec)]">
                        <History size={36} className="mx-auto mb-2 opacity-30" />
                        <p className="font-bold text-sm">Esta compra no tiene modificaciones registradas.</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Las correcciones realizadas sobre compras confirmadas dejarán registro de usuario, fecha, hora, valores anteriores y nuevos aquí.
                        </p>
                      </div>
                    ) : (
                      selectedPurchase.auditLogs.map((log: any, idx: number) => (
                        <Card key={log.id || idx} className="p-4 border-[var(--border)] bg-[var(--card)] space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold text-xs">
                                #{selectedPurchase.auditLogs!.length - idx}
                              </div>
                              <div>
                                <p className="text-sm font-bold text-[var(--text-main)] flex items-center gap-1.5">
                                  <UserIcon size={14} className="text-[var(--primary)]" />
                                  {log.user?.fullName || 'Usuario'}
                                </p>
                                <p className="text-[11px] text-[var(--text-sec)]">
                                  {log.user?.email}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-sec)]">
                              <Clock size={13} />
                              {new Date(log.createdAt).toLocaleString()}
                            </div>
                          </div>

                          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                            <p className="text-xs font-bold text-amber-800 dark:text-amber-300 mb-1 flex items-center gap-1">
                              <FileText size={13} /> Motivo del cambio:
                            </p>
                            <p className="text-xs text-[var(--text-main)] italic">
                              "{log.reason}"
                            </p>
                          </div>

                          {log.changesSummary && Object.keys(log.changesSummary).length > 0 && (
                            <div className="space-y-2 text-xs">
                              <p className="font-bold text-[var(--text-sec)] uppercase tracking-wider text-[10px]">
                                Resumen de Modificaciones:
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {log.changesSummary.supplier && (
                                  <div className="p-2 rounded border bg-[var(--bg)]/50">
                                    <span className="font-bold block text-muted-foreground">Proveedor:</span>
                                    <span className="line-through text-destructive mr-1">{log.changesSummary.supplier.from}</span>
                                    <span className="text-emerald-600 font-bold">→ {log.changesSummary.supplier.to}</span>
                                  </div>
                                )}
                                {log.changesSummary.totalAmount && (
                                  <div className="p-2 rounded border bg-[var(--bg)]/50">
                                    <span className="font-bold block text-muted-foreground">Total de la Compra:</span>
                                    <span className="line-through text-destructive mr-1">${Number(log.changesSummary.totalAmount.from).toFixed(2)}</span>
                                    <span className="text-emerald-600 font-bold">→ ${Number(log.changesSummary.totalAmount.to).toFixed(2)}</span>
                                  </div>
                                )}
                                {log.changesSummary.referenceDoc && (
                                  <div className="p-2 rounded border bg-[var(--bg)]/50">
                                    <span className="font-bold block text-muted-foreground">Doc. Referencia:</span>
                                    <span className="line-through text-destructive mr-1">{log.changesSummary.referenceDoc.from || '(sin ref)'}</span>
                                    <span className="text-emerald-600 font-bold">→ {log.changesSummary.referenceDoc.to || '(sin ref)'}</span>
                                  </div>
                                )}
                                {log.changesSummary.notes && (
                                  <div className="p-2 rounded border bg-[var(--bg)]/50">
                                    <span className="font-bold block text-muted-foreground">Notas:</span>
                                    <span className="line-through text-destructive mr-1">{log.changesSummary.notes.from || '(vacío)'}</span>
                                    <span className="text-emerald-600 font-bold">→ {log.changesSummary.notes.to || '(vacío)'}</span>
                                  </div>
                                )}
                              </div>

                              {log.changesSummary.items && (
                                <div className="mt-2 p-2 rounded border bg-[var(--bg)]/50 space-y-1">
                                  <span className="font-bold block text-muted-foreground">Productos / Items:</span>
                                  {log.changesSummary.items.modified?.map((m: any, mIdx: number) => (
                                    <div key={mIdx} className="text-[11px] flex flex-wrap gap-2 items-center">
                                      <span className="font-bold">{m.productName || `Prod #${m.productId}`}:</span>
                                      {m.quantity && (
                                        <span>Cant: <s className="text-destructive">{m.quantity.from}</s> <strong className="text-emerald-600">→ {m.quantity.to}</strong></span>
                                      )}
                                      {m.unitCost && (
                                        <span>Costo: <s className="text-destructive">${Number(m.unitCost.from).toFixed(2)}</s> <strong className="text-emerald-600">→ ${Number(m.unitCost.to).toFixed(2)}</strong></span>
                                      )}
                                    </div>
                                  ))}
                                  {log.changesSummary.items.added?.map((a: any, aIdx: number) => (
                                    <div key={aIdx} className="text-[11px] text-emerald-600 font-medium">
                                      + Agregado: <strong>{a.productName || `Prod #${a.productId}`}</strong> ({a.quantity} unid. @ ${Number(a.unitCost).toFixed(2)})
                                    </div>
                                  ))}
                                  {log.changesSummary.items.removed?.map((r: any, rIdx: number) => (
                                    <div key={rIdx} className="text-[11px] text-destructive font-medium">
                                      - Eliminado: <strong>{r.productName || `Prod #${r.productId}`}</strong> ({r.quantity} unid. @ ${Number(r.unitCost).toFixed(2)})
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          <AuditComparison previous={log.previousValues} modified={log.modifiedValues} />
                        </Card>
                      ))
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <SupplierInvoiceViewer
        url={viewingInvoice?.url ?? null}
        title="Factura del proveedor"
        subtitle={viewingInvoice?.subtitle}
        onOpenChange={(open) => !open && setViewingInvoice(null)}
      />

      {/* --- MODAL RECIBIR MERCADERÍA --- */}
      <Dialog open={receiveModalOpen} onOpenChange={(o) => o ? setReceiveModalOpen(true) : confirmExit(() => setReceiveModalOpen(false))}>
        <DialogContent className="sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowDownToLine className="text-emerald-500" />
              Recibir Mercadería
            </DialogTitle>
            <DialogDescription>
              OC-{selectedPurchase?.id.toString().padStart(6, '0')} - Esto ingresará los productos al inventario inmediatamente.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 py-4">
            <div className="space-y-2">
              <Label>Tipo de Documento Recibido</Label>
              <Select value={receiveForm.documentType} onValueChange={(v: any) => setReceiveForm({...receiveForm, documentType: v})}>
                <SelectTrigger className="bg-[var(--card)]"><SelectValue/></SelectTrigger>
                <SelectContent>
                  <SelectItem value="FACTURA">Factura Consumidor Final</SelectItem>
                  <SelectItem value="CREDITO_FISCAL">Comprobante Crédito Fiscal</SelectItem>
                  <SelectItem value="TICKET">Ticket</SelectItem>
                  <SelectItem value="OTRO">Otro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Número de Documento</Label>
              <Input
                required
                placeholder="Ej. FAC-12345"
                value={receiveForm.documentNumber}
                onChange={e => setReceiveForm({...receiveForm, documentNumber: e.target.value})}
                className="bg-[var(--card)]"
              />
            </div>
            <div className="space-y-2">
              <Label>Notas Adicionales (Opcional)</Label>
              <Input
                placeholder="Observaciones de la entrega..."
                value={receiveForm.notes}
                onChange={e => setReceiveForm({...receiveForm, notes: e.target.value})}
                className="bg-[var(--card)]"
              />
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1">
                Vincular Pago Previo
                <span className="text-[var(--text-sec)] font-normal text-xs">(Opcional)</span>
              </Label>
              {loadingUnlinkedPayments ? (
                <p className="text-xs text-[var(--text-sec)] animate-pulse">Buscando pagos registrados...</p>
              ) : unlinkedPayments.length === 0 ? (
                <p className="text-xs text-[var(--text-sec)] italic">No hay pagos previos sin vincular</p>
              ) : (
                <Select
                  value={selectedLinkedPaymentId || 'none'}
                  onValueChange={v => setSelectedLinkedPaymentId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger className="bg-[var(--card)]">
                    <SelectValue placeholder="No vincular" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No vincular</SelectItem>
                    {unlinkedPayments.map(p => (
                      <SelectItem key={p.id} value={p.id.toString()}>
                        ${Number(p.amount).toFixed(4)} — {p.description} ({new Date(p.date).toLocaleDateString()})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <p className="text-xs text-[var(--text-sec)]">
                Si ya registraste el pago a este proveedor en caja, puedes vincularlo aquí.
              </p>
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label className="flex items-center gap-1">
                <Paperclip size={14} /> Factura del proveedor
                <span className="text-[var(--text-sec)] font-normal text-xs">(Foto o PDF · opcional)</span>
              </Label>
              {receiveInvoiceFile ? (
                <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5">
                  <span className="text-sm font-medium truncate">
                    {receiveInvoiceFile.name}{' '}
                    <span className="text-xs text-[var(--text-sec)]">({(receiveInvoiceFile.size / 1024 / 1024).toFixed(1)} MB)</span>
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setReceiveInvoiceFile(null)}>
                    <X size={14} className="mr-1" /> Quitar
                  </Button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 p-3 rounded-lg border-2 border-dashed border-[var(--border)] hover:border-emerald-500 cursor-pointer text-sm text-[var(--text-sec)] bg-[var(--card)]">
                  <Paperclip size={16} /> Adjuntar foto de la factura (se puede tomar con la cámara del celular)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      setReceiveInvoiceFile(validateInvoiceFile(e.target.files?.[0]));
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          <div className="border rounded-xl p-4 bg-[var(--bg)]/50 max-h-[320px] overflow-y-auto space-y-3">
            <Label className="font-bold text-xs uppercase text-[var(--text-sec)]">Cantidades Físicas Recibidas</Label>
            <div className="overflow-x-auto">
              <Table className="min-w-[640px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs p-2">Producto</TableHead>
                    <TableHead className="text-xs text-center p-2 w-16">Ord.</TableHead>
                    <TableHead className="text-xs text-center p-2 w-28">Recibido</TableHead>
                    <TableHead className="text-xs text-center p-2 w-44">Vence</TableHead>
                    <TableHead className="text-xs text-center p-2 w-40">Lote</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receivedItems.map((item, idx) => (
                    <TableRow key={item.productId}>
                      <TableCell className="text-xs p-2 font-medium">{item.productName}</TableCell>
                      <TableCell className="text-xs text-center p-2">{item.quantity}</TableCell>
                      <TableCell className="p-2">
                        <NumberInput
                          value={item.received}
                          min={0}
                          max={item.quantity}
                          onValueChange={(val) => {
                            const newItems = [...receivedItems];
                            newItems[idx].received = val || 0;
                            setReceivedItems(newItems);
                          }}
                          className="h-9 text-xs bg-[var(--card)] text-center"
                        />
                      </TableCell>
                      <TableCell className="p-2">
                        <Input
                          type="date"
                          value={item.expirationDate}
                          onChange={(e) => {
                            const newItems = [...receivedItems];
                            newItems[idx].expirationDate = e.target.value;
                            setReceivedItems(newItems);
                          }}
                          className="h-9 text-xs bg-[var(--card)]"
                        />
                      </TableCell>
                      <TableCell className="p-2">
                        <Input
                          type="text"
                          placeholder="Opcional"
                          value={item.lotCode}
                          onChange={(e) => {
                            const newItems = [...receivedItems];
                            newItems[idx].lotCode = e.target.value;
                            setReceivedItems(newItems);
                          }}
                          className="h-9 text-xs bg-[var(--card)]"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmExit(() => setReceiveModalOpen(false))}>Cancelar</Button>
            <Button onClick={handleReceivePurchaseSubmit} disabled={receiving || !receiveForm.documentNumber} className="bg-emerald-600 hover:bg-emerald-700">
              {receiving ? 'Procesando...' : 'Confirmar Recepción'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProductFormDialog
        open={newProductModalOpen}
        onOpenChange={setNewProductModalOpen}
        defaultSupplierId={newPurchase.supplierId ? Number(newPurchase.supplierId) : undefined}
        onProductCreated={(created) => {
          addProductToNewPurchase({
            id: created.id,
            name: created.name,
            price: created.costPrice != null ? Number(created.costPrice) : 0,
            unit: created.unit,
            units: created.units || [],
            stock: 0,
          });
          toast.success(`Producto "${created.name}" creado y agregado a la compra`);
        }}
      />

      <UnsavedChangesDialog open={exitDialogOpen} onConfirm={confirmDiscard} onCancel={cancelDiscard} />
        </>
      )}
    </div>
  );
}
