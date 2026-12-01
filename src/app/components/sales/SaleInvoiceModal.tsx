import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { getSaleDetail, SaleResponse, fetchDtePdfBlob } from '../../services/sales.service';
import { printSaleTicket } from '../../utils/printSaleTicket';
import {
  FileText,
  Printer,
  CheckCircle2,
  AlertCircle,
  Package,
  User,
  Hash,
  Building2,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';

interface SaleInvoiceModalProps {
  saleId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SaleInvoiceModal({
  saleId,
  open,
  onOpenChange,
}: SaleInvoiceModalProps) {
  const navigate = useNavigate();
  const [sale, setSale] = useState<SaleResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [printingTicket, setPrintingTicket] = useState(false);
  const [loadingPdf, setLoadingPdf] = useState(false);

  const handleViewDtePdf = async () => {
    if (!sale) return;
    setLoadingPdf(true);
    const toastId = toast.loading('Abriendo PDF oficial...');
    try {
      const blob = await fetchDtePdfBlob(sale.id, 'view');
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      toast.dismiss(toastId);
    } catch (e) {
      toast.dismiss(toastId);
      toast.error('No se pudo abrir el PDF');
    } finally {
      setLoadingPdf(false);
    }
  };

  useEffect(() => {
    if (open && saleId) {
      loadSale(saleId);
    } else if (!open) {
      setSale(null);
    }
  }, [open, saleId]);

  const loadSale = async (id: number) => {
    setLoading(true);
    try {
      const data = await getSaleDetail(id);
      setSale(data);
    } catch (e: any) {
      toast.error('No se pudo cargar la información de la venta');
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = async () => {
    if (!sale) return;
    setPrintingTicket(true);
    try {
      await printSaleTicket(sale);
    } catch (e) {
      toast.error('Error al imprimir ticket');
    } finally {
      setPrintingTicket(false);
    }
  };

  const handleGoToSalesHistory = () => {
    onOpenChange(false);
    if (saleId) {
      navigate(`/sales?search=${saleId}&openSaleId=${saleId}`);
    } else {
      navigate('/sales');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex flex-col p-0 overflow-hidden bg-[var(--card)] border-[var(--border)] text-[var(--text-main)] max-h-[92vh] w-[95vw] sm:max-w-4xl"
      >
        <DialogHeader className="p-6 border-b border-[var(--border)] bg-[var(--bg)]/50 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <FileText size={24} />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-[var(--text-main)] uppercase tracking-wide flex items-center gap-2">
                  Detalle de Factura Electrónica
                  {sale && (
                    <Badge variant="outline" className="text-xs uppercase font-bold text-amber-600 border-amber-500/30">
                      {sale.status}
                    </Badge>
                  )}
                </DialogTitle>
                <p className="text-xs font-mono text-[var(--text-sec)] mt-0.5">
                  {sale?.dteResponse?.codigoGeneracion || (saleId ? `Venta #${saleId}` : 'Cargando...')}
                </p>
              </div>
            </div>

            {sale?.dteResponse?.numeroControl && (
              <div className="text-right hidden sm:block">
                <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider">Control</p>
                <p className="font-mono text-xs font-bold text-[var(--text-main)]">{sale.dteResponse.numeroControl}</p>
              </div>
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="size-8 text-[var(--primary)] animate-spin" />
              <p className="text-sm font-semibold text-[var(--text-sec)]">Cargando datos de la factura...</p>
            </div>
          ) : !sale ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
              <AlertCircle size={40} className="text-rose-500" />
              <p className="text-base font-bold text-[var(--text-main)]">Factura no encontrada</p>
              <p className="text-xs text-[var(--text-sec)]">
                No se encontró información para la venta #{saleId}.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* ESTADO HACIENDA */}
              <div className="flex flex-col sm:flex-row items-center justify-between p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 gap-2">
                <div className="flex items-center gap-3">
                  <CheckCircle2
                    className={
                      sale.dteResponse?.estado === 'PROCESADO'
                        ? 'text-emerald-500'
                        : 'text-[var(--text-sec)]'
                    }
                    size={22}
                  />
                  <div>
                    <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider">
                      Estado en Hacienda
                    </p>
                    <p className="text-sm font-black uppercase text-emerald-600">
                      {sale.dteResponse?.estado || 'NO ENVIADO / EMISIÓN DIRECTA'}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-[var(--text-main)]">
                    {new Date(sale.createdAt).toLocaleString('es-SV')}
                  </p>
                  <p className="text-[10px] font-bold text-[var(--text-sec)] uppercase tracking-wider">
                    Fecha de Emisión
                  </p>
                </div>
              </div>

              {/* IDENTIFICACIÓN Y CLIENTE */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* IDENTIFICACIÓN */}
                <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 space-y-3">
                  <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                    <Hash size={14} className="text-[var(--text-sec)]" />
                    <h4 className="text-xs font-black uppercase tracking-wider text-[var(--text-sec)]">
                      Datos de Control
                    </h4>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-sec)]">Número de Venta:</span>
                      <span className="font-bold font-mono">#{sale.id}</span>
                    </div>
                    {sale.dteResponse?.numeroControl && (
                      <div className="flex justify-between">
                        <span className="text-[var(--text-sec)]">N° Control:</span>
                        <span className="font-mono font-bold text-[var(--primary)]">{sale.dteResponse.numeroControl}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-[var(--text-sec)]">Método de Pago:</span>
                      <span className="font-bold uppercase">{sale.paymentMethod}</span>
                    </div>
                    {sale.user?.fullName && (
                      <div className="flex justify-between">
                        <span className="text-[var(--text-sec)]">Vendedor / Cajero:</span>
                        <span className="font-semibold">{sale.user.fullName}</span>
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
                  <div className="space-y-2 text-xs">
                    <div>
                      <p className="font-bold text-sm text-[var(--text-main)]">
                        {sale.customer?.name || 'Consumidor Final'}
                      </p>
                      {sale.customer?.email && (
                        <p className="text-[var(--text-sec)] text-[11px]">{sale.customer.email}</p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--border)] text-[11px]">
                      <div>
                        <span className="text-[var(--text-sec)] block">Documento:</span>
                        <span className="font-medium">
                          {sale.customer?.nit || sale.customer?.documentNumber || 'S/N'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-sec)] block">NRC:</span>
                        <span className="font-medium">{sale.customer?.nrc || 'S/N'}</span>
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
                      {sale.items && sale.items.length > 0 ? (
                        sale.items.map((item) => (
                          <TableRow key={item.id} className="text-xs">
                            <TableCell className="font-black text-[var(--text-main)]">
                              {item.quantity}
                            </TableCell>
                            <TableCell>
                              <p className="font-bold text-[var(--text-main)] uppercase">
                                {item.customName || item.product?.name}
                              </p>
                              {item.product?.id && (
                                <p className="text-[10px] text-[var(--text-sec)]">
                                  Cód: {item.product.id}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-medium text-[var(--text-sec)]">
                              ${Number(item.unitPrice).toFixed(4)}
                            </TableCell>
                            <TableCell className="text-right font-black text-amber-500">
                              ${Number(item.totalPrice).toFixed(4)}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center py-6 text-muted-foreground text-xs">
                            No hay productos detallados en esta venta
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>

                  <div className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/40 flex justify-end">
                    <div className="flex items-center gap-6">
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-sec)]">
                        Total Factura
                      </span>
                      <span className="text-xl font-black text-amber-500">
                        ${Number(sale.totalAmount).toFixed(4)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* PIE FISCAL */}
              <div className="flex items-center justify-between pt-2 text-[10px] text-[var(--text-sec)] font-bold uppercase tracking-wider">
                <div className="flex items-center gap-1.5">
                  <Building2 size={12} />
                  <span>Agroferr D'Campo</span>
                </div>
                <span>Documento Tributario Electrónico</span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="p-4 border-t border-[var(--border)] bg-[var(--bg)]/50 flex flex-col sm:flex-row justify-between gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto font-bold"
          >
            Cerrar
          </Button>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {sale?.dteResponse?.codigoGeneracion && (
              <Button
                type="button"
                variant="outline"
                onClick={handleViewDtePdf}
                disabled={loadingPdf}
                className="font-bold gap-1.5 flex-1 sm:flex-initial text-xs border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
              >
                <FileText size={14} /> PDF DTE
              </Button>
            )}

            {sale && (
              <Button
                type="button"
                variant="outline"
                onClick={handleGoToSalesHistory}
                className="font-bold gap-1.5 flex-1 sm:flex-initial text-xs"
                title="Abrir en pantalla completa de Historial de Ventas"
              >
                <ExternalLink size={14} /> Ver en Historial
              </Button>
            )}

            {sale && (
              <Button
                type="button"
                onClick={handlePrint}
                disabled={printingTicket}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 flex-1 sm:flex-initial text-xs"
              >
                {printingTicket ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
                Imprimir Ticket
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
