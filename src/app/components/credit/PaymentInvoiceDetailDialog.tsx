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
import { Badge } from '../ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { CreditPayment } from '../../services/credit.service';
import { printPaymentVoucher, isCreditTotalPayment } from '../../utils/printPaymentVoucher';
import { getSaleDetail, SaleResponse, fetchDtePdfBlob } from '../../services/sales.service';
import { printSaleTicket } from '../../utils/printSaleTicket';
import {
  Printer,
  ExternalLink,
  FileText,
  Calendar,
  DollarSign,
  User,
  ShieldCheck,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Package,
  Hash,
  Building2,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';

interface PaymentInvoiceDetailDialogProps {
  payment: CreditPayment | null;
  allPayments?: CreditPayment[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenInvoiceSaleId?: (saleId: number) => void;
}

const STATUS_STYLE: Record<string, { label: string; className: string }> = {
  PAGADO: { label: 'PAGADA', className: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30' },
  PENDIENTE: { label: 'PENDIENTE', className: 'bg-amber-500/10 text-amber-600 border-amber-500/30' },
  VENCIDO: { label: 'VENCIDA', className: 'bg-rose-500/10 text-rose-600 border-rose-500/30' },
  ANULADO: { label: 'ANULADA', className: 'bg-zinc-500/10 text-zinc-500 border-zinc-500/30' },
  COMPLETADA: { label: 'COMPLETADA', className: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30' },
};

export function PaymentInvoiceDetailDialog({
  payment,
  allPayments = [],
  open,
  onOpenChange,
  onOpenInvoiceSaleId,
}: PaymentInvoiceDetailDialogProps) {
  const navigate = useNavigate();

  // Estados de vista
  const [viewMode, setViewMode] = useState<'payment' | 'invoice'>('payment');
  const [activeSaleId, setActiveSaleId] = useState<number | null>(null);
  const [saleDetail, setSaleDetail] = useState<SaleResponse | null>(null);
  const [loadingSale, setLoadingSale] = useState(false);
  const [printingTicket, setPrintingTicket] = useState(false);
  const [loadingPdf, setLoadingPdf] = useState(false);

  // Reset al cerrar o cambiar pago
  useEffect(() => {
    if (!open) {
      setViewMode('payment');
      setActiveSaleId(null);
      setSaleDetail(null);
    }
  }, [open]);

  if (!payment) return null;

  // Si fue un abono múltiple, buscar todas las facturas asociadas a este mismo lote/referencia
  const isMulti = payment.reference && payment.reference.startsWith('ABM-');
  const relatedMultiPayments = isMulti && allPayments.length > 0
    ? allPayments.filter(p => p.reference === payment.reference)
    : [payment];

  const cs = payment.creditSale;
  const sale = cs?.sale;

  const invoiceNumber = sale?.dteResponse?.numeroControl
    || (cs?.saleId ? `Venta #${cs.saleId}` : (cs?.id ? `Crédito #${cs.id}` : 'Cuenta manual'));

  const invoiceStatus = cs?.status || (sale?.status as string) || 'PENDIENTE';
  const statusConfig = STATUS_STYLE[invoiceStatus] || { label: invoiceStatus, className: 'bg-zinc-500/10 text-zinc-600' };

  // Abrir detalle completo de la factura
  const handleOpenSale = async (saleId: number) => {
    if (onOpenInvoiceSaleId) {
      onOpenInvoiceSaleId(saleId);
      return;
    }
    setActiveSaleId(saleId);
    setViewMode('invoice');
    setLoadingSale(true);
    try {
      const data = await getSaleDetail(saleId);
      setSaleDetail(data);
    } catch (e: any) {
      toast.error('No se pudo cargar la vista embebida, abriendo en Ventas...');
      console.error(e);
      onOpenChange(false);
      navigate(`/sales?openSaleId=${saleId}`);
    } finally {
      setLoadingSale(false);
    }
  };

  const handleBackToPayment = () => {
    setViewMode('payment');
    setActiveSaleId(null);
    setSaleDetail(null);
  };

  const handlePrintSaleTicket = async () => {
    if (!saleDetail) return;
    setPrintingTicket(true);
    try {
      await printSaleTicket(saleDetail, null);
    } catch (e) {
      toast.error('Error al imprimir ticket');
    } finally {
      setPrintingTicket(false);
    }
  };

  const handleViewDtePdf = async () => {
    if (!saleDetail) return;
    setLoadingPdf(true);
    const toastId = toast.loading('Abriendo PDF oficial del DTE...');
    try {
      const blob = await fetchDtePdfBlob(saleDetail.id, 'view');
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      toast.dismiss(toastId);
    } catch (e) {
      toast.dismiss(toastId);
      toast.error('No se pudo generar el PDF del DTE');
    } finally {
      setLoadingPdf(false);
    }
  };

  const handleGoToSalesHistory = (saleId?: number | null) => {
    onOpenChange(false);
    if (saleId) {
      navigate(`/sales?search=${saleId}&saleId=${saleId}`);
    } else {
      navigate('/sales');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl bg-[var(--card)] border-[var(--border)] text-[var(--text-main)] p-0 overflow-hidden max-h-[92vh] flex flex-col">
        {/* HEADER */}
        <DialogHeader className="p-6 border-b border-[var(--border)] bg-[var(--bg)]/40 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {viewMode === 'invoice' ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleBackToPayment}
                  className="size-10 p-0 rounded-xl hover:bg-[var(--primary)] hover:text-white transition-colors"
                  title="Volver al detalle del abono"
                >
                  <ArrowLeft size={20} />
                </Button>
              ) : (
                <div className="size-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <FileText size={22} />
                </div>
              )}
              <div>
                <DialogTitle className="text-xl font-black text-[var(--text-main)] flex items-center gap-2 flex-wrap">
                  {viewMode === 'invoice'
                    ? `Factura / Venta #${activeSaleId}`
                    : `${isCreditTotalPayment(payment as any) ? 'Pago Total de Factura' : 'Abono a Factura'} #${payment.id}`}
                </DialogTitle>
                <DialogDescription className="text-xs text-[var(--text-sec)] mt-0.5">
                  {viewMode === 'invoice'
                    ? 'Detalle de productos, valores fiscales e información de emisión'
                    : isCreditTotalPayment(payment as any)
                      ? 'Factura pagada en su totalidad (saldo liquidado a $0.00)'
                      : 'Movimiento de abono parcial aplicado a cuenta por cobrar'}
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {viewMode === 'invoice' && saleDetail && (
                <Badge variant="outline" className="font-bold text-xs uppercase px-2.5 py-1 text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                  {saleDetail.status}
                </Badge>
              )}
              {viewMode === 'payment' && (
                <Badge variant="outline" className={`font-black text-xs uppercase px-2.5 py-1 ${statusConfig.className}`}>
                  {statusConfig.label}
                </Badge>
              )}
            </div>
          </div>
        </DialogHeader>

        {/* CONTENIDO PRINCIPAL */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 custom-scrollbar">
          {viewMode === 'payment' ? (
            <>
              {/* Tarjeta resumen del abono */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">Cliente</span>
                  <p className="text-sm font-bold text-[var(--text-main)] truncate">{payment.customer?.name || '—'}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">Fecha de Pago</span>
                  <p className="text-xs font-semibold text-[var(--text-main)]">
                    {new Date(payment.createdAt).toLocaleString('es-SV')}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">Método de Pago</span>
                  <p className="text-xs font-semibold text-[var(--text-main)]">{payment.paymentMethod}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">
                    {isCreditTotalPayment(payment as any) ? 'Total Pagado' : 'Monto Abonado'}
                  </span>
                  <p className="text-base font-black text-emerald-600">${Number(payment.amount).toFixed(2)}</p>
                </div>
              </div>

              {/* Desglose de factura(s) asociada(s) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-sec)] flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-[var(--primary)]" />
                    {relatedMultiPayments.length > 1 ? 'Facturas aplicadas en este abono múltiple:' : 'Detalle de la Factura Asociada:'}
                  </h4>
                  {relatedMultiPayments.length > 1 && (
                    <Badge variant="secondary" className="text-[10px]">
                      {relatedMultiPayments.length} Facturas distribuidas
                    </Badge>
                  )}
                </div>

                <div className="space-y-2.5">
                  {relatedMultiPayments.map((p) => {
                    const pCs = p.creditSale;
                    const pSale = pCs?.sale;
                    const pNum = pSale?.dteResponse?.numeroControl
                      || (pCs?.saleId ? `Venta #${pCs.saleId}` : (pCs?.id ? `Crédito #${pCs.id}` : 'Factura'));
                    const pDate = pSale?.createdAt
                      ? new Date(pSale.createdAt).toLocaleDateString('es-SV')
                      : (pCs?.createdAt ? new Date(pCs.createdAt).toLocaleDateString('es-SV') : '—');
                    const pOrig = pCs?.originalAmount != null ? Number(pCs.originalAmount) : (pSale?.totalAmount != null ? Number(pSale.totalAmount) : null);
                    const pRem = pCs?.remainingAmount != null ? Number(pCs.remainingAmount) : null;
                    const pStatus = pCs?.status || (pSale?.status as string) || 'PENDIENTE';
                    const pStatusStyle = STATUS_STYLE[pStatus] || { label: pStatus, className: 'bg-zinc-500/10 text-zinc-600' };

                    return (
                      <div
                        key={p.id}
                        className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)]/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm text-[var(--text-main)]">{pNum}</span>
                            <Badge variant="outline" className={`text-[10px] font-bold ${pStatusStyle.className}`}>
                              {pStatusStyle.label}
                            </Badge>
                            {pSale?.dteResponse?.codigoGeneracion && (
                              <span className="text-[10px] font-mono text-[var(--text-sec)] hidden sm:inline truncate max-w-[140px]" title={pSale.dteResponse.codigoGeneracion}>
                                DTE: {pSale.dteResponse.codigoGeneracion.slice(0, 12)}...
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-sec)]">
                            <span><strong className="text-[var(--text-main)]">Fecha:</strong> {pDate}</span>
                            {pOrig != null && (
                              <span><strong className="text-[var(--text-main)]">Monto Original:</strong> ${pOrig.toFixed(2)}</span>
                            )}
                            <span>
                              <strong className="text-emerald-600">
                                {isCreditTotalPayment(p as any) ? 'Pago Total Aplicado:' : 'Abono Aplicado:'}
                              </strong>{' '}
                              ${Number(p.amount).toFixed(2)}
                            </span>
                            {pRem != null && (
                              <span><strong className="text-rose-600">Saldo Restante:</strong> ${pRem.toFixed(2)}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {pCs?.saleId && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenSale(pCs.saleId!)}
                              className="font-bold text-xs gap-1.5 hover:bg-[var(--primary)] hover:text-white"
                            >
                              <ExternalLink size={13} /> Abrir Factura
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Información de auditoría del pago */}
              <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/30 text-xs text-[var(--text-sec)] space-y-1">
                <div className="flex justify-between">
                  <span>Registrado por:</span>
                  <span className="font-semibold text-[var(--text-main)]">{payment.user?.fullName || 'Sistema'}</span>
                </div>
                {payment.reference && (
                  <div className="flex justify-between">
                    <span>Referencia:</span>
                    <span className="font-mono text-[var(--text-main)]">{payment.reference}</span>
                  </div>
                )}
                {payment.notes && (
                  <div className="flex justify-between">
                    <span>Notas:</span>
                    <span className="text-[var(--text-main)]">{payment.notes}</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* VISTA DE DETALLE COMPLETO DE LA FACTURA */
            <div className="space-y-6">
              {loadingSale ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3">
                  <Loader2 className="size-8 text-[var(--primary)] animate-spin" />
                  <p className="text-sm font-semibold text-[var(--text-sec)]">Cargando datos de la factura...</p>
                </div>
              ) : !saleDetail ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
                  <AlertCircle size={40} className="text-rose-500" />
                  <p className="text-base font-bold text-[var(--text-main)]">Factura no encontrada</p>
                  <p className="text-xs text-[var(--text-sec)]">
                    No se encontró información para la venta #{activeSaleId}.
                  </p>
                </div>
              ) : (
                <>
                  {/* ESTADO HACIENDA / CONTROL */}
                  <div className="flex flex-col sm:flex-row items-center justify-between p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 gap-2">
                    <div className="flex items-center gap-3">
                      <CheckCircle2
                        className={
                          saleDetail.dteResponse?.estado === 'PROCESADO'
                            ? 'text-emerald-500'
                            : 'text-[var(--text-sec)]'
                        }
                        size={24}
                      />
                      <div>
                        <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider">
                          Estado en Hacienda
                        </p>
                        <p className="text-sm font-black uppercase text-emerald-600">
                          {saleDetail.dteResponse?.estado || 'EMISIÓN DIRECTA / NO ENVIADO'}
                        </p>
                        {saleDetail.dteResponse?.codigoGeneracion && (
                          <p className="text-[11px] font-mono text-[var(--text-sec)] mt-0.5">
                            Cód. Generación: {saleDetail.dteResponse.codigoGeneracion}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-[var(--text-main)]">
                        {new Date(saleDetail.createdAt).toLocaleString('es-SV')}
                      </p>
                      <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider">
                        Fecha de Emisión
                      </p>
                    </div>
                  </div>

                  {/* IDENTIFICACIÓN Y CLIENTE */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* CONTROL */}
                    <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 space-y-3">
                      <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                        <Hash size={14} className="text-[var(--text-sec)]" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-[var(--text-sec)]">
                          Datos de Control
                        </h4>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[var(--text-sec)]">N° Venta:</span>
                          <span className="font-bold font-mono">#{saleDetail.id}</span>
                        </div>
                        {saleDetail.dteResponse?.numeroControl && (
                          <div className="flex justify-between">
                            <span className="text-[var(--text-sec)]">N° Control:</span>
                            <span className="font-mono font-bold text-[var(--primary)]">{saleDetail.dteResponse.numeroControl}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-[var(--text-sec)]">Método de Pago:</span>
                          <span className="font-bold uppercase">{saleDetail.paymentMethod}</span>
                        </div>
                        {saleDetail.user?.fullName && (
                          <div className="flex justify-between">
                            <span className="text-[var(--text-sec)]">Vendedor:</span>
                            <span className="font-semibold">{saleDetail.user.fullName}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* RECEPTOR */}
                    <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 space-y-3">
                      <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                        <User size={14} className="text-[var(--text-sec)]" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-[var(--text-sec)]">
                          Cliente / Receptor
                        </h4>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div>
                          <p className="font-bold text-sm text-[var(--text-main)]">
                            {saleDetail.customer?.name || 'Consumidor Final'}
                          </p>
                          {saleDetail.customer?.email && (
                            <p className="text-[var(--text-sec)] text-[11px]">{saleDetail.customer.email}</p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--border)] text-[11px]">
                          <div>
                            <span className="text-[var(--text-sec)] block">Documento:</span>
                            <span className="font-medium">
                              {saleDetail.customer?.nit || saleDetail.customer?.documentNumber || 'S/N'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-sec)] block">NRC:</span>
                            <span className="font-medium">{saleDetail.customer?.nrc || 'S/N'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* TABLA DE PRODUCTOS */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                      <Package size={14} className="text-[var(--text-sec)]" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-[var(--text-sec)]">
                        Detalle de Productos / Servicios
                      </h4>
                    </div>

                    <div className="rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--card)]">
                      <Table>
                        <TableHeader className="bg-[var(--bg)]/50">
                          <TableRow>
                            <TableHead className="w-16 text-[10px] font-black uppercase tracking-wider">Cant.</TableHead>
                            <TableHead className="text-[10px] font-black uppercase tracking-wider">Descripción</TableHead>
                            <TableHead className="text-right text-[10px] font-black uppercase tracking-wider">P. Unit</TableHead>
                            <TableHead className="text-right text-[10px] font-black uppercase tracking-wider">Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {saleDetail.items && saleDetail.items.length > 0 ? (
                            saleDetail.items.map((item) => (
                              <TableRow key={item.id} className="text-xs">
                                <TableCell className="font-bold">{item.quantity}</TableCell>
                                <TableCell>
                                  <p className="font-bold text-[var(--text-main)]">{item.customName || item.product?.name || 'Producto'}</p>
                                  {item.product?.internalCode && (
                                    <span className="text-[10px] text-[var(--text-sec)] font-mono">
                                      Cód: {item.product.internalCode}
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell className="text-right">${Number(item.unitPrice).toFixed(4)}</TableCell>
                                <TableCell className="text-right font-black text-amber-500">
                                  ${Number(item.totalPrice).toFixed(4)}
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center py-6 text-[var(--text-sec)]">
                                No hay productos en esta venta
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>

                      <div className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/50 flex justify-between items-center">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-sec)]">Total de la Factura:</span>
                        <span className="text-xl font-black text-amber-500">
                          ${Number(saleDetail.totalAmount).toFixed(4)}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <DialogFooter className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/40 flex flex-col sm:flex-row justify-between gap-2 shrink-0">
          {viewMode === 'invoice' ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleBackToPayment}
                className="font-bold gap-1.5"
              >
                <ArrowLeft size={15} /> Volver al Abono
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                {saleDetail?.dteResponse?.codigoGeneracion && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleViewDtePdf}
                    disabled={loadingPdf}
                    className="font-bold text-xs gap-1.5 border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
                  >
                    <ExternalLink size={13} /> PDF Oficial DTE
                  </Button>
                )}

                {saleDetail && (
                  <Button
                    type="button"
                    onClick={handlePrintSaleTicket}
                    disabled={printingTicket}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 text-xs"
                  >
                    <Printer size={13} /> Imprimir Ticket
                  </Button>
                )}

                {activeSaleId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleGoToSalesHistory(activeSaleId)}
                    className="font-bold text-xs gap-1.5"
                  >
                    <ExternalLink size={13} /> Ver en Ventas
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="w-full sm:w-auto"
              >
                Cerrar
              </Button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {cs?.saleId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenSale(cs.saleId!)}
                    className="font-bold gap-1.5 flex-1 sm:flex-initial"
                  >
                    <ExternalLink size={15} /> Abrir Factura
                  </Button>
                )}

                <Button
                  type="button"
                  onClick={() => printPaymentVoucher(payment)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 flex-1 sm:flex-initial"
                >
                  <Printer size={15} /> Reimprimir Recibo
                </Button>
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
