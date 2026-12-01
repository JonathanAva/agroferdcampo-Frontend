import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { AlertTriangle, Banknote, Clock, FileText, Loader2, User } from 'lucide-react';
import { deliveryNotesService } from '../../services/delivery-notes.service';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';

interface ReportPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  note: any | null;
  onSuccess: () => void | Promise<void>;
}

const PAYMENT_METHODS = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'TRANSFERENCIA', label: 'Transferencia Bancaria' },
  { value: 'TARJETA', label: 'Tarjeta' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'OTRO', label: 'Otro' },
];

export function ReportPaymentDialog({
  open,
  onOpenChange,
  note,
  onSuccess,
}: ReportPaymentDialogProps) {
  const { user } = useAuth();
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('EFECTIVO');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && note) {
      const creditRemaining = note.sale?.creditSale
        ? Number(note.sale.creditSale.remainingAmount || 0)
        : 0;
      const saleTotal = note.sale ? Number(note.sale.totalAmount || 0) : 0;
      const suggested = creditRemaining > 0 ? creditRemaining : saleTotal > 0 ? saleTotal : 0;
      setAmount(suggested > 0 ? suggested.toFixed(2) : '');
      setPaymentMethod('EFECTIVO');
      setReference('');
      setNotes('');
    }
  }, [open, note]);

  if (!note) return null;

  const invoiceLabel = note.sale?.dteResponse?.numeroControl
    ? `${note.sale.dteResponse.numeroControl} (Venta #${note.sale.id})`
    : note.saleId
      ? `Venta #${note.saleId}`
      : 'Sin factura asociada';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      toast.error('Ingresa un monto válido mayor a $0.00');
      return;
    }

    setSubmitting(true);
    try {
      await deliveryNotesService.reportPayment(note.id, {
        amount: numericAmount,
        paymentMethod,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success('Pago reportado para validación', {
        description: 'Se notificó a administración. Los saldos oficiales no se modifican hasta su aprobación.',
      });
      onOpenChange(false);
      await onSuccess();
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo reportar el pago');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Banknote size={20} className="text-indigo-600" />
            Registrar Pago Reportado en Campo
          </DialogTitle>
          <DialogDescription>
            Registra el cobro recibido en campo para su revisión y aprobación por administración.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 flex items-start gap-2.5 text-xs text-indigo-700 dark:text-indigo-300">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <p>
              Este registro quedará como <strong>PAGO REPORTADO / PENDIENTE DE VALIDACIÓN</strong>. No afecta
              saldos oficiales de Caja, Finanzas ni Cuentas por Cobrar hasta que personal autorizado lo apruebe.
            </p>
          </div>

          {/* Resumen de contexto */}
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">Albarán</span>
              <span className="font-black text-[var(--primary)]">{note.number || `#${note.id}`}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">Cliente</span>
              <span className="font-bold truncate block">
                {note.customer?.name || note.toBranch?.name || 'Consumidor Final'}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] flex items-center gap-1">
                <FileText size={11} /> Factura / Venta
              </span>
              <span className="font-semibold">{invoiceLabel}</span>
              {note.sale?.creditSale && Number(note.sale.creditSale.remainingAmount) > 0 && (
                <span className="ml-2 text-amber-600 dark:text-amber-400 font-bold">
                  (Saldo actual: ${Number(note.sale.creditSale.remainingAmount).toFixed(2)})
                </span>
              )}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] flex items-center gap-1">
                <User size={11} /> Empleado que reporta
              </span>
              <span className="font-semibold">{user?.name || (user as any)?.fullName || 'Usuario actual'}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] flex items-center gap-1">
                <Clock size={11} /> Fecha y hora
              </span>
              <span className="font-semibold">{new Date().toLocaleString('es-SV')}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="rp-amount" className="text-xs font-bold">
                Monto cobrado ($) *
              </Label>
              <Input
                id="rp-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="bg-[var(--bg)] font-bold text-base"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Método de pago *</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger className="bg-[var(--bg)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rp-ref" className="text-xs font-bold">
              Referencia / N° de comprobante (Opcional)
            </Label>
            <Input
              id="rp-ref"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ej. Transferencia #12345 o recibo manual"
              className="bg-[var(--bg)]"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rp-notes" className="text-xs font-bold">
              Observaciones
            </Label>
            <Textarea
              id="rp-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalles del cobro, quién entregó el dinero, si es abono parcial, etc."
              className="bg-[var(--bg)] resize-none"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-1.5"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Banknote size={15} />}
              Reportar Pago
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
