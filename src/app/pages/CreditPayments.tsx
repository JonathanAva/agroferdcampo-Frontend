import React, { useState, useEffect } from 'react';
import { ArrowLeft, History, Banknote, CreditCard, Smartphone, Package, Ban, Printer, FileText, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VoidRecordDialog } from '../components/common/VoidRecordDialog';
import { PaymentInvoiceDetailDialog } from '../components/credit/PaymentInvoiceDetailDialog';
import { printPaymentVoucher, isCreditTotalPayment } from '../utils/printPaymentVoucher';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';

import { creditService, CreditPayment } from '../services/credit.service';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { SmartFilter, FilterConfig } from '../components/ui/smart-filter';
import { cn } from '../components/ui/utils';
import { PaginationBar } from '../components/ui/pagination';

const paymentsFilters: FilterConfig[] = [
  { id: 'search', label: 'Buscar cliente...', type: 'text', placeholder: 'Nombre del cliente...' },
  { id: 'paymentMethod', label: 'Método', type: 'category', options: [
    { label: 'Efectivo', value: 'EFECTIVO' },
    { label: 'Tarjeta', value: 'TARJETA' },
    { label: 'Transferencia', value: 'TRANSFERENCIA' },
  ]},
  { id: 'date', label: 'Fecha Específica', type: 'date_range' },
];

const METHOD_STYLE: Record<string, { icon: React.ReactNode; className: string }> = {
  EFECTIVO: { icon: <Banknote size={13} />, className: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30' },
  TARJETA: { icon: <CreditCard size={13} />, className: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/30' },
  TRANSFERENCIA: { icon: <Smartphone size={13} />, className: 'bg-sky-500/10 text-sky-600 border-sky-500/30' },
};

function PaymentMethodBadge({ method }: { method: string }) {
  const style = METHOD_STYLE[method] || { icon: null, className: 'bg-[var(--bg)] text-[var(--text-sec)] border-[var(--border)]' };
  return (
    <Badge variant="outline" className={cn('gap-1.5 font-bold uppercase text-[10px]', style.className)}>
      {style.icon} {method}
    </Badge>
  );
}

export function CreditPayments() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const searchFilter = searchParams.get('search') || '';
  const methodFilter = searchParams.get('paymentMethod') || 'all';
  const dateFilter = searchParams.get('date') || '';

  const [payments, setPayments] = useState<CreditPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [totalCollected, setTotalCollected] = useState(0);

  // Anulación de abonos: solo propietario, administrador y supervisor (el servidor también lo valida)
  const { user } = useAuth();
  const canVoid = !!user?.roleId && user.roleId <= 3;
  const [voidingPayment, setVoidingPayment] = useState<CreditPayment | null>(null);
  const [selectedPaymentDetail, setSelectedPaymentDetail] = useState<CreditPayment | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPayments();
    }, 300);
    return () => clearTimeout(timer);
  }, [pagination.page, searchFilter, methodFilter, dateFilter]);

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const filters: any = { page: pagination.page, limit: pagination.limit };
      if (searchFilter) filters.search = searchFilter;
      if (methodFilter !== 'all') filters.paymentMethod = methodFilter;
      if (dateFilter) { filters.startDate = dateFilter; filters.endDate = dateFilter; }

      const res = await creditService.getAllPayments(filters);
      setPayments(res.data || []);
      setPagination({
        page: res.page || 1,
        limit: res.limit || 20,
        total: res.total || 0,
        totalPages: res.totalPages || 1,
      });
      setTotalCollected((res.data || []).filter((p) => p.status !== 'ANULADO').reduce((sum, p) => sum + Number(p.amount), 0));
    } catch (e) {
      toast.error('Error al cargar el historial de pagos');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            onClick={() => navigate('/credit')}
            className="w-10 h-10 p-0 rounded-full hover:bg-[var(--primary)] hover:text-white transition-colors text-[var(--text-sec)]"
          >
            <ArrowLeft size={20} />
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-[var(--text-main)] flex items-center gap-2">
              <History size={26} className="text-[var(--primary)]" /> Historial de Pagos
            </h1>
            <p className="text-[var(--text-sec)]">Todos los abonos recibidos a cuentas por cobrar: quién pagó, cuándo y con qué método.</p>
          </div>
        </div>
        <div className="text-right bg-[var(--card)] border border-[var(--border)] rounded-xl px-5 py-2.5">
          <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-widest">Cobrado en esta página</p>
          <p className="text-2xl font-black text-emerald-600">${totalCollected.toFixed(4)}</p>
        </div>
      </div>

      <div className="bg-[var(--card)] p-4 rounded-xl border border-[var(--border)] shadow-sm">
        <SmartFilter config={paymentsFilters} />
      </div>

      <div className="rounded-xl border overflow-hidden shadow-sm bg-[var(--card)] border-[var(--border)] flex-1 flex flex-col min-h-0">
        <div className="overflow-x-auto flex-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha de Pago</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Factura / Doc.</TableHead>
                <TableHead>Método</TableHead>
                <TableHead>Responsable</TableHead>
                <TableHead className="text-right">Monto</TableHead>
                <TableHead className="text-center w-40">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-[var(--text-sec)] animate-pulse">
                    Cargando pagos...
                  </TableCell>
                </TableRow>
              ) : payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-[var(--text-sec)] font-medium">
                    <div className="flex flex-col items-center gap-2">
                      <Package size={28} className="opacity-30" />
                      No se encontraron pagos con estos filtros
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                payments.map(p => {
                  const voided = p.status === 'ANULADO';
                  const isTotal = isCreditTotalPayment(p as any);
                  const docLabel = p.creditSale?.sale?.dteResponse?.numeroControl
                    || (p.creditSale?.saleId ? `Venta #${p.creditSale.saleId}` : (p.creditSale?.id ? `Crédito #${p.creditSale.id}` : 'Cuenta corriente'));

                  return (
                  <TableRow key={p.id} className={cn("hover:bg-[var(--bg)]/30", voided && "opacity-60")}>
                    <TableCell className="text-sm">
                      <span className="font-medium text-[var(--text-main)] block">
                        {new Date(p.createdAt).toLocaleDateString('es-SV')}
                      </span>
                      <span className="text-[10px] text-[var(--text-sec)] block">
                        {new Date(p.createdAt).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </TableCell>
                    <TableCell className="font-bold text-[var(--text-main)]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {voided && <Badge variant="destructive" className="text-[10px]">ANULADO</Badge>}
                        <Badge
                          variant="outline"
                          className={
                            isTotal
                              ? "text-[9px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : "text-[9px] font-black bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30"
                          }
                        >
                          {isTotal ? 'PAGO TOTAL' : 'ABONO'}
                        </Badge>
                        <span>{p.customer?.name || '—'}</span>
                      </div>
                      {voided && (
                        <span className="block text-[11px] font-normal text-rose-600 mt-0.5">
                          Anulado por {p.voidedBy?.fullName || 'usuario'}
                          {p.voidedAt ? ` el ${new Date(p.voidedAt).toLocaleString('es-SV')}` : ''}
                          {p.voidReason ? ` · ${p.voidReason}` : ''}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      <button
                        type="button"
                        onClick={() => setSelectedPaymentDetail(p)}
                        className="text-left group flex flex-col gap-0.5 hover:opacity-80 cursor-pointer"
                        title="Ver desglose completo de la factura asociada"
                      >
                        <span className="font-bold text-[var(--primary)] group-hover:underline flex items-center gap-1">
                          <FileText size={13} className="shrink-0 text-[var(--primary)]" />
                          {docLabel}
                        </span>
                        {(p as any).balanceAfter != null ? (
                          <span className="text-[10px] text-[var(--text-sec)]">
                            {isTotal
                              ? 'Pagada en su totalidad ($0.00)'
                              : `Pendiente tras pago: $${Number((p as any).balanceAfter).toFixed(2)}`}
                          </span>
                        ) : p.creditSale?.status ? (
                          <span className="text-[10px] text-[var(--text-sec)]">
                            Estado: <strong className="uppercase">{p.creditSale.status}</strong>
                          </span>
                        ) : null}
                      </button>
                    </TableCell>
                    <TableCell>
                      <PaymentMethodBadge method={p.paymentMethod} />
                    </TableCell>
                    <TableCell className="text-sm text-[var(--text-sec)]">
                      {p.user?.fullName || 'Sistema'}
                    </TableCell>
                    <TableCell className={cn("text-right font-black", voided ? "line-through text-[var(--text-sec)]" : "text-emerald-600")}>
                      ${Number(p.amount).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => printPaymentVoucher(p)}
                          className="h-8 px-2 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10 cursor-pointer"
                          title="Reimprimir comprobante de abono"
                        >
                          <Printer size={14} className="mr-1" />
                          <span className="text-xs font-bold">Recibo</span>
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedPaymentDetail(p)}
                          className="h-8 px-2 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-500/10 cursor-pointer"
                          title="Ver factura asociada y desglose"
                        >
                          <ExternalLink size={14} className="mr-1" />
                          <span className="text-xs font-bold">Factura</span>
                        </Button>

                        {canVoid && !voided && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setVoidingPayment(p)}
                            className="h-8 px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 cursor-pointer"
                            title="Anular abono"
                          >
                            <Ban size={14} />
                          </Button>
                        )}
                      </div>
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
          itemName="registros"
          onPageChange={(newPage) =>
            setPagination((p) => ({ ...p, page: newPage }))
          }
        />
      </div>

      <VoidRecordDialog
        open={!!voidingPayment}
        onOpenChange={(open) => !open && setVoidingPayment(null)}
        title="Anular abono"
        summary={voidingPayment && (
          <div className="space-y-0.5">
            <p className="font-bold">{voidingPayment.customer?.name || 'Cliente'}</p>
            <p className="text-xs text-[var(--text-sec)]">
              {new Date(voidingPayment.createdAt).toLocaleString('es-SV')} · {voidingPayment.paymentMethod}
              {voidingPayment.creditSale?.saleId ? ` · Venta #${voidingPayment.creditSale.saleId}` : ''}
            </p>
            <p className="font-black text-emerald-600">${Number(voidingPayment.amount).toFixed(2)}</p>
          </div>
        )}
        consequence="El monto volverá al saldo pendiente del cliente y su movimiento de caja quedará anulado. Luego puedes registrar el abono correcto."
        onConfirm={async (reason) => {
          await creditService.voidPayment(voidingPayment!.id, reason);
          toast.success('Abono anulado');
          fetchPayments();
        }}
      />

      <PaymentInvoiceDetailDialog
        payment={selectedPaymentDetail}
        allPayments={payments}
        open={!!selectedPaymentDetail}
        onOpenChange={(open) => !open && setSelectedPaymentDetail(null)}
        onOpenInvoiceSaleId={(saleId: number) => {
          setSelectedPaymentDetail(null);
          navigate(`/sales?openSaleId=${saleId}`);
        }}
      />
    </div>
  );
}
