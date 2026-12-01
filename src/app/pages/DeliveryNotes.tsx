import React, { useState, useEffect, useMemo } from 'react';
import { 
  Search, Eye, Filter, Calendar as CalendarIcon, 
  TruckIcon, CheckCircle2, Trash2, X, PackageCheck, Plus, Mail, MapPin, PenTool, BarChart3, Camera, Ban, Copy, ExternalLink,
  Phone, AlertTriangle, Banknote, ShieldCheck
} from 'lucide-react';
import { addressMapLink } from '../components/transport/mapUtils';
import { toast } from 'sonner';
import { useSearchParams } from 'react-router';
import { Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ReportPaymentDialog } from '../components/delivery-notes/ReportPaymentDialog';
import { ReportedPaymentsReviewDialog } from '../components/delivery-notes/ReportedPaymentsReviewDialog';

import { deliveryNotesService, DeliveryNoteResponse, DeliverDeliveryNoteDto, CreateDeliveryNoteDto, UpdateDeliveryNoteDto } from '../services/delivery-notes.service';
import { searchProducts } from '../services/sales.service';
import { format } from 'date-fns';
import { Button } from '../components/ui/button';
import { cn } from '../components/ui/utils';
import { Input } from '../components/ui/input';
import { Card } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { StateCards } from '../components/ui/state-cards';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import { Label } from '../components/ui/label';
import { NumberInput } from '../components/ui/number-input';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Calendar } from '../components/ui/calendar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { Switch } from '../components/ui/switch';
import { Checkbox } from '../components/ui/checkbox';
import { useVehicles } from '../hooks/useVehicles';
import { apiRequest } from '../config/api';
import { SmartFilter, FilterConfig } from '../components/ui/smart-filter';
import { SignaturePad } from '../components/ui/signature/SignaturePad';
import Vehicles from './Vehicles';
import DeliveryRoutes from './DeliveryRoutes';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/ui/unsaved-changes-dialog';
import { printSequentialDeliveryNotes } from '../utils/printBatchDocuments';
import { PaginationBar } from '../components/ui/pagination';

export function DeliveryNotes() {
  const [activeTab, setActiveTab] = useState<'albaranes' | 'flota' | 'rutas'>('albaranes');

  return (
    <div className="flex flex-col gap-6 min-h-full">
      <div>
        <h1 className="text-3xl font-bold text-[var(--text-main)]">Logística y Albaranes</h1>
        <p className="text-[var(--text-sec)]">Gestiona albaranes, flota de vehículos y rutas de reparto.</p>
      </div>

      <div className="flex border-b border-[var(--border)] -mb-2">
        <button
          onClick={() => setActiveTab('albaranes')}
          className={`px-6 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer ${
            activeTab === 'albaranes' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          Albaranes
        </button>
        <button
          onClick={() => setActiveTab('flota')}
          className={`px-6 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer ${
            activeTab === 'flota' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          Flota de Vehículos
        </button>
        <button
          onClick={() => setActiveTab('rutas')}
          className={`px-6 py-3 font-bold text-sm transition-all border-b-2 -mb-[2px] cursor-pointer ${
            activeTab === 'rutas' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-sec)]'
          }`}
        >
          Rutas de Reparto
        </button>
      </div>

      {activeTab === 'albaranes' && <DeliveryNotesList />}
      {activeTab === 'flota' && <Vehicles hideTitle={true} />}
      {activeTab === 'rutas' && <DeliveryRoutes hideTitle={true} />}
    </div>
  );
}

function DeliveryNotesList() {
  const [notes, setNotes] = useState<DeliveryNoteResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  
  // Estados para Selección Múltiple y Acciones Masivas
  const [selectedNoteIds, setSelectedNoteIds] = useState<number[]>([]);
  const [openMenuNoteId, setOpenMenuNoteId] = useState<number | null>(null);

  const selectedNotes = notes.filter((n: any) => selectedNoteIds.includes(n.id));
  const allVisibleNotesSelected =
    notes.length > 0 && notes.every((n: any) => selectedNoteIds.includes(n.id));
  const someVisibleNotesSelected = notes.some((n: any) =>
    selectedNoteIds.includes(n.id)
  );

  const toggleSelectAllNotes = () => {
    if (allVisibleNotesSelected) {
      const visibleIds = new Set(notes.map((n: any) => n.id));
      setSelectedNoteIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const visibleIds = notes.map((n: any) => n.id);
      setSelectedNoteIds((prev) =>
        Array.from(new Set([...prev, ...visibleIds]))
      );
    }
  };

  const toggleSelectNote = (id: number) => {
    setSelectedNoteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBatchPrintDeliveryNotes = async () => {
    if (selectedNotes.length === 0) {
      toast.error("No hay albaranes seleccionados");
      return;
    }
    await printSequentialDeliveryNotes(selectedNotes);
  };
  
  const { user } = useAuth();
  const canReviewPayments = !!user && (
    (user.roleId !== undefined && user.roleId <= 3) ||
    ['PROPIETARIO', 'ADMINISTRADOR', 'SUPERVISOR'].includes(user.role?.toUpperCase() || '')
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || 'all';
  const typeFilter = searchParams.get('type') || 'all';
  const dateFilter = searchParams.get('date') || '';
  const vehicleFilter = searchParams.get('vehicle') || 'all';
  const routeFilter = searchParams.get('route') || 'all';
  const transportQuery = searchParams.get('transport');
  const withTransportFilter = transportQuery === 'true' ? true : (transportQuery === 'false' ? false : 'all');
  const showCancelled = searchParams.get('showCancelled') === 'true';

  // Pagos reportados en campo
  const [reportPaymentNote, setReportPaymentNote] = useState<any | null>(null);
  const [reportPaymentModalOpen, setReportPaymentModalOpen] = useState(false);
  const [reviewPaymentsOpen, setReviewPaymentsOpen] = useState(false);
  const [pendingReportedCount, setPendingReportedCount] = useState(0);

  const fetchPendingReportedCount = async () => {
    if (!canReviewPayments) return;
    try {
      const list = await deliveryNotesService.getPendingReportedPayments();
      setPendingReportedCount(Array.isArray(list) ? list.length : 0);
    } catch {
      // Silencioso si aún no está aplicada la migración
    }
  };

  useEffect(() => {
    fetchPendingReportedCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canReviewPayments]);

  useEffect(() => {
    if (canReviewPayments && searchParams.get('reviewPayments') === '1') {
      setReviewPaymentsOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('reviewPayments');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, canReviewPayments]);

  const { vehicles } = useVehicles({ status: 'ALL' });
  const [routesList, setRoutesList] = useState<any[]>([]);

  const [stats, setStats] = useState({ total: 0, emitidos: 0, entregados: 0, conDiferencias: 0 });

  const [selectedNote, setSelectedNote] = useState<any>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  
  const [deliverModalOpen, setDeliverModalOpen] = useState(false);
  const [deliverForm, setDeliverForm] = useState<DeliverDeliveryNoteDto>({ items: [], proofPhotos: [] });
  const [delivering, setDelivering] = useState(false);

  // Email state
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailNote, setEmailNote] = useState<DeliveryNoteResponse | null>(null);
  const [destinationEmail, setDestinationEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  // Assign Transport state
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignForm, setAssignForm] = useState<UpdateDeliveryNoteDto>({});
  const [assigning, setAssigning] = useState(false);

  // Close with observation state
  const [closeObservationModalOpen, setCloseObservationModalOpen] = useState(false);
  const [observationText, setObservationText] = useState('');
  const [closingNote, setClosingNote] = useState<any>(null);
  const [closing, setClosing] = useState(false);

  // Duplicate Note state
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [noteToDuplicate, setNoteToDuplicate] = useState<DeliveryNoteResponse | null>(null);
  const [duplicating, setDuplicating] = useState(false);

  const deliverItemsChanged = selectedNote?.items?.some((item: any) => {
    const formItem = deliverForm.items.find(i => i.productId === item.productId);
    return !!formItem && formItem.receivedQty !== item.quantity;
  }) || false;

  const isDirty =
    (deliverModalOpen && (
      !!deliverForm.notes?.trim() ||
      !!deliverForm.clientSignedBy?.trim() ||
      !!deliverForm.clientSignature ||
      (deliverForm.proofPhotos?.length || 0) > 0 ||
      deliverItemsChanged
    )) ||
    (assignModalOpen && (!!assignForm.vehicleId || !!assignForm.scheduledAt)) ||
    (closeObservationModalOpen && observationText.trim() !== '');
  const { confirmExit, isOpen: exitDialogOpen, handleConfirm: confirmDiscard, handleCancel: cancelDiscard } = useUnsavedChangesGuard(isDirty);

  const deliveryNotesFilters: FilterConfig[] = useMemo(() => [
    { id: 'status', label: 'Estado', type: 'category', options: [
      { label: 'Emitido', value: 'EMITIDO' },
      { label: 'Entregado', value: 'ENTREGADO' },
      { label: 'Con Diferencias', value: 'CON_DIFERENCIAS' },
      { label: 'Cancelado', value: 'CANCELADO' }
    ]},
    { id: 'transport', label: 'Transporte', type: 'category', options: [
      { label: 'Con Transporte', value: 'true' },
      { label: 'Sin Transporte', value: 'false' }
    ]},
    { id: 'vehicle', label: 'Vehículo', type: 'category', options: Array.isArray(vehicles) ? vehicles.map((v: any) => ({ label: v.nickname ? `${v.plate} - ${v.nickname}` : v.plate, value: v.id.toString() })) : [] },
    { id: 'route', label: 'Ruta', type: 'category', options: Array.isArray(routesList) ? routesList.map((r: any) => ({ label: r.name, value: r.id.toString() })) : [] },
    { id: 'date', label: 'Fecha Específica', type: 'date_range' },
    { id: 'showCancelled', label: 'Solo cancelados', type: 'boolean' }
  ], [vehicles, routesList]);

  useEffect(() => {
    fetchRoutes();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchNotes();
      fetchStats();
    }, 300);
    return () => clearTimeout(timer);
  }, [pagination.page, statusFilter, typeFilter, dateFilter, vehicleFilter, routeFilter, withTransportFilter, showCancelled]);

  const fetchRoutes = async () => {
    try {
      const res = await apiRequest<any>('/delivery-routes?limit=100');
      const dataObj = res.data || res;
      setRoutesList(Array.isArray(dataObj) ? dataObj : (dataObj.items || []));
    } catch(e) {}
  };

  const fetchStats = async () => {
    try {
      const url = dateFilter ? `/delivery-notes/stats?startDate=${dateFilter}&endDate=${dateFilter}` : '/delivery-notes/stats';
      const res = await apiRequest<any>(url);
      setStats({
        total: res.total || 0,
        emitidos: res.emitidos || 0,
        entregados: res.entregados || 0,
        conDiferencias: res.conDiferencias || 0,
      });
    } catch(e) {}
  };

  const fetchNotes = async () => {
    setLoading(true);
    try {
      const filters: any = { page: pagination.page, limit: pagination.limit };
      if (statusFilter !== 'all') filters.status = statusFilter;
      else if (showCancelled) filters.status = 'CANCELADO';
      else filters.excludeCancelled = true;
      if (typeFilter !== 'all') filters.type = typeFilter;
      if (dateFilter) filters.startDate = dateFilter;
      if (vehicleFilter !== 'all') filters.vehicleId = Number(vehicleFilter);
      if (routeFilter !== 'all') filters.routeId = Number(routeFilter);
      if (withTransportFilter !== 'all') filters.requiresTransport = withTransportFilter;

      const res = await deliveryNotesService.getDeliveryNotes(filters) as any;
      
      // El backend ahora devuelve { data: [...], total, page, limit, totalPages }
      const items = res.data ?? res.items ?? (Array.isArray(res) ? res : []);
      setNotes(items);
      setPagination({
        page: res.page || 1,
        limit: res.limit || 20,
        total: res.total || items.length,
        totalPages: res.totalPages || 1,
      });
    } catch (e) {
      toast.error('Error al cargar albaranes');
    } finally {
      setLoading(false);
    }
  };



  const handleOpenDetail = async (note: DeliveryNoteResponse) => {
    try {
      const fullNote = await deliveryNotesService.getDeliveryNoteDetail(note.id);
      setSelectedNote(fullNote);
      setDetailModalOpen(true);
    } catch (e: any) {
      console.error(e);
      toast.error('Error al cargar detalle: ' + (e.message || 'Desconocido'));
    }
  };

  const handleCancel = async (id: number) => {
    if(!confirm("¿Estás seguro de cancelar este albarán?")) return;
    try {
      await deliveryNotesService.cancelDeliveryNote(id);
      toast.success('Albarán cancelado');
      fetchNotes();
      fetchStats();
    } catch (e: any) {
      toast.error(e.message || 'Error al cancelar');
    }
  };

  const handleOpenDuplicate = (note: DeliveryNoteResponse) => {
    setNoteToDuplicate(note);
    setDuplicateModalOpen(true);
  };

  const confirmDuplicate = async () => {
    if (!noteToDuplicate) return;
    setDuplicating(true);
    try {
      const fullNote = await deliveryNotesService.getDeliveryNoteDetail(noteToDuplicate.id);
      await deliveryNotesService.createDeliveryNote({
        type: fullNote.type,
        saleId: fullNote.saleId,
        toBranchId: fullNote.toBranchId,
        customerId: fullNote.customerId,
        notes: `Re-emisión de Albarán #${(noteToDuplicate as any).number || fullNote.id}. ` + (fullNote.notes || ''),
        items: fullNote.items.map(i => ({ productId: Number(i.productId), quantity: Number(i.quantity) })),
        requiresTransport: true,
        deliveryAddress: fullNote.deliveryAddress,
      });
      toast.success('Albarán re-emitido correctamente');
      fetchNotes();
      fetchStats();
      setDuplicateModalOpen(false);
      setNoteToDuplicate(null);
    } catch(e: any) {
      toast.error(e.message || 'Error al re-emitir el albarán');
    } finally {
      setDuplicating(false);
    }
  };

  const handleOpenDeliver = async (note: DeliveryNoteResponse) => {
    try {
      const fullNote = await deliveryNotesService.getDeliveryNoteDetail(note.id);
      setSelectedNote(fullNote);
      setDeliverForm({
        notes: '',
        clientSignedBy: '',
        clientSignature: '',
        proofPhotos: [],
        items: fullNote.items.map(i => ({
          productId: Number(i.productId),
          receivedQty: Number(i.quantity)
        }))
      });
      setDeliverModalOpen(true);
    } catch (e) {
      toast.error('Error al cargar detalle para entrega');
    }
  };

  const handleTotalRejection = () => {
    if (!selectedNote) return;
    setDeliverForm({
      ...deliverForm,
      notes: deliverForm.notes ? `${deliverForm.notes}\nRechazado en su totalidad.` : 'Rechazado en su totalidad.',
      items: selectedNote.items.map((i: any) => ({
        productId: i.productId,
        receivedQty: 0
      }))
    });
    toast.info('Se han puesto todas las cantidades a cero.');
  };

  const handlePhotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_SIZE = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height *= MAX_SIZE / width;
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width *= MAX_SIZE / height;
            height = MAX_SIZE;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        const base64 = canvas.toDataURL('image/jpeg', 0.7);
        setDeliverForm(prev => ({ 
          ...prev, 
          proofPhotos: [...(prev.proofPhotos || []), base64] 
        }));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemovePhoto = (index: number) => {
    setDeliverForm(prev => ({
      ...prev,
      proofPhotos: (prev.proofPhotos || []).filter((_, i) => i !== index)
    }));
  };

  const handleDeliverSubmit = async () => {
    if (!selectedNote) return;
    if (selectedNote.requiresTransport && !deliverForm.clientSignedBy) {
      toast.error('Debe ingresar el nombre de quien recibe');
      return;
    }
    setDelivering(true);
    try {
      // Asegurar que items tengan valores numéricos
      const payload = {
        ...deliverForm,
        items: deliverForm.items.map(i => ({
          productId: Number(i.productId),
          receivedQty: Number(i.receivedQty)
        }))
      };
      await deliveryNotesService.confirmDelivery(selectedNote.id, payload);
      toast.success('Entrega confirmada exitosamente');
      setDeliverModalOpen(false);
      fetchNotes();
      fetchStats();
      if (detailModalOpen) {
        handleOpenDetail(selectedNote);
      }
    } catch (e: any) {
      toast.error(e.message || 'Error al confirmar entrega');
    } finally {
      setDelivering(false);
    }
  };

  const handleCloseWithObservation = async () => {
    if (!closingNote) return;
    if (!observationText.trim()) {
      toast.error('Debe ingresar una observación');
      return;
    }
    setClosing(true);
    try {
      await deliveryNotesService.closeWithObservation(closingNote.id, observationText);
      toast.success('Albarán cerrado correctamente');
      setCloseObservationModalOpen(false);
      setObservationText('');
      setClosingNote(null);
      fetchNotes();
      fetchStats();
      if (detailModalOpen) {
        handleOpenDetail(closingNote);
      }
    } catch (e: any) {
      toast.error(e.message || 'Error al cerrar el albarán');
    } finally {
      setClosing(false);
    }
  };

  const handleOpenAssign = (note: DeliveryNoteResponse) => {
    setSelectedNote(note);
    setAssignForm({
      vehicleId: note.vehicleId || undefined,
      scheduledAt: note.scheduledAt ? note.scheduledAt.split('T')[0] : undefined,
    });
    setAssignModalOpen(true);
  };

  const handleAssignSubmit = async () => {
    if (!selectedNote) return;
    setAssigning(true);
    try {
      await deliveryNotesService.updateDeliveryNote(selectedNote.id, assignForm);
      toast.success('Transporte asignado correctamente');
      setAssignModalOpen(false);
      fetchNotes();
      fetchStats();
      if (detailModalOpen) {
        handleOpenDetail(selectedNote); // Refresh detail
      }
    } catch (e: any) {
      toast.error(e.message || 'Error al asignar transporte');
    } finally {
      setAssigning(false);
    }
  };

  const handleOpenEmailModal = (note: DeliveryNoteResponse) => {
    setEmailNote(note);
    setDestinationEmail(note.type === 'CLIENTE' ? '' : ''); 
    setEmailModalOpen(true);
  };

  const handleSendEmail = async () => {
    if (!emailNote) return;
    if (!destinationEmail || !destinationEmail.includes('@')) {
      toast.error('Ingrese un correo electrónico válido');
      return;
    }
    setSendingEmail(true);
    try {
      await deliveryNotesService.resendEmail(emailNote.id, destinationEmail);
      toast.success('Correo de albarán enviado correctamente');
      setEmailModalOpen(false);
    } catch (e: any) {
      toast.error(e.message || 'Error al enviar correo');
    } finally {
      setSendingEmail(false);
    }
  };

  const printDeliveryNote = async (noteItem: DeliveryNoteResponse) => {
    try {
      // Necesitamos el detalle completo de la nota
      const note = await deliveryNotesService.getDeliveryNoteDetail(noteItem.id);
      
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

      const isSale = !!note.sale;
      const items = isSale ? note.sale.items : note.items;
      const totalAmount = isSale ? note.sale.totalAmount : null;
      const logoUrl = '/icon.png';
      
      const pagesHtml = `
        <div class="header">
          <div class="logo-container">
            <img src="${logoUrl}" class="header-logo" alt="Logo" onerror="this.style.display='none'" />
            <div class="logo-text">
              <h2>Agroferr D'Campo</h2>
              <p>Sistema de Facturación y Despacho</p>
            </div>
          </div>
          <div class="header-title">
            <h1 class="text-xl font-black uppercase" style="color: var(--accent);">${isSale ? 'Factura de Venta' : 'Albarán de Despacho'}</h1>
            <p class="text-sm text-gray mt-1 font-bold">Doc: DN-${note.id}</p>
          </div>
        </div>

        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">${isSale ? 'Número de Venta' : 'Número de Documento'}</span>
            <span class="info-value text-lg font-bold">${isSale ? `Venta #${note.sale.id}` : `DN-${note.id}`}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Fecha de Emisión</span>
            <span class="info-value">${formatDate(note.issuedAt)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">${isSale ? 'Cliente' : 'Destinatario'}</span>
            <span class="info-value font-bold">${note.customer?.name || note.toBranch?.name || 'Consumidor Final'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Dirección de Entrega</span>
            <span class="info-value">${note.deliveryAddress || 'Retiro en tienda'}</span>
          </div>
        </div>

        <h2 class="text-lg font-bold mb-4 uppercase">Detalle de Productos</h2>
        <table>
          <thead>
            <tr>
              <th style="width: 60px;">Cód.</th>
              <th>Descripción del Producto</th>
              <th class="center" style="width: 80px;">Cant.</th>
              ${isSale ? '<th class="right" style="width: 100px;">Precio U.</th>' : ''}
              ${isSale ? '<th class="right" style="width: 100px;">Subtotal</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${(items || []).map((item: any) => `
              <tr>
                <td class="text-sm text-gray">${item.product?.id || '-'}</td>
                <td class="font-bold">${item.customName || item.product?.name || 'Producto Desconocido'}</td>
                <td class="center font-black text-lg">${Number(item.quantity)}</td>
                ${isSale ? `<td class="right">${formatMoney(item.unitPrice)}</td>` : ''}
                ${isSale ? `<td class="right font-bold">${formatMoney(item.totalPrice)}</td>` : ''}
              </tr>
            `).join('')}
            ${(!items || items.length === 0) ? `<tr><td colspan="5" class="center">Sin productos detallados</td></tr>` : ''}
          </tbody>
        </table>
        
        <div class="clearfix">
          ${isSale ? `
            <div class="totals-box">
              <div class="totals-row">
                <span>Subtotal:</span>
                <span>${formatMoney(Number(totalAmount) - Number(note.sale.taxAmount || 0))}</span>
              </div>
              <div class="totals-row">
                <span>Impuestos:</span>
                <span>${formatMoney(note.sale.taxAmount || 0)}</span>
              </div>
              <div class="totals-row grand-total">
                <span>TOTAL:</span>
                <span>${formatMoney(totalAmount)}</span>
              </div>
            </div>
          ` : ''}
        </div>

        <div class="signatures" style="margin-top: ${isSale ? '20px' : '60px'};">
          <div class="signature-line">Entregado por<br><span style="font-weight:400; font-size:10px; color:#666;">(Firma del Conductor/Despacho)</span></div>
          <div class="signature-line">Recibido por<br><span style="font-weight:400; font-size:10px; color:#666;">(Nombre y Firma del Cliente)</span></div>
        </div>
      `;

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Albarán DN-${note.id}</title>
          <style>
            :root {
              --primary: #111827;
              --secondary: #6b7280;
              --accent: #d97706; /* Amber 600 */
              --border: #e5e7eb;
              --bg-light: #fffbeb; /* Amber 50 */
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
            @page { 
              size: letter; 
              margin: 0; 
            }
            
            /* Typography & Utilities */
            h1, h2, h3, p { margin: 0; }
            .text-sm { font-size: 12px; }
            .text-base { font-size: 14px; }
            .text-lg { font-size: 16px; }
            .text-xl { font-size: 24px; }
            .font-bold { font-weight: 700; }
            .font-black { font-weight: 900; }
            .text-gray { color: var(--secondary); }
            .text-right { text-align: right; }
            .uppercase { text-transform: uppercase; }
            .mb-2 { margin-bottom: 8px; }
            .mb-4 { margin-bottom: 16px; }
            .mt-1 { margin-top: 4px; }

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

            /* Signatures */
            .signatures {
              display: flex;
              justify-content: space-around;
              margin-top: 60px;
              page-break-inside: avoid;
            }
            .signature-line {
              width: 250px;
              border-top: 2px solid var(--primary);
              text-align: center;
              padding-top: 8px;
              font-weight: 700;
              font-size: 12px;
            }
          </style>
        </head>
        <body>
          ${pagesHtml}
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

  const getStatusBadge = (status: string) => {
    switch(status) {
      case 'EMITIDO': return <Badge variant="secondary">Emitido</Badge>;
      case 'ENTREGADO': return <Badge variant="success">Entregado</Badge>;
      case 'CON_DIFERENCIAS': return <Badge variant="warning" className="bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">Con Diferencias</Badge>;
      case 'CANCELADO': return <Badge variant="destructive">Cancelado</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getTypeBadge = (type: string) => {
    return <Badge variant="outline" className="text-[var(--text-sec)]">{type.replace('_', ' ')}</Badge>;
  };

  const getInvoiceStatusBadge = (note: any) => {
    const pendingReported = (note.reportedPayments || []).filter(
      (p: any) => p.status === 'PENDIENTE_VALIDACION',
    );
    const pendingReportedTotal = pendingReported.reduce(
      (sum: number, p: any) => sum + Number(p.amount || 0),
      0,
    );

    const reportedBadge = pendingReported.length > 0 ? (
      <Badge
        key="reported-pending"
        className="text-[10px] bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/40 font-bold"
        title="Pago reportado en campo — No afecta saldos oficiales hasta ser validado"
      >
        PAGO REPORTADO / PENDIENTE VALIDACIÓN (${pendingReportedTotal.toFixed(2)})
      </Badge>
    ) : null;

    if (!note.sale && !note.saleId) return reportedBadge;
    const sale = note.sale;
    let realStatusBadge: React.ReactNode = null;

    if (sale?.creditSale) {
      const cs = sale.creditSale;
      const isPaid = cs.status === 'PAGADO' || Number(cs.remainingAmount) <= 0;
      realStatusBadge = isPaid ? (
        <Badge className="text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold">
          PAGADO (CRÉDITO SALDADO)
        </Badge>
      ) : (
        <Badge className="text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-bold">
          CRÉDITO (SALDO: ${Number(cs.remainingAmount).toFixed(2)})
        </Badge>
      );
    } else if (sale) {
      realStatusBadge = sale.status === 'COMPLETADA' ? (
        <Badge className="text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold">
          PAGADO
        </Badge>
      ) : (
        <Badge className="text-[10px] bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-bold">
          PENDIENTE DE PAGO
        </Badge>
      );
    } else {
      realStatusBadge = (
        <Badge variant="outline" className="text-[10px] border-blue-400 text-blue-600">
          Venta #{note.saleId}
        </Badge>
      );
    }

    return (
      <>
        {realStatusBadge}
        {reportedBadge}
      </>
    );
  };

  const handleToggleUrgency = async (note: any) => {
    try {
      const newUrgent = !note.isUrgent;
      await deliveryNotesService.updateDeliveryNote(note.id, { isUrgent: newUrgent });
      toast.success(newUrgent ? 'Albarán marcado como URGENTE' : 'Albarán marcado como NORMAL');
      fetchNotes();
      fetchStats();
      if (selectedNote && selectedNote.id === note.id) {
        setSelectedNote({ ...selectedNote, isUrgent: newUrgent });
      }
    } catch (e: any) {
      toast.error('No se pudo cambiar la prioridad del pedido');
    }
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex">
          <p className="text-xs text-[var(--text-sec)] italic">
            Los albaranes se generan automáticamente al confirmar ventas 
            o cotizaciones con envío activado.
          </p>
        </div>
        {canReviewPayments && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReviewPaymentsOpen(true)}
            className="font-bold gap-2 border-indigo-500/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 self-end md:self-auto"
          >
            <ShieldCheck size={15} />
            Validar Pagos Reportados
            {pendingReportedCount > 0 && (
              <Badge className="bg-rose-600 text-white text-[10px] px-1.5 py-0 ml-1">
                {pendingReportedCount}
              </Badge>
            )}
          </Button>
        )}
      </div>

      <div className="mb-4">
        <StateCards
          cards={[
            {
              label: "Total Documentos",
              value: stats.total || 0,
              icon: BarChart3,
              color: "var(--primary)"
            },
            {
              label: "Emitidos Pts",
              value: stats.emitidos || 0,
              icon: TruckIcon,
              color: "#d97706"
            },
            {
              label: "Entregados OK",
              value: stats.entregados || 0,
              icon: CheckCircle2,
              color: "#059669"
            },
            {
              label: "Diferencias",
              value: stats.conDiferencias || 0,
              icon: PenTool,
              color: "#ea580c"
            }
          ]}
        />
      </div>

      <div className="mb-4 bg-[var(--card)] p-4 rounded-xl border border-[var(--border)] shadow-sm">
        <SmartFilter config={deliveryNotesFilters} />
      </div>

      <div className="rounded-xl border overflow-hidden shadow-sm bg-[var(--card)] border-[var(--border)] flex-1 flex flex-col min-h-0">
        <div className="overflow-x-auto flex-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 text-center">
                  <Checkbox
                    checked={
                      allVisibleNotesSelected
                        ? true
                        : someVisibleNotesSelected
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={toggleSelectAllNotes}
                    aria-label="Seleccionar todos los albaranes"
                  />
                </TableHead>
                <TableHead>N° Albarán</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Destino</TableHead>
                <TableHead>Vehículo / Ruta</TableHead>
                <TableHead>Programado</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                <TableHead className="text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={8} className="h-32 text-center animate-pulse">Cargando...</TableCell></TableRow>
              ) : notes.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="h-32 text-center font-medium">No se encontraron albaranes</TableCell></TableRow>
              ) : (
                notes.map((note: any) => {
                  const isSelected = selectedNoteIds.includes(note.id);
                  return (
                  <TableRow
                    key={note.id}
                    onClick={() => setOpenMenuNoteId(prev => (prev === note.id ? null : note.id))}
                    className={cn(
                      "group hover:bg-[var(--bg)]/30 transition-colors cursor-pointer",
                      isSelected && "bg-[var(--primary)]/5 dark:bg-[var(--primary)]/10"
                    )}
                  >
                    <TableCell className="w-12 text-center" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelectNote(note.id)}
                        aria-label={`Seleccionar albarán ${note.number || note.id}`}
                      />
                    </TableCell>
                    <TableCell className="font-bold text-[var(--primary)]">
                      {note.number}
                    </TableCell>
                    <TableCell className="text-[var(--text-main)] text-sm">
                      {note.issuedAt 
                        ? new Date(note.issuedAt).toLocaleDateString('es-SV') 
                        : new Date(note.createdAt).toLocaleDateString('es-SV')}
                    </TableCell>
                    <TableCell>
                      <div>
                        <span className="font-bold text-[var(--text-main)] block">
                          {note.type === 'CLIENTE' 
                            ? note.customer?.name || (note.saleId ? `Venta #${note.saleId}` : 'Consumidor Final')
                            : note.toBranch?.name || `Sucursal #${note.toBranchId}`}
                        </span>
                        <div className="flex gap-1 mt-1 flex-wrap items-center">
                          {getInvoiceStatusBadge(note)}
                          {note.isUrgent ? (
                            <Badge className="text-[10px] bg-red-600 hover:bg-red-700 text-white font-bold">
                              🚨 Urgente
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-slate-500 border-slate-300 dark:border-slate-700">
                              Normal
                            </Badge>
                          )}
                          {note.requiresTransport && (
                            <Badge variant="outline" className="text-[10px] border-[var(--primary)] text-[var(--primary)]">
                              Transporte
                            </Badge>
                          )}
                          {(note as any).requiresUrbaneo && (
                            <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600 dark:text-amber-400 font-semibold bg-amber-500/10">
                              🦺 Urbaneo
                            </Badge>
                          )}
                          {note.type === 'TRASLADO_SUCURSAL' && (
                            <Badge variant="outline" className="text-[10px]">Traslado</Badge>
                          )}
                          {note.isSupplierCredit && (
                            <Badge variant="outline" className="text-[10px] bg-purple-500/10 text-purple-600 border-purple-200">
                              Crédito a Proveedor
                            </Badge>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {note.vehicle ? (
                        <div className="text-sm">
                          <span className="font-bold">{note.vehicle.plate}</span>
                          {note.vehicle.brand && <span className="text-muted-foreground text-xs ml-1">{note.vehicle.brand}</span>}
                          <br/>
                          {note.route?.user?.fullName 
                            ? <span className="text-xs text-[var(--text-sec)]">
                                Conductor: {note.route.user.fullName}
                              </span>
                            : note.driver?.fullName 
                              ? <span className="text-xs text-[var(--text-sec)]">
                                  {note.driver.fullName}
                                </span>
                              : <span className="text-xs text-[var(--text-sec)] italic">
                                  Se asigna en la ruta
                                </span>
                          }
                        </div>
                      ) : '-'}
                    </TableCell>
                    <TableCell className="text-sm">
                      {note.scheduledAt ? new Date(note.scheduledAt).toLocaleDateString() : '-'}
                    </TableCell>
                    <TableCell className="text-center">
                      {getStatusBadge(note.status)}
                    </TableCell>
                    <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu
                        open={openMenuNoteId === note.id}
                        onOpenChange={(isOpen) => setOpenMenuNoteId(isOpen ? note.id : null)}
                      >
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="sm">Opciones</Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); handleOpenDetail(note); }} className="font-bold cursor-pointer">
                            <Eye size={14} className="mr-2 text-[var(--primary)]" /> Ver Detalle
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => printDeliveryNote(note)} className="font-bold cursor-pointer text-[var(--primary)]">
                            <Printer size={14} className="mr-2" /> Imprimir Documento
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleOpenEmailModal(note)} className="font-bold cursor-pointer text-blue-600">
                            <Mail size={14} className="mr-2" /> Enviar Notificación
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleToggleUrgency(note)} className="font-bold cursor-pointer text-amber-600">
                            <AlertTriangle size={14} className="mr-2" /> {note.isUrgent ? 'Cambiar a NORMAL' : 'Marcar como URGENTE'}
                          </DropdownMenuItem>
                          {note.status !== 'CANCELADO' && (
                            <DropdownMenuItem
                              onClick={() => {
                                setReportPaymentNote(note);
                                setReportPaymentModalOpen(true);
                              }}
                              className="font-bold cursor-pointer text-indigo-600"
                            >
                              <Banknote size={14} className="mr-2" /> Registrar Pago (Campo)
                            </DropdownMenuItem>
                          )}
                          {note.status === 'EMITIDO' && (
                            <>
                              {note.requiresTransport && (
                                <DropdownMenuItem onClick={() => handleOpenAssign(note)} className="font-bold cursor-pointer text-amber-600">
                                  <TruckIcon size={14} className="mr-2" /> Asignar Transporte
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onClick={() => handleOpenDeliver(note)} className="font-bold cursor-pointer text-emerald-600">
                                <PackageCheck size={14} className="mr-2" /> {note.requiresTransport ? 'Registrar Entrega en Campo' : 'Confirmar Entrega'}
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleCancel(note.id)} className="font-bold cursor-pointer text-destructive">
                                <Trash2 size={14} className="mr-2" /> Cancelar
                              </DropdownMenuItem>
                            </>
                          )}
                          {note.status === 'CON_DIFERENCIAS' && (
                            <>
                              <DropdownMenuItem onSelect={(e) => { e.preventDefault(); handleOpenDetail(note); }} className="font-bold cursor-pointer text-amber-600">
                                <Eye size={14} className="mr-2" /> Ver Diferencias
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => { setClosingNote(note); setCloseObservationModalOpen(true); }} className="font-bold cursor-pointer text-emerald-600">
                                <CheckCircle2 size={14} className="mr-2" /> Cerrar con Observación
                              </DropdownMenuItem>
                            </>
                          )}
                          {(note.status === 'CANCELADO' || note.status === 'CON_DIFERENCIAS') && (
                            <DropdownMenuItem onClick={() => handleOpenDuplicate(note)} className="font-bold cursor-pointer text-blue-600">
                              <Copy size={14} className="mr-2" /> Re-emitir Albarán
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
          itemName="albaranes"
          onPageChange={(newPage) =>
            setPagination((p) => ({ ...p, page: newPage }))
          }
        />
      </div>

      {/* Barra de Acciones Globales Flotante */}
      {selectedNoteIds.length >= 2 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[var(--card)]/95 backdrop-blur-md border border-[var(--border)] shadow-2xl rounded-2xl px-5 py-3.5 flex flex-wrap items-center gap-4 animate-in slide-in-from-bottom-5 duration-200">
          <div className="flex items-center gap-2 pr-3 border-r border-[var(--border)]">
            <Badge
              variant="default"
              className="bg-[var(--primary)] text-white font-bold px-2.5 py-1"
            >
              {selectedNoteIds.length}
            </Badge>
            <div className="text-xs">
              <span className="font-bold text-[var(--text-main)] block">
                Albaranes seleccionados
              </span>
              <span className="text-[var(--text-sec)]">
                {selectedNoteIds.length} documentos para despacho
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleBatchPrintDeliveryNotes}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm"
            >
              <Printer size={15} className="mr-1.5" />
              Imprimir Albaranes ({selectedNoteIds.length})
            </Button>

            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedNoteIds([])}
              className="text-xs text-[var(--text-sec)] hover:text-[var(--text-main)] hover:bg-[var(--bg)]/60"
            >
              <X size={14} className="mr-1" />
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {/* MODAL DETALLE */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-3xl sm:max-w-3xl flex flex-col p-0">
          {selectedNote && (
            <>
              <DialogHeader className="p-6 border-b">
                <DialogTitle className="flex items-center justify-between">
                  <span>Albarán {selectedNote.number}</span>
                  {getStatusBadge(selectedNote.status)}
                </DialogTitle>
                <DialogDescription>
                  Destino: {selectedNote.type === 'CLIENTE' ? selectedNote.customer?.name : selectedNote.toBranch?.name}
                </DialogDescription>
              </DialogHeader>
              <div className="p-6 overflow-y-auto space-y-6">
                
                {selectedNote.requiresTransport && (
                  <Card className="p-4 border-[var(--border)] bg-blue-50/50 dark:bg-blue-900/10">
                    <h3 className="font-bold text-[var(--text-main)] mb-3 flex items-center gap-2"><TruckIcon size={18}/> Información de Transporte</h3>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div><span className="text-[var(--text-sec)]">Vehículo:</span> <span className="font-bold">{selectedNote.vehicle?.plate || 'Pendiente'}</span></div>
                      <div><span className="text-[var(--text-sec)]">Conductor:</span> <span className="font-bold">{selectedNote.driver?.fullName || 'Sin asignar'}</span></div>
                      <div><span className="text-[var(--text-sec)]">Ruta:</span> <span className="font-bold">{selectedNote.route?.name || 'Sin ruta'}</span></div>
                      <div><span className="text-[var(--text-sec)]">Fecha Prog.:</span> <span className="font-bold">{selectedNote.scheduledAt ? new Date(selectedNote.scheduledAt).toLocaleDateString() : '-'}</span></div>
                      <div><span className="text-[var(--text-sec)]">Despacho:</span> <span className="font-bold">{selectedNote.dispatchType}</span></div>
                      <div className="col-span-2 flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <span className="text-[var(--text-sec)]">Dirección:</span> <span className="font-bold">{selectedNote.deliveryAddress}</span>
                        </div>
                        {(() => {
                          const link = addressMapLink((selectedNote as any).deliveryAddressRef);
                          if (!link) return null;
                          return (
                            <a
                              href={link}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline font-bold"
                            >
                              <MapPin size={12} /> Ver en mapa <ExternalLink size={11} />
                            </a>
                          );
                        })()}
                      </div>
                      {((selectedNote as any).recipientPhone || (selectedNote as any).recipientName) && (
                        <div className="col-span-2 p-2.5 rounded-lg bg-blue-100/60 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Phone size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="text-xs text-[var(--text-sec)]">Contacto:</span>
                            <span className="text-xs font-bold text-[var(--text-main)]">
                              {(selectedNote as any).recipientName ? `${(selectedNote as any).recipientName} ` : ''}
                              {(selectedNote as any).recipientPhone ? `(${(selectedNote as any).recipientPhone})` : ''}
                            </span>
                          </div>
                          {(selectedNote as any).recipientPhone && (
                            <a
                              href={`tel:${(selectedNote as any).recipientPhone}`}
                              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 shrink-0"
                            >
                              <Phone size={11} /> Llamar
                            </a>
                          )}
                        </div>
                      )}
                      {((selectedNote as any).isUrgent || (selectedNote as any).requiresUrbaneo) && (
                        <div className="col-span-2 flex items-center gap-2 flex-wrap pt-1">
                          {(selectedNote as any).isUrgent && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 border border-red-300">
                              🚨 Pedido Urgente
                            </span>
                          )}
                          {(selectedNote as any).requiresUrbaneo && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-300">
                              🦺 Requiere Urbaneo {(selectedNote as any).urbaneoNotes ? `— ${(selectedNote as any).urbaneoNotes}` : '(Acarreo manual)'}
                            </span>
                          )}
                        </div>
                      )}
                      {selectedNote.clientSignedBy && (
                        <div className="col-span-2 p-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 rounded-xl mt-2">
                          <p className="text-emerald-800 dark:text-emerald-300 font-bold">Firma de Recibido:</p>
                          <p>{selectedNote.clientSignedBy}</p>
                          <p className="text-xs opacity-70">{new Date(selectedNote.deliveredAt).toLocaleString()}</p>
                        </div>
                      )}
                    </div>
                  </Card>
                )}

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead className="text-center">Cant. Solicitada</TableHead>
                      <TableHead className="text-center">Cant. Entregada</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedNote.items?.map((item: any) => {
                      const saleItem = selectedNote.sale?.items?.find((si: any) => si.productId === item.productId);
                      return (
                      <TableRow key={item.id}>
                        <TableCell className="font-bold">{saleItem?.customName || item.customName || item.product?.name}</TableCell>
                        <TableCell className="text-center font-bold text-[var(--primary)]">{item.quantity}</TableCell>
                        <TableCell className="text-center text-emerald-600 font-bold">{selectedNote.status === 'EMITIDO' ? '-' : item.receivedQty}</TableCell>
                      </TableRow>
                    );})}
                  </TableBody>
                </Table>

                {/* Estado de factura y pagos reportados en campo */}
                <Card className="p-4 border-[var(--border)] bg-[var(--bg)]/40 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black uppercase tracking-wider text-[var(--text-sec)] flex items-center gap-1.5">
                        <Banknote size={14} className="text-indigo-600" />
                        Estado de Factura y Pagos en Campo
                      </span>
                      {getInvoiceStatusBadge(selectedNote)}
                    </div>
                    {selectedNote.status !== 'CANCELADO' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setReportPaymentNote(selectedNote);
                          setReportPaymentModalOpen(true);
                        }}
                        className="h-7 text-xs font-bold gap-1.5 text-indigo-600 border-indigo-500/40 hover:bg-indigo-500/10"
                      >
                        <Banknote size={13} /> Registrar Pago
                      </Button>
                    )}
                  </div>

                  {selectedNote.reportedPayments && selectedNote.reportedPayments.length > 0 ? (
                    <div className="space-y-2">
                      {selectedNote.reportedPayments.map((rp: any) => (
                        <div
                          key={rp.id}
                          className="p-2.5 rounded-lg border border-[var(--border)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-emerald-600 dark:text-emerald-400">
                                ${Number(rp.amount).toFixed(2)}
                              </span>
                              <Badge variant="outline" className="text-[10px] font-bold">
                                {rp.paymentMethod}
                              </Badge>
                              <Badge
                                className={
                                  rp.status === 'PENDIENTE_VALIDACION'
                                    ? 'text-[10px] bg-indigo-500/15 text-indigo-600 border border-indigo-500/30 font-bold'
                                    : rp.status === 'APROBADO'
                                      ? 'text-[10px] bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 font-bold'
                                      : 'text-[10px] bg-rose-500/15 text-rose-600 border border-rose-500/30 font-bold'
                                }
                              >
                                {rp.status === 'PENDIENTE_VALIDACION'
                                  ? 'PAGO REPORTADO / PENDIENTE DE VALIDACIÓN'
                                  : rp.status === 'APROBADO'
                                    ? 'APROBADO (OFICIAL)'
                                    : 'RECHAZADO'}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-[var(--text-sec)]">
                              Reportado por <strong>{rp.reportedBy?.fullName || 'Empleado'}</strong> el{' '}
                              {new Date(rp.reportedAt).toLocaleString('es-SV')}
                              {rp.reference ? ` • Ref: ${rp.reference}` : ''}
                            </p>
                            {rp.notes && <p className="text-[11px] text-[var(--text-main)]">Obs: {rp.notes}</p>}
                            {rp.reviewNotes && (
                              <p className="text-[11px] text-[var(--text-sec)] italic">
                                Revisión ({rp.reviewedBy?.fullName}): {rp.reviewNotes}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-sec)] italic">
                      No hay pagos reportados en campo para este albarán.
                    </p>
                  )}
                </Card>
              </div>
              <DialogFooter className="p-4 border-t">
                {selectedNote.status !== 'CANCELADO' && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setReportPaymentNote(selectedNote);
                      setReportPaymentModalOpen(true);
                    }}
                    className="font-bold text-indigo-600 border-indigo-500/40 hover:bg-indigo-500/10 gap-1.5"
                  >
                    <Banknote size={15} /> Registrar Pago
                  </Button>
                )}
                {selectedNote.status === 'EMITIDO' && selectedNote.requiresTransport && (
                  <Button onClick={() => { setDetailModalOpen(false); handleOpenDeliver(selectedNote); }} className="bg-emerald-600 text-white">
                    Registrar Entrega en Campo
                  </Button>
                )}
                <Button variant="outline" onClick={() => setDetailModalOpen(false)}>Cerrar</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL CONFIRMAR ENTREGA (Signature) */}
      <Dialog open={deliverModalOpen} onOpenChange={(o) => o ? setDeliverModalOpen(true) : confirmExit(() => setDeliverModalOpen(false))}>
        <DialogContent
          className="w-[96vw] max-w-7xl sm:max-w-7xl p-0 flex flex-col md:flex-row h-auto max-h-[95vh] md:h-[90vh] bg-[var(--bg)] border-[var(--border)] overflow-y-auto md:overflow-hidden rounded-2xl shadow-2xl"
          style={{ maxWidth: '1400px', width: '96vw' }}
        >
          {selectedNote && (
            <>
              {/* Left Column: Details & Items */}
              <div className="flex-none md:flex-1 flex flex-col border-b md:border-b-0 md:border-r border-[var(--border)] bg-[var(--bg)] relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-b from-emerald-500/10 to-transparent pointer-events-none"></div>
                
                <DialogHeader className="p-6 md:p-8 border-b border-[var(--border)]/50 relative z-10">
                  <DialogTitle className="flex items-center gap-3 text-2xl text-[var(--text-main)] font-bold">
                    <div className="p-2.5 bg-emerald-500/20 text-emerald-500 rounded-xl shadow-inner">
                      <PackageCheck size={26} strokeWidth={2.5} />
                    </div>
                    Confirmar Entrega
                  </DialogTitle>
                  <DialogDescription className="text-[var(--text-sec)] text-base mt-3 flex flex-col gap-1">
                    <span>Albarán <strong className="text-[var(--text-main)]">#{selectedNote.number}</strong></span>
                    <span>Destino: <strong className="text-[var(--text-main)]">{selectedNote.type === 'CLIENTE' ? selectedNote.customer?.name || 'Consumidor Final' : selectedNote.toBranch?.name}</strong></span>
                  </DialogDescription>
                </DialogHeader>
                
                <div className="p-6 md:p-8 overflow-visible md:overflow-y-auto space-y-8 flex-none md:flex-1 scrollbar-thin">
                  <div>
                    <div className="flex justify-between items-center mb-4">
                      <Label className="text-lg font-bold text-[var(--text-main)]">Cantidades a Entregar</Label>
                      <Button variant="outline" size="sm" onClick={handleTotalRejection} className="text-red-500 border-red-500/20 hover:bg-red-500/10 hover:border-red-500/30 transition-colors rounded-xl">
                        <Ban size={16} className="mr-2"/> Rechazo Total
                      </Button>
                    </div>
                    
                    <div className="border border-[var(--border)] rounded-2xl overflow-hidden bg-[var(--card)] shadow-sm">
                      <Table>
                        <TableHeader className="bg-[var(--bg)]/50">
                          <TableRow className="border-[var(--border)]">
                            <TableHead className="font-semibold text-[var(--text-sec)]">Producto</TableHead>
                            <TableHead className="text-center font-semibold text-[var(--text-sec)]">Unidad</TableHead>
                            <TableHead className="text-center font-semibold text-[var(--text-sec)]">Cant. Original</TableHead>
                            <TableHead className="text-right font-semibold text-[var(--text-sec)] pr-6">Cant. Real</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {selectedNote.items?.map((item: any) => {
                            const formItem = deliverForm.items.find(i => i.productId === item.productId);
                            const isDiff = formItem?.receivedQty !== item.quantity;
                            const saleItem = selectedNote.sale?.items?.find((si: any) => si.productId === item.productId);
                            const rawUnit = saleItem?.unitType || item.product?.unitOfMeasure || 'UNIDADES';
                            const unitDisplay = rawUnit.replace(/_/g, ' ');
                            
                            return (
                              <TableRow key={item.id} className={`border-[var(--border)] transition-colors ${isDiff ? 'bg-amber-500/5 dark:bg-amber-500/10' : 'hover:bg-[var(--bg)]/50'}`}>
                                <TableCell className="font-semibold text-[var(--text-main)] py-4">
                                  {saleItem?.customName || item.customName || item.product?.name}
                                </TableCell>
                                <TableCell className="text-center text-xs font-bold text-[var(--text-muted)] tracking-wider uppercase py-4">
                                  {unitDisplay}
                                </TableCell>
                                <TableCell className="text-center font-bold text-[var(--text-sec)] py-4">{item.quantity}</TableCell>
                                <TableCell className="text-right flex justify-end py-3 pr-4">
                                  <div className="w-28">
                                    <NumberInput value={formItem?.receivedQty || 0} max={item.quantity} min={0} onValueChange={(val) => {
                                      const newItems = [...deliverForm.items];
                                      const idx = newItems.findIndex(i => i.productId === item.productId);
                                      if (idx >= 0) newItems[idx].receivedQty = val || 0;
                                      setDeliverForm({ ...deliverForm, items: newItems });
                                    }}/>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                  
                  <div className="space-y-3 bg-[var(--card)] p-5 rounded-2xl border border-[var(--border)] shadow-sm">
                    <Label className="text-base font-bold text-[var(--text-main)]">Notas u Observaciones (Opcional)</Label>
                    <textarea 
                      className="w-full flex min-h-[100px] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-main)] ring-offset-background placeholder:text-[var(--text-sec)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 transition-all resize-none"
                      placeholder="Ej. El cliente rechazó 1 producto porque la caja estaba húmeda..." 
                      value={deliverForm.notes || ''} 
                      onChange={e => setDeliverForm({ ...deliverForm, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Evidence & Signatures */}
              <div className="w-full md:w-[420px] flex flex-col bg-[var(--card)] relative z-20 md:shadow-[-10px_0_30px_-15px_rgba(0,0,0,0.1)]">
                <div className="p-6 md:p-8 flex-none md:flex-1 overflow-visible md:overflow-y-auto space-y-8 scrollbar-thin">
                  {selectedNote.requiresTransport && (
                    <div className="space-y-8">
                      <div className="space-y-3">
                        <Label className="text-xs font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Nombre del Receptor *
                        </Label>
                        <Input 
                          placeholder="Nombre o DPI de quien recibe..." 
                          value={deliverForm.clientSignedBy || ''} 
                          onChange={e => setDeliverForm({...deliverForm, clientSignedBy: e.target.value})}
                          className="h-12 border-[var(--border)] bg-[var(--bg)] focus-visible:ring-emerald-500 text-base rounded-xl font-medium"
                        />
                      </div>

                      <div className="space-y-3">
                        <Label className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider">Firma Digital</Label>
                        <SignaturePad 
                          onSignatureChange={(sig) => setDeliverForm({...deliverForm, clientSignature: sig || undefined})} 
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <Label className="text-xs font-bold text-[var(--text-sec)] uppercase tracking-wider">Evidencias Fotográficas</Label>
                    
                    {(deliverForm.proofPhotos?.length || 0) > 0 && (
                      <div className="grid grid-cols-2 gap-2 mb-3">
                        {deliverForm.proofPhotos?.map((photo, index) => (
                          <div key={index} className="relative rounded-xl overflow-hidden border border-[var(--border)] shadow-sm group">
                            <img src={photo} alt={`Evidencia ${index + 1}`} className="w-full h-24 object-cover" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                              <Button 
                                size="sm" 
                                variant="destructive" 
                                className="rounded-full px-3 py-1 h-auto text-xs font-bold shadow-lg"
                                onClick={() => handleRemovePhoto(index)}
                              >
                                <Trash2 size={14} className="mr-1"/> Eliminar
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {(!deliverForm.proofPhotos || deliverForm.proofPhotos.length < 5) && (
                      <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-[var(--border)] rounded-2xl cursor-pointer hover:bg-[var(--bg)] transition-all group hover:border-emerald-500/50">
                        <div className="flex flex-col items-center justify-center pt-5 pb-6 text-[var(--text-sec)] group-hover:text-emerald-500 transition-colors">
                          <div className="p-3 bg-[var(--bg)] rounded-full mb-2 group-hover:bg-emerald-500/10 transition-colors shadow-sm">
                            <Camera className="w-6 h-6" />
                          </div>
                          <p className="text-sm font-bold">Agregar Foto</p>
                          <p className="text-xs mt-1 opacity-70">Hasta 5 fotos</p>
                        </div>
                        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoCapture} />
                      </label>
                    )}
                  </div>
                </div>
                
                <div className="p-6 md:p-8 border-t border-[var(--border)] bg-[var(--bg)]/50 flex flex-col gap-3 backdrop-blur-md">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setReportPaymentNote(selectedNote);
                      setReportPaymentModalOpen(true);
                    }}
                    className="w-full h-11 font-bold text-indigo-600 border-indigo-500/40 hover:bg-indigo-500/10 rounded-xl gap-2"
                  >
                    <Banknote size={18} /> Registrar Pago Reportado en Campo
                  </Button>
                  <Button 
                    onClick={handleDeliverSubmit} 
                    disabled={delivering} 
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold h-14 text-lg shadow-lg shadow-emerald-900/20 transition-all active:scale-[0.98] rounded-xl"
                  >
                    {delivering ? (
                      <span className="flex items-center gap-2">
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"/> Procesando...
                      </span>
                    ) : (
                      <span className="flex items-center gap-2"><CheckCircle2 size={22}/> Confirmar Entrega</span>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => confirmExit(() => setDeliverModalOpen(false))}
                    className="w-full h-12 text-[var(--text-sec)] hover:text-[var(--text-main)] hover:bg-[var(--border)]/50 rounded-xl font-semibold"
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL ASIGNAR TRANSPORTE */}
      <Dialog open={assignModalOpen} onOpenChange={(o) => o ? setAssignModalOpen(true) : confirmExit(() => setAssignModalOpen(false))}>
        <DialogContent className="max-w-md sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600"><TruckIcon /> Asignar Transporte</DialogTitle>
            <DialogDescription>
              {selectedNote && `Albarán ${selectedNote.number} - Destino: ${selectedNote.type === 'CLIENTE' ? selectedNote.customer?.name || 'Consumidor Final' : selectedNote.toBranch?.name}`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Vehículo</Label>
              <Select 
                value={assignForm.vehicleId ? String(assignForm.vehicleId) : 'none'} 
                onValueChange={v => setAssignForm({
                  ...assignForm, 
                  vehicleId: v === 'none' ? undefined : Number(v)
                })}
              >
                <SelectTrigger><SelectValue placeholder="Seleccione vehículo..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin vehículo</SelectItem>
                  {vehicles.map(v => (
                    <SelectItem key={v.id} value={String(v.id)}>
                      {v.plate} {v.nickname ? `- ${v.nickname}` : ""} - {v.brand} {v.model}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 flex flex-col">
              <Label>Fecha Programada (Opcional)</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant={"outline"}
                    className={`justify-start text-left font-normal ${!assignForm.scheduledAt ? "text-muted-foreground" : ""}`}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {assignForm.scheduledAt ? format(new Date(assignForm.scheduledAt + 'T12:00:00'), "dd/MM/yyyy") : <span>dd/mm/aaaa</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={assignForm.scheduledAt ? new Date(assignForm.scheduledAt + 'T12:00:00') : undefined}
                    onSelect={(date) => {
                      if (date) {
                        const dateString = date.toLocaleDateString('en-CA');
                        setAssignForm({...assignForm, scheduledAt: dateString});
                      } else {
                        setAssignForm({...assignForm, scheduledAt: undefined});
                      }
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmExit(() => setAssignModalOpen(false))}>Cancelar</Button>
            <Button onClick={handleAssignSubmit} disabled={assigning} className="bg-amber-600 text-white hover:bg-amber-700">{assigning ? 'Asignando...' : 'Asignar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL CERRAR CON OBSERVACIÓN */}
      <Dialog open={closeObservationModalOpen} onOpenChange={(o) => o ? setCloseObservationModalOpen(true) : confirmExit(() => setCloseObservationModalOpen(false))}>
        <DialogContent className="max-w-md sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-600">
              <CheckCircle2 /> Cerrar con Observación
            </DialogTitle>
            <DialogDescription>
              {closingNote && `Albarán ${closingNote.number} tiene diferencias. Ingresa una nota para cerrarlo.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Observación *</Label>
              <textarea 
                className="w-full flex min-h-[80px] rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                placeholder="Ej. El cliente reportó que faltaban 2 piezas..."
                value={observationText}
                onChange={e => setObservationText(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmExit(() => { setCloseObservationModalOpen(false); setObservationText(''); setClosingNote(null); })}>Cancelar</Button>
            <Button onClick={handleCloseWithObservation} disabled={closing || !observationText.trim()} className="bg-emerald-600 text-white hover:bg-emerald-700">
              {closing ? 'Cerrando...' : 'Cerrar Albarán'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL RE-EMITIR ALBARÁN */}
      <Dialog open={duplicateModalOpen} onOpenChange={setDuplicateModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-blue-600">
              <Copy size={18} /> Re-emitir Albarán
            </DialogTitle>
            <DialogDescription>
              ¿Deseas generar un nuevo Albarán con los mismos productos para re-enviarlo?
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 text-sm text-[var(--text-main)]">
            Se creará un nuevo albarán en estado <b>EMITIDO</b> con el mismo cliente, dirección y productos, listo para ser asignado a una nueva ruta. El albarán actual ({noteToDuplicate && (noteToDuplicate as any).number}) se mantendrá como parte del historial.
          </div>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => { setDuplicateModalOpen(false); setNoteToDuplicate(null); }}>Cancelar</Button>
            <Button onClick={confirmDuplicate} disabled={duplicating} className="bg-blue-600 text-white hover:bg-blue-700">
              {duplicating ? 'Re-emitiendo...' : 'Generar Albarán'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReportPaymentDialog
        open={reportPaymentModalOpen}
        onOpenChange={setReportPaymentModalOpen}
        note={reportPaymentNote}
        onSuccess={async () => {
          await fetchNotes();
          await fetchPendingReportedCount();
          if (selectedNote && reportPaymentNote && selectedNote.id === reportPaymentNote.id) {
            try {
              const refreshed = await deliveryNotesService.getDeliveryNoteDetail(selectedNote.id);
              setSelectedNote(refreshed);
            } catch {
              // ignore
            }
          }
        }}
      />

      {canReviewPayments && (
        <ReportedPaymentsReviewDialog
          open={reviewPaymentsOpen}
          onOpenChange={setReviewPaymentsOpen}
          onReviewed={async () => {
            await fetchNotes();
            await fetchStats();
            await fetchPendingReportedCount();
            if (selectedNote && detailModalOpen) {
              try {
                const refreshed = await deliveryNotesService.getDeliveryNoteDetail(selectedNote.id);
                setSelectedNote(refreshed);
              } catch {
                // ignore
              }
            }
          }}
        />
      )}

      <UnsavedChangesDialog open={exitDialogOpen} onConfirm={confirmDiscard} onCancel={cancelDiscard} />
    </div>
  );
}
