import React, { useState, useEffect, useRef } from "react";
import { X, FileText, Building2, UserX, AlertCircle, RefreshCcw } from "lucide-react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../ui/dialog";

export type DteQuickKind = "FACTURA_CONSUMIDOR" | "CREDITO_FISCAL" | "SUJETO_EXCLUIDO";

const DTE_KIND_LABELS: Record<DteQuickKind, { name: string; desc: string }> = {
  FACTURA_CONSUMIDOR: {
    name: "Factura Consumidor Final",
    desc: "Emite el DTE de Factura para consumidor final hacia el Ministerio de Hacienda.",
  },
  CREDITO_FISCAL: {
    name: "Comprobante de Crédito Fiscal",
    desc: "Emite el DTE de Crédito Fiscal (requiere cliente con NRC y NIT o DUI registrados).",
  },
  SUJETO_EXCLUIDO: {
    name: "Factura Sujeto Excluido",
    desc: "Emite el DTE de Sujeto Excluido hacia el Ministerio de Hacienda.",
  },
};

interface PostSaleQuickBarProps {
  sale: {
    id: number;
    totalAmount?: number | string;
    customer?: { id?: number; name?: string } | null;
  } | null;
  onDismiss: () => void;
  onEmitDte: (saleId: number, kind: DteQuickKind) => Promise<void>;
}

export function PostSaleQuickBar({
  sale,
  onDismiss,
  onEmitDte,
}: PostSaleQuickBarProps) {
  const [confirmKind, setConfirmKind] = useState<DteQuickKind | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!sale) return;

    // Duración de la barra: 8 segundos
    const duration = 8000;
    const intervalTime = 50;
    const step = (intervalTime / duration) * 100;

    setProgress(100);

    const interval = setInterval(() => {
      // Si el usuario abrió el modal de confirmación, pausar el auto-cierre
      if (confirmKind) return;

      setProgress((prev) => {
        const next = prev - step;
        if (next <= 0) {
          clearInterval(interval);
          onDismissRef.current();
          return 0;
        }
        return next;
      });
    }, intervalTime);

    return () => clearInterval(interval);
  }, [sale?.id, confirmKind]);

  if (!sale) return null;

  const handleSelectKind = (kind: DteQuickKind) => {
    setConfirmKind(kind);
  };

  const handleConfirm = async () => {
    if (!confirmKind || !sale) return;
    setIsSubmitting(true);
    try {
      await onEmitDte(sale.id, confirmKind);
      setConfirmKind(null);
      onDismiss();
    } catch {
      // El toast de error ya es manejado por el caller
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[95%] max-w-2xl bg-zinc-900/95 text-white backdrop-blur-md border border-zinc-700/60 shadow-2xl rounded-2xl p-3 flex flex-col gap-2 animate-in fade-in slide-in-from-bottom-5 duration-300">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-black text-xs shrink-0">
              ✓
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold leading-tight truncate">
                Venta #{sale.id} completada
                {sale.totalAmount != null && (
                  <span className="text-emerald-400 ml-1.5 font-black">
                    ${Number(sale.totalAmount).toFixed(2)}
                  </span>
                )}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                Acciones rápidas DTE Hacienda:
              </p>
            </div>
          </div>

          {/* Botones de acción rápida */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleSelectKind("FACTURA_CONSUMIDOR")}
              className="h-8 text-xs font-bold bg-zinc-800/80 hover:bg-zinc-700 text-zinc-100 border-zinc-600 gap-1.5 cursor-pointer"
            >
              <FileText size={13} className="text-emerald-400" />
              <span className="hidden sm:inline">Consumidor</span> Final
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => handleSelectKind("CREDITO_FISCAL")}
              className="h-8 text-xs font-bold bg-zinc-800/80 hover:bg-zinc-700 text-zinc-100 border-zinc-600 gap-1.5 cursor-pointer"
            >
              <Building2 size={13} className="text-indigo-400" />
              <span className="hidden sm:inline">Crédito</span> Fiscal
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => handleSelectKind("SUJETO_EXCLUIDO")}
              className="h-8 text-xs font-bold bg-zinc-800/80 hover:bg-zinc-700 text-zinc-100 border-zinc-600 gap-1.5 cursor-pointer"
            >
              <UserX size={13} className="text-amber-400" />
              <span className="hidden sm:inline">Sujeto</span> Excluido
            </Button>

            <button
              type="button"
              onClick={onDismiss}
              className="size-7 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors ml-1 cursor-pointer"
              title="Cerrar barra"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Línea de progreso de tiempo restante (auto-cierre) */}
        {!confirmKind && (
          <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500/80 transition-all duration-75 ease-linear rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      {/* Modal de confirmación antes de emitir */}
      <Dialog
        open={!!confirmKind}
        onOpenChange={(open) => !open && !isSubmitting && setConfirmKind(null)}
      >
        <DialogContent className="sm:max-w-md bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]">
          <DialogHeader>
            <div className="flex items-center gap-2.5 mb-1">
              <AlertCircle size={22} className="text-[var(--primary)]" />
              <DialogTitle className="text-lg font-black">
                Confirmar Emisión de DTE
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-[var(--text-sec)]">
              {confirmKind && DTE_KIND_LABELS[confirmKind]?.desc}
            </DialogDescription>
          </DialogHeader>

          {confirmKind && (
            <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-sec)]">Venta Relacionada:</span>
                <span className="font-bold">#{sale.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-sec)]">Tipo de Documento:</span>
                <span className="font-bold text-[var(--primary)]">
                  {DTE_KIND_LABELS[confirmKind].name}
                </span>
              </div>
              {sale.customer?.name && (
                <div className="flex justify-between">
                  <span className="text-[var(--text-sec)]">Cliente:</span>
                  <span className="font-bold">{sale.customer.name}</span>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex gap-2 justify-end pt-2">
            <Button
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setConfirmKind(null)}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleConfirm}
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <RefreshCcw size={14} className="animate-spin" /> Emitiendo...
                </>
              ) : (
                "Confirmar y Emitir"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
