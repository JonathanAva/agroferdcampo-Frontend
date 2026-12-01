import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Banknote,
  User,
  FileText,
  Loader2,
  ShieldCheck,
  RefreshCcw,
} from 'lucide-react';
import {
  deliveryNotesService,
  ReportedDeliveryPayment,
  ReportedPaymentStatus,
} from '../../services/delivery-notes.service';
import { cashRegistersService } from '../../services/cash-registers.service';
import { CashRegister } from '../../services/cash-shifts.service';
import { toast } from 'sonner';

interface ReportedPaymentsReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReviewed: () => void | Promise<void>;
}

export function ReportedPaymentsReviewDialog({
  open,
  onOpenChange,
  onReviewed,
}: ReportedPaymentsReviewDialogProps) {
  const [statusFilter, setStatusFilter] = useState<'PENDIENTE_VALIDACION' | 'APROBADO' | 'RECHAZADO' | 'ALL'>('PENDIENTE_VALIDACION');
  const [payments, setPayments] = useState<ReportedDeliveryPayment[]>([]);
  const [loading, setLoading] = useState(false);
  const [cashRegisters, setCashRegisters] = useState<CashRegister[]>([]);

  // Sub-modal de aprobar o rechazar
  const [actionMode, setActionMode] = useState<'approve' | 'reject' | null>(null);
  const [activePayment, setActivePayment] = useState<ReportedDeliveryPayment | null>(null);
  const [selectedCashRegisterId, setSelectedCashRegisterId] = useState<string>('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [list, regs] = await Promise.all([
        deliveryNotesService.getReportedPayments(
          statusFilter === 'ALL' ? undefined : (statusFilter as ReportedPaymentStatus),
        ),
        cashRegistersService.findAll().catch(() => [] as CashRegister[]),
      ]);
      setPayments(Array.isArray(list) ? list : []);
      const activeRegs = regs.filter((r) => r.isActive);
      setCashRegisters(activeRegs);
      if (activeRegs.length === 1 && !selectedCashRegisterId) {
        setSelectedCashRegisterId(String(activeRegs[0].id));
      }
    } catch (err: any) {
      toast.error(err?.message || 'No se pudieron cargar los pagos reportados');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, statusFilter]);

  const handleOpenAction = (mode: 'approve' | 'reject', payment: ReportedDeliveryPayment) => {
    setActionMode(mode);
    setActivePayment(payment);
    setReviewNotes('');
    if (cashRegisters.length === 1) {
      setSelectedCashRegisterId(String(cashRegisters[0].id));
    }
  };

  const handleConfirmAction = async () => {
    if (!activePayment || !actionMode) return;
    if (actionMode === 'reject' && reviewNotes.trim().length < 3) {
      toast.error('Indica el motivo del rechazo (mínimo 3 caracteres)');
      return;
    }

    setProcessing(true);
    try {
      if (actionMode === 'approve') {
        await deliveryNotesService.approveReportedPayment(activePayment.id, {
          cashRegisterId: selectedCashRegisterId ? Number(selectedCashRegisterId) : undefined,
          reviewNotes: reviewNotes.trim() || undefined,
        });
        toast.success('Pago validado y registrado oficialmente', {
          description: 'Se actualizaron los saldos oficiales correspondientes.',
        });
      } else {
        await deliveryNotesService.rejectReportedPayment(activePayment.id, {
          reviewNotes: reviewNotes.trim(),
        });
        toast.success('Pago reportado rechazado', {
          description: 'No se afectó ningún saldo oficial.',
        });
      }
      setActionMode(null);
      setActivePayment(null);
      await loadData();
      await onReviewed();
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo procesar la validación');
    } finally {
      setProcessing(false);
    }
  };

  const getStatusBadge = (status: ReportedPaymentStatus) => {
    if (status === 'PENDIENTE_VALIDACION') {
      return (
        <Badge className="bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 font-bold text-[10px]">
          PENDIENTE DE VALIDACIÓN
        </Badge>
      );
    }
    if (status === 'APROBADO') {
      return (
        <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold text-[10px]">
          APROBADO / OFICIAL
        </Badge>
      );
    }
    return (
      <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-bold text-[10px]">
        RECHAZADO
      </Badge>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[95vw] max-w-5xl sm:max-w-5xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]"
        style={{ maxWidth: '1100px', width: '95vw' }}
      >
        <DialogHeader className="p-5 border-b border-[var(--border)] bg-[var(--bg)]/50">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <ShieldCheck size={22} />
              </div>
              <div>
                <DialogTitle className="text-lg font-black">
                  Validación de Pagos Reportados en Campo
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Solo personal autorizado puede aprobar un pago reportado y convertirlo en movimiento oficial de Caja / CxC.
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
                <SelectTrigger className="w-52 h-8 text-xs bg-[var(--card)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PENDIENTE_VALIDACION">Pendientes de validación</SelectItem>
                  <SelectItem value="APROBADO">Aprobados (Oficiales)</SelectItem>
                  <SelectItem value="RECHAZADO">Rechazados</SelectItem>
                  <SelectItem value="ALL">Todos</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={loadData} disabled={loading} className="h-8">
                <RefreshCcw size={14} className={loading ? 'animate-spin' : ''} />
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-[var(--text-sec)]">
              <Loader2 size={28} className="animate-spin text-[var(--primary)]" />
              <p className="text-sm font-medium">Cargando pagos reportados...</p>
            </div>
          ) : payments.length === 0 ? (
            <div className="py-16 text-center text-[var(--text-sec)]">
              <Banknote size={36} className="mx-auto mb-2 opacity-30" />
              <p className="text-sm font-semibold">No hay pagos reportados en este estado.</p>
            </div>
          ) : (
            payments.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-base text-emerald-600 dark:text-emerald-400">
                      ${Number(p.amount).toFixed(2)}
                    </span>
                    <Badge variant="outline" className="text-[10px] font-bold">
                      {p.paymentMethod}
                    </Badge>
                    {getStatusBadge(p.status)}
                    <span className="text-xs font-bold text-[var(--primary)]">
                      Albarán {p.deliveryNote?.number || `#${p.deliveryNoteId}`}
                    </span>
                    {p.saleId && (
                      <span className="text-xs text-[var(--text-sec)] flex items-center gap-1">
                        <FileText size={11} />
                        {p.sale?.dteResponse?.numeroControl || `Venta #${p.saleId}`}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-sec)]">
                    <span>
                      <strong className="text-[var(--text-main)]">Cliente:</strong>{' '}
                      {p.customer?.name || 'Consumidor Final'}
                    </span>
                    <span className="flex items-center gap-1">
                      <User size={11} />
                      <strong className="text-[var(--text-main)]">Reportó:</strong>{' '}
                      {p.reportedBy?.fullName || `Usuario #${p.reportedByUserId}`}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={11} />
                      {new Date(p.reportedAt).toLocaleString('es-SV')}
                    </span>
                    {p.reference && (
                      <span>
                        <strong className="text-[var(--text-main)]">Ref:</strong> {p.reference}
                      </span>
                    )}
                  </div>

                  {p.notes && (
                    <p className="text-xs text-[var(--text-main)] bg-[var(--card)] px-2.5 py-1.5 rounded-lg border border-[var(--border)]">
                      <strong>Observaciones:</strong> {p.notes}
                    </p>
                  )}

                  {p.reviewedBy && (
                    <p className="text-[11px] text-[var(--text-sec)]">
                      Revisado por <strong>{p.reviewedBy.fullName}</strong> el{' '}
                      {p.reviewedAt ? new Date(p.reviewedAt).toLocaleString('es-SV') : ''}
                      {p.reviewNotes ? ` — “${p.reviewNotes}”` : ''}
                    </p>
                  )}
                </div>

                {p.status === 'PENDIENTE_VALIDACION' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenAction('reject', p)}
                      className="text-rose-600 border-rose-500/30 hover:bg-rose-500/10 font-bold text-xs gap-1"
                    >
                      <XCircle size={14} /> Rechazar
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleOpenAction('approve', p)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1"
                    >
                      <CheckCircle2 size={14} /> Aprobar y Registrar Oficial
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}

          {/* Panel inline de confirmación al aprobar/rechazar */}
          {actionMode && activePayment && (
            <div className="mt-4 p-4 rounded-xl border-2 border-[var(--primary)] bg-[var(--card)] space-y-3 shadow-lg">
              <div className="flex items-center justify-between">
                <h4 className="font-black text-sm flex items-center gap-2">
                  {actionMode === 'approve' ? (
                    <>
                      <CheckCircle2 size={16} className="text-emerald-600" />
                      Confirmar aprobación oficial — ${Number(activePayment.amount).toFixed(2)} ({activePayment.paymentMethod})
                    </>
                  ) : (
                    <>
                      <XCircle size={16} className="text-rose-600" />
                      Rechazar pago reportado — ${Number(activePayment.amount).toFixed(2)}
                    </>
                  )}
                </h4>
              </div>

              {actionMode === 'approve' && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">
                    Caja de ingreso oficial {cashRegisters.length > 0 ? '(Opcional si tienes turno abierto)' : ''}
                  </Label>
                  <Select value={selectedCashRegisterId} onValueChange={setSelectedCashRegisterId}>
                    <SelectTrigger className="bg-[var(--bg)]">
                      <SelectValue placeholder="Usar caja de mi turno actual / Caja General" />
                    </SelectTrigger>
                    <SelectContent>
                      {cashRegisters.map((r) => (
                        <SelectItem key={r.id} value={String(r.id)}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  {actionMode === 'approve' ? 'Nota de validación (Opcional)' : 'Motivo del rechazo *'}
                </Label>
                <Textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder={
                    actionMode === 'approve'
                      ? 'Ej. Efectivo recibido y verificado en oficina'
                      : 'Explica por qué se rechaza este reporte...'
                  }
                  className="bg-[var(--bg)] resize-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={processing}
                  onClick={() => {
                    setActionMode(null);
                    setActivePayment(null);
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={processing}
                  onClick={handleConfirmAction}
                  className={
                    actionMode === 'approve'
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5'
                      : 'bg-rose-600 hover:bg-rose-700 text-white font-bold gap-1.5'
                  }
                >
                  {processing && <Loader2 size={14} className="animate-spin" />}
                  {actionMode === 'approve' ? 'Convertir en Pago Oficial' : 'Confirmar Rechazo'}
                </Button>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/40">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
