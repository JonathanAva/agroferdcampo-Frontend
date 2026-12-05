import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Edit3,
  Gift,
  Layers,
  Loader2,
  Package,
  Plus,
  Power,
  Search,
  Trash2,
} from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { Card } from '../ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import {
  combosService,
  ComboLifecycleStatus,
  ComboValidityStatus,
  ProductComboResponse,
} from '../../services/combos.service';
import { ComboDialog } from './ComboDialog';
import { toast } from 'sonner';

interface CombosPanelProps {
  canManage: boolean;
  onChanged?: () => void;
}

const STATUS_META: Record<ComboValidityStatus, { label: string; className: string }> = {
  BORRADOR: {
    label: 'BORRADOR',
    className: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
  },
  VIGENTE: {
    label: 'ACTIVA',
    className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  },
  PROGRAMADO: {
    label: 'PROGRAMADA',
    className: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
  },
  VENCIDO: {
    label: 'VENCIDA',
    className: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
  },
  AGOTADO: {
    label: 'AGOTADA (CUPO)',
    className: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30',
  },
  INACTIVO: {
    label: 'INACTIVA',
    className: 'bg-slate-500/15 text-slate-500 border-slate-500/30',
  },
  FINALIZADA: {
    label: 'FINALIZADA',
    className: 'bg-zinc-600/20 text-zinc-500 dark:text-zinc-400 border-zinc-500/40',
  },
};

export function CombosPanel({ canManage, onChanged }: CombosPanelProps) {
  const [combos, setCombos] = useState<ProductComboResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCombo, setEditingCombo] = useState<ProductComboResponse | null>(null);

  const loadCombos = async () => {
    setLoading(true);
    try {
      const list = await combosService.findAll({
        search: search.trim() || undefined,
        status: statusFilter,
        offerType: typeFilter,
      });
      setCombos(Array.isArray(list) ? list : []);
    } catch (err: any) {
      toast.error(err?.message || 'No se pudieron cargar las ofertas / combos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCombos();
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter, typeFilter]);

  const handleStatusChange = async (combo: ProductComboResponse, nextStatus: ComboLifecycleStatus) => {
    try {
      await combosService.updateStatus(combo.id, nextStatus);
      toast.success(`Estado actualizado a ${nextStatus}`);
      await loadCombos();
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo cambiar el estado');
    }
  };

  const handleDelete = async (combo: ProductComboResponse) => {
    if (!confirm(`¿Eliminar o desactivar la oferta "${combo.product.name}"?`)) return;
    try {
      const res = await combosService.remove(combo.id);
      toast.success(res.message || 'Oferta / Combo eliminado');
      await loadCombos();
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo eliminar la oferta');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--card)] p-4 rounded-xl border border-[var(--border)]">
        <div className="flex flex-1 items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-sec)]"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar oferta, combo o componente..."
              className="pl-9 bg-[var(--bg)]"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-40 bg-[var(--bg)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Ofertas y Combos</SelectItem>
              <SelectItem value="OFERTA">Solo Ofertas</SelectItem>
              <SelectItem value="COMBO">Solo Combos</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44 bg-[var(--bg)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los estados</SelectItem>
              <SelectItem value="BORRADOR">Borradores</SelectItem>
              <SelectItem value="VIGENTE">Activas / Vigentes</SelectItem>
              <SelectItem value="PROGRAMADO">Programadas</SelectItem>
              <SelectItem value="INACTIVA">Inactivas</SelectItem>
              <SelectItem value="FINALIZADA">Finalizadas</SelectItem>
              <SelectItem value="VENCIDO">Vencidas</SelectItem>
              <SelectItem value="AGOTADO">Agotadas</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {canManage && (
          <Button
            onClick={() => {
              setEditingCombo(null);
              setDialogOpen(true);
            }}
            className="bg-[var(--primary)] hover:bg-[var(--primary)]/90 text-white font-bold gap-1.5 shrink-0"
          >
            <Plus size={16} /> Crear Oferta / Combo
          </Button>
        )}
      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-[var(--text-sec)]">
          <Loader2 size={28} className="animate-spin text-[var(--primary)]" />
          <p className="text-sm font-medium">Cargando ofertas y combos...</p>
        </div>
      ) : combos.length === 0 ? (
        <Card className="p-12 text-center border-[var(--border)] bg-[var(--card)]">
          <Layers size={40} className="mx-auto mb-3 opacity-25 text-[var(--text-sec)]" />
          <p className="font-bold text-[var(--text-main)]">No hay ofertas ni combos registrados</p>
          <p className="text-xs text-[var(--text-sec)] mt-1">
            Crea agrupaciones virtuales de productos para vender en POS y descontar cada componente automáticamente.
          </p>
          {canManage && (
            <Button
              onClick={() => {
                setEditingCombo(null);
                setDialogOpen(true);
              }}
              className="mt-4 bg-[var(--primary)] text-white font-bold gap-1.5"
            >
              <Plus size={15} /> Crear Oferta / Combo
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {combos.map((c) => {
            const st = STATUS_META[c.validityStatus] || STATUS_META.INACTIVO;
            return (
              <Card
                key={c.id}
                className="p-4 border-[var(--border)] bg-[var(--card)] flex flex-col justify-between gap-4 hover:border-[var(--primary)]/40 transition-colors"
              >
                <div className="space-y-3">
                  {/* Cabecera */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant="outline"
                          className={
                            c.offerType === 'OFERTA'
                              ? 'text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                              : 'text-[10px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                          }
                        >
                          {c.offerType === 'OFERTA' ? 'OFERTA' : 'COMBO'}
                        </Badge>
                        <h3 className="font-black text-base text-[var(--text-main)] truncate">
                          {c.product.name}
                        </h3>
                        <Badge variant="outline" className={`text-[10px] font-bold ${st.className}`}>
                          {st.label}
                        </Badge>
                      </div>
                      <p className="text-[11px] font-mono text-[var(--text-sec)] mt-0.5">
                        {c.product.internalCode || `COMBO-${c.id}`}
                        {(c.validFrom || c.validUntil) && (
                          <span className="ml-2 inline-flex items-center gap-1 font-sans">
                            <Calendar size={11} />
                            {c.validFrom ? new Date(c.validFrom).toLocaleDateString('es-SV') : 'Inicio inmediato'}
                            {' → '}
                            {c.validUntil ? new Date(c.validUntil).toLocaleDateString('es-SV') : 'Sin límite'}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge
                        variant="outline"
                        className={
                          c.virtualStock > 0
                            ? 'text-[11px] font-black bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                            : 'text-[11px] font-black bg-rose-500/10 text-rose-600 border-rose-500/30'
                        }
                        title="Cantidad de combos disponibles considerando stock real y cupo promocional"
                      >
                        Disponibles: {c.virtualStock}
                      </Badge>
                      {c.limitingComponent && c.items.length > 1 && (
                        <span className="text-[10px] text-[var(--text-sec)] text-right max-w-[180px] truncate" title={`Limitado por ${c.limitingComponent.productName} (${c.limitingComponent.availableStock} ${c.limitingComponent.unit})`}>
                          Limita: <strong>{c.limitingComponent.productName}</strong>
                        </span>
                      )}
                      {c.maxQuantity !== null && c.maxQuantity !== undefined && (
                        <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          Cupo promo: {c.soldQuantity ?? 0} / {c.maxQuantity} vendidos
                        </span>
                      )}
                    </div>
                  </div>

                  {c.description && (
                    <p className="text-xs text-[var(--text-sec)]">{c.description}</p>
                  )}

                  {c.shortages && c.shortages.length > 0 && (
                    <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-2 flex items-start gap-2 text-[11px] text-rose-700 dark:text-rose-300">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5 text-rose-600" />
                      <div className="space-y-0.5">
                        <p className="font-black">Faltantes en inventario:</p>
                        {c.shortages.map((s) => (
                          <p key={s.productId} className="leading-tight">
                            <strong>{s.productName}</strong>: stock {s.availableStock} {s.unit} (requiere {s.requiredPerCombo}; faltan <strong>{s.missingForOne}</strong>)
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Componentes incluidos */}
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-2.5 space-y-1.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[var(--text-sec)] flex items-center gap-1">
                      <Package size={11} /> Componentes ({c.items.length})
                    </p>
                    <div className="space-y-1">
                      {c.items.map((it) => {
                        const isShort = it.possibleCombos !== undefined && it.possibleCombos !== null && it.possibleCombos <= 0;
                        return (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-black text-[var(--primary)] shrink-0">
                              {it.quantity} {it.unitType || it.componentProduct?.unit || 'UNIDAD'}
                            </span>
                            <span className="font-medium text-[var(--text-main)] truncate">
                              — {it.componentProduct?.name}
                            </span>
                            {it.isBonus && (
                              <Badge className="text-[9px] bg-amber-500/15 text-amber-600 border border-amber-500/30 font-bold gap-0.5 shrink-0">
                                <Gift size={9} /> Bonificación · $0.00
                              </Badge>
                            )}
                          </div>
                          <span className={`text-[10px] shrink-0 ${isShort ? 'text-rose-600 font-bold' : 'text-[var(--text-sec)]'}`}>
                            Stock: <strong>{it.availableStock ?? 0}</strong>
                            {it.isLimiting && c.items.length > 1 && (
                              <span className="ml-1 text-indigo-600 dark:text-indigo-400 font-bold">· Limita</span>
                            )}
                          </span>
                        </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Métricas financieras */}
                  <div className="grid grid-cols-4 gap-2 text-xs pt-1">
                    <div className="p-2 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
                      <span className="text-[9px] font-bold uppercase text-[var(--text-sec)] block">Costo</span>
                      <span className="font-bold text-[var(--text-main)]">${c.totalCost.toFixed(2)}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
                      <span className="text-[9px] font-bold uppercase text-[var(--text-sec)] block">Normal</span>
                      <span className="font-bold text-[var(--text-sec)] line-through">${c.regularPrice.toFixed(2)}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[var(--primary)]/10 border border-[var(--primary)]/30">
                      <span className="text-[9px] font-bold uppercase text-[var(--primary)] block">Promo</span>
                      <span className="font-black text-[var(--primary)]">${c.promoPrice.toFixed(2)}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
                      <span className="text-[9px] font-bold uppercase text-[var(--text-sec)] block">Margen</span>
                      <span
                        className={`font-black ${
                          c.profitAmount < 0 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {c.marginPercent.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)] flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <Power size={12} className="text-[var(--text-sec)]" />
                      <Select
                        value={c.status || (c.isActive ? 'ACTIVA' : 'INACTIVA')}
                        onValueChange={(val) => handleStatusChange(c, val as ComboLifecycleStatus)}
                      >
                        <SelectTrigger className="h-7 w-32 text-[11px] font-bold bg-[var(--bg)]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="BORRADOR">BORRADOR</SelectItem>
                          <SelectItem value="ACTIVA">ACTIVA</SelectItem>
                          <SelectItem value="INACTIVA">INACTIVA</SelectItem>
                          <SelectItem value="FINALIZADA">FINALIZADA</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingCombo(c);
                          setDialogOpen(true);
                        }}
                        className="h-7 text-xs font-bold gap-1 text-blue-600 border-blue-500/30 hover:bg-blue-500/10"
                      >
                        <Edit3 size={12} /> Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete(c)}
                        className="h-7 text-xs font-bold gap-1 text-rose-600 hover:bg-rose-500/10"
                        title="Eliminar (o finalizar si ya tiene ventas registradas)"
                      >
                        <Trash2 size={12} />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ComboDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        combo={editingCombo}
        onSuccess={async () => {
          await loadCombos();
          onChanged?.();
        }}
      />
    </div>
  );
}
