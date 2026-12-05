import React, { useEffect, useMemo, useState } from 'react';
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
import { Badge } from '../ui/badge';
import { Switch } from '../ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import {
  Gift,
  Layers,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  AlertTriangle,
  Calendar,
  TrendingUp,
  Tag,
} from 'lucide-react';
import { ComboLifecycleStatus, ComboOfferType, combosService, ProductComboResponse } from '../../services/combos.service';
import { searchProducts } from '../../services/sales.service';
import { toast } from 'sonner';

interface UnitOption {
  unit: string;
  factor: number;
  priceDetalle?: number | null;
}

interface EditableComboItem {
  componentProductId: number;
  productName: string;
  internalCode?: string | null;
  baseUnit: string;
  unitType: string;
  unitFactor: number;
  availableUnits: UnitOption[];
  quantity: number;
  unitCost: number;
  regularUnitPrice: number;
  isBonus: boolean;
  availableStock: number;
  trackStock: boolean;
}

function buildUnitOptions(baseUnit: string, units?: any[]): UnitOption[] {
  const base = baseUnit || 'UNIDAD';
  const opts: UnitOption[] = [{ unit: base, factor: 1, priceDetalle: null }];
  if (Array.isArray(units)) {
    for (const u of units) {
      if (!u?.unit) continue;
      if (u.unit === base && Number(u.factor || 1) === 1) continue;
      opts.push({
        unit: u.unit,
        factor: Number(u.factor) || 1,
        priceDetalle: u.priceDetalle != null ? Number(u.priceDetalle) : null,
      });
    }
  }
  return opts;
}

interface ComboDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  combo?: ProductComboResponse | null;
  onSuccess: () => void | Promise<void>;
}

function toLocalDateInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function ComboDialog({ open, onOpenChange, combo, onSuccess }: ComboDialogProps) {
  const isEdit = Boolean(combo);

  const [offerType, setOfferType] = useState<ComboOfferType>('COMBO');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [internalCode, setInternalCode] = useState('');
  const [promoPrice, setPromoPrice] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [maxQuantity, setMaxQuantity] = useState('');
  const [status, setStatus] = useState<ComboLifecycleStatus>('ACTIVA');
  const [items, setItems] = useState<EditableComboItem[]>([]);

  // Buscador de productos componentes
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);

  const resolveProductPrice = (prod: any): number => {
    const pub = prod?.prices?.find((pr: any) => pr.priceType === 'PUBLICO')?.price;
    return Number(pub ?? prod?.price ?? 0);
  };

  const resolveProductStock = (prod: any): number => {
    const invQty = Array.isArray(prod?.inventory)
      ? prod.inventory[0]?.quantity
      : prod?.inventory?.quantity;
    return Number(prod?.sellableStock ?? invQty ?? prod?.stock ?? 0);
  };

  useEffect(() => {
    if (open) {
      if (combo) {
        setOfferType(combo.offerType || 'COMBO');
        setName(combo.product?.name || '');
        setDescription(combo.description || '');
        setInternalCode(combo.product?.internalCode || '');
        setPromoPrice(String(Number(combo.promoPrice || 0)));
        setValidFrom(toLocalDateInput(combo.validFrom));
        setValidUntil(toLocalDateInput(combo.validUntil));
        setMaxQuantity(combo.maxQuantity !== null && combo.maxQuantity !== undefined ? String(combo.maxQuantity) : '');
        setStatus(combo.status || (combo.isActive ? 'ACTIVA' : 'INACTIVA'));
        setItems(
          (combo.items || []).map((i) => {
            const baseUnit = i.componentProduct?.unit || 'UNIDAD';
            const availableUnits = buildUnitOptions(baseUnit, i.componentProduct?.units);
            const currentUnit = i.unitType || baseUnit;
            const currentFactor = Number(i.unitFactor || 1);
            if (!availableUnits.some((u) => u.unit === currentUnit)) {
              availableUnits.push({ unit: currentUnit, factor: currentFactor, priceDetalle: null });
            }
            return {
              componentProductId: i.componentProductId,
              productName: i.componentProduct?.name || `Producto #${i.componentProductId}`,
              internalCode: i.componentProduct?.internalCode || null,
              baseUnit,
              unitType: currentUnit,
              unitFactor: currentFactor,
              availableUnits,
              quantity: Number(i.quantity),
              unitCost: Number(i.unitCost || 0),
              regularUnitPrice: Number(i.regularUnitPrice || 0),
              isBonus: Boolean(i.isBonus),
              availableStock: Number(i.availableStock ?? 0),
              trackStock: i.componentProduct?.trackStock ?? true,
            };
          }),
        );
      } else {
        setOfferType('COMBO');
        setName('');
        setDescription('');
        setInternalCode('');
        setPromoPrice('');
        setValidFrom('');
        setValidUntil('');
        setMaxQuantity('');
        setStatus('ACTIVA');
        setItems([]);
      }
      setSearchQuery('');
      setSearchResults([]);
      setSearchFocused(false);
    }
  }, [open, combo]);

  useEffect(() => {
    if (!open) return;
    const q = searchQuery.trim();
    if (!searchFocused && q.length === 0) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        // Si tiene >=2 caracteres busca por backend; si tiene 0-1, trae catálogo inicial y filtra local
        const res = q.length >= 2 ? await searchProducts(q, 1, 20) : await searchProducts('', 1, 20);
        const rawList: any[] = Array.isArray(res)
          ? res
          : Array.isArray(res?.data)
            ? res.data
            : [];
        const filtered = rawList.filter((p: any) => {
          if (p.isCombo || p.isUniversal) return false;
          if (q.length === 1) {
            const low = q.toLowerCase();
            return (
              p.name?.toLowerCase().includes(low) ||
              p.internalCode?.toLowerCase().includes(low)
            );
          }
          return true;
        });
        setSearchResults(filtered);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, q.length === 0 ? 0 : 250);
    return () => clearTimeout(timer);
  }, [searchQuery, searchFocused, open]);

  const handleAddComponent = (prod: any, asBonus = false) => {
    const cost = Number(prod.costPrice ?? 0);
    const pubPrice = resolveProductPrice(prod);
    const stock = resolveProductStock(prod);
    const baseUnit = prod.unit || 'UNIDAD';
    const availableUnits = buildUnitOptions(baseUnit, prod.units);

    // Si es OFERTA y el usuario aún no escribió nombre, sugerir automáticamente "OFERTA — <Producto>"
    if (offerType === 'OFERTA' && !name.trim()) {
      setName(`OFERTA — ${prod.name}`);
    }

    setItems((prev) => {
      const existingIdx = prev.findIndex(
        (i) => i.componentProductId === prod.id && i.isBonus === asBonus && i.unitType === baseUnit,
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = { ...copy[existingIdx], quantity: copy[existingIdx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          componentProductId: prod.id,
          productName: prod.name,
          internalCode: prod.internalCode || null,
          baseUnit,
          unitType: baseUnit,
          unitFactor: 1,
          availableUnits,
          quantity: 1,
          unitCost: cost,
          regularUnitPrice: pubPrice,
          isBonus: asBonus,
          availableStock: stock,
          trackStock: prod.trackStock ?? true,
        },
      ];
    });
    setSearchQuery('');
    setSearchResults([]);
    setSearchFocused(false);
  };

  const handleChangeItemUnit = (index: number, nextUnitName: string) => {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== index) return it;
        const found = it.availableUnits.find((u) => u.unit === nextUnitName);
        if (!found) return it;
        const factor = found.factor || 1;
        // Si la medida tiene precioDetalle propio, calculamos el precio por unidad base equivalente
        const nextRegularUnitPrice =
          found.priceDetalle != null && factor > 0
            ? Number((found.priceDetalle / factor).toFixed(4))
            : it.regularUnitPrice;
        return {
          ...it,
          unitType: found.unit,
          unitFactor: factor,
          regularUnitPrice: nextRegularUnitPrice,
        };
      }),
    );
  };

  const updateItemField = (index: number, patch: Partial<EditableComboItem>) => {
    setItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it)));
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Cálculos financieros y stock virtual en tiempo real (agrupando por producto componente)
  const metrics = useMemo(() => {
    let totalCost = 0;
    let bonusCostTotal = 0;
    let regularPrice = 0;
    let minVirtual = Number.POSITIVE_INFINITY;
    let hasTracked = false;

    const aggregated = new Map<
      number,
      {
        productId: number;
        productName: string;
        unit: string;
        availableStock: number;
        requiredPerCombo: number;
        isBonusOnly: boolean;
      }
    >();

    for (const it of items) {
      const qty = Math.max(0, Number(it.quantity) || 0);
      const factor = Math.max(0.01, Number(it.unitFactor) || 1);
      const lineCost = qty * factor * (Number(it.unitCost) || 0);
      totalCost += lineCost;
      if (it.isBonus) {
        bonusCostTotal += lineCost;
      } else {
        regularPrice += qty * factor * (Number(it.regularUnitPrice) || 0);
      }

      if (it.trackStock && qty > 0) {
        hasTracked = true;
        const perCombo = qty * factor;
        const prev = aggregated.get(it.componentProductId);
        if (prev) {
          prev.requiredPerCombo += perCombo;
          prev.isBonusOnly = prev.isBonusOnly && Boolean(it.isBonus);
        } else {
          aggregated.set(it.componentProductId, {
            productId: it.componentProductId,
            productName: it.productName,
            unit: it.baseUnit || 'UNIDAD',
            availableStock: Math.max(0, Number(it.availableStock) || 0),
            requiredPerCombo: perCombo,
            isBonusOnly: Boolean(it.isBonus),
          });
        }
      }
    }

    let limitingComponent: {
      productId: number;
      productName: string;
      unit: string;
      availableStock: number;
      requiredPerCombo: number;
      possibleCombos: number;
      missingForOne: number;
      isBonus: boolean;
    } | null = null;
    const shortages: Array<{
      productId: number;
      productName: string;
      unit: string;
      availableStock: number;
      requiredPerCombo: number;
      possibleCombos: number;
      missingForOne: number;
      isBonus: boolean;
    }> = [];
    const perProductPossible = new Map<number, number>();

    for (const entry of aggregated.values()) {
      const possible = Math.floor(entry.availableStock / entry.requiredPerCombo);
      const missingForOne = Math.max(0, Number((entry.requiredPerCombo - entry.availableStock).toFixed(4)));
      perProductPossible.set(entry.productId, possible);
      const detail = {
        productId: entry.productId,
        productName: entry.productName,
        unit: entry.unit,
        availableStock: entry.availableStock,
        requiredPerCombo: Number(entry.requiredPerCombo.toFixed(4)),
        possibleCombos: possible,
        missingForOne,
        isBonus: entry.isBonusOnly,
      };
      if (possible < minVirtual) {
        minVirtual = possible;
        limitingComponent = detail;
      }
      if (possible <= 0) {
        shortages.push(detail);
      }
    }

    const promo = Number(promoPrice) || 0;
    const profit = promo - totalCost;
    const marginPercent = totalCost > 0 ? ((promo - totalCost) / totalCost) * 100 : promo > 0 ? 100 : 0;
    const savingsAmount = Math.max(0, regularPrice - promo);
    const savingsPercent = regularPrice > 0 ? (savingsAmount / regularPrice) * 100 : 0;
    const componentVirtualStock = !hasTracked ? 0 : Number.isFinite(minVirtual) ? Math.max(0, minVirtual) : 0;
    const soldAlready = Number(combo?.soldQuantity ?? 0);
    const parsedMax = maxQuantity.trim() !== '' ? Number(maxQuantity) : null;
    const remainingQuota = parsedMax !== null && !isNaN(parsedMax) ? Math.max(0, Math.floor(parsedMax - soldAlready)) : null;
    const virtualStock = remainingQuota !== null ? Math.min(componentVirtualStock, remainingQuota) : componentVirtualStock;

    return {
      totalCost,
      bonusCostTotal,
      regularPrice,
      promo,
      profit,
      marginPercent,
      savingsAmount,
      savingsPercent,
      componentVirtualStock,
      remainingQuota,
      virtualStock,
      limitingComponent,
      shortages,
      perProductPossible,
    };
  }, [items, promoPrice, maxQuantity, combo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Ingresa el nombre de la oferta o combo');
      return;
    }
    if (items.length === 0) {
      toast.error('Agrega al menos un producto componente al combo');
      return;
    }
    if (items.some((i) => !i.quantity || i.quantity <= 0)) {
      toast.error('Todas las cantidades de componentes deben ser mayores a 0');
      return;
    }
    const promo = Number(promoPrice);
    if (!promo || promo <= 0) {
      toast.error('Ingresa un precio promocional válido mayor a $0.00');
      return;
    }
    if (validFrom && validUntil && validFrom > validUntil) {
      toast.error('La fecha de inicio no puede ser mayor a la fecha de vencimiento');
      return;
    }

    const parsedMaxQty = maxQuantity.trim() !== '' ? Number(maxQuantity) : null;
    if (parsedMaxQty !== null && (isNaN(parsedMaxQty) || parsedMaxQty < 1)) {
      toast.error('El límite máximo de combos debe ser al menos 1 (o déjalo vacío para sin límite)');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        offerType,
        name: name.trim(),
        description: description.trim() || undefined,
        internalCode: internalCode.trim() || undefined,
        promoPrice: promo,
        regularPrice: Number(metrics.regularPrice.toFixed(2)),
        validFrom: validFrom ? new Date(`${validFrom}T00:00:00`).toISOString() : null,
        validUntil: validUntil ? new Date(`${validUntil}T23:59:59`).toISOString() : null,
        maxQuantity: parsedMaxQty,
        status,
        isActive: status === 'ACTIVA',
        items: items.map((it) => ({
          componentProductId: it.componentProductId,
          quantity: Number(it.quantity),
          unitType: it.unitType,
          unitFactor: Number(it.unitFactor || 1),
          unitCost: Number(it.unitCost || 0),
          regularUnitPrice: Number(it.regularUnitPrice || 0),
          isBonus: Boolean(it.isBonus),
        })),
      };

      if (isEdit && combo) {
        await combosService.update(combo.id, payload);
        toast.success('Oferta / Combo actualizado exitosamente');
      } else {
        await combosService.create(payload);
        toast.success('Oferta / Combo creado exitosamente');
      }
      onOpenChange(false);
      await onSuccess();
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo guardar la oferta / combo');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[96vw] max-w-5xl sm:max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]"
        style={{ maxWidth: '1150px', width: '96vw' }}
      >
        <DialogHeader className="p-5 border-b border-[var(--border)] bg-[var(--bg)]/50">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Layers size={22} />
              </div>
              <div>
                <DialogTitle className="text-lg font-black">
                  {isEdit ? `Editar Oferta / Combo` : 'Crear Oferta / Combo (Agrupación Virtual)'}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  No genera existencia ficticia. Al venderse, descuenta automáticamente cada producto componente del inventario real.
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Label htmlFor="combo-status" className="text-xs font-bold text-[var(--text-sec)]">
                Estado:
              </Label>
              <Select value={status} onValueChange={(v) => setStatus(v as ComboLifecycleStatus)}>
                <SelectTrigger id="combo-status" className="h-8 w-36 text-xs font-black bg-[var(--card)]">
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
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Selector de Clasificación: Oferta vs Combo */}
          <div className="grid grid-cols-2 gap-3 p-1.5 rounded-xl bg-[var(--bg)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setOfferType('OFERTA')}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-black transition-all cursor-pointer ${
                offerType === 'OFERTA'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-[var(--text-sec)] hover:text-[var(--text-main)]'
              }`}
            >
              <Tag size={15} />
              <span>OFERTA (Producto en promoción)</span>
            </button>
            <button
              type="button"
              onClick={() => setOfferType('COMBO')}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-black transition-all cursor-pointer ${
                offerType === 'COMBO'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-[var(--text-sec)] hover:text-[var(--text-main)]'
              }`}
            >
              <Layers size={15} />
              <span>COMBO (Agrupación de productos / bonificaciones)</span>
            </button>
          </div>

          {/* Datos generales y vigencia */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4 space-y-1.5">
              <Label htmlFor="combo-name" className="text-xs font-bold">
                {offerType === 'OFERTA' ? 'Nombre de la Oferta *' : 'Nombre del Combo *'}
              </Label>
              <Input
                id="combo-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={offerType === 'OFERTA' ? 'Ej. OFERTA MARTILLO DE ACERO' : 'Ej. COMBO CONSTRUCCIÓN'}
                className="bg-[var(--bg)] font-bold"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="combo-code" className="text-xs font-bold">
                Código Interno
              </Label>
              <Input
                id="combo-code"
                value={internalCode}
                onChange={(e) => setInternalCode(e.target.value)}
                placeholder={offerType === 'OFERTA' ? 'Auto (OFER-...)' : 'Auto (COMBO-...)'}
                className="bg-[var(--bg)] font-mono text-xs"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="combo-max-qty" className="text-xs font-bold">
                {offerType === 'OFERTA' ? 'Límite de ofertas' : 'Límite de combos'}
              </Label>
              <Input
                id="combo-max-qty"
                type="number"
                step="1"
                min="1"
                value={maxQuantity}
                onChange={(e) => setMaxQuantity(e.target.value)}
                placeholder="Sin límite"
                className="bg-[var(--bg)] text-xs font-bold"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="combo-from" className="text-xs font-bold flex items-center gap-1">
                <Calendar size={12} /> Vigente desde
              </Label>
              <Input
                id="combo-from"
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className="bg-[var(--bg)] text-xs"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="combo-until" className="text-xs font-bold flex items-center gap-1">
                <Calendar size={12} /> Vigente hasta
              </Label>
              <Input
                id="combo-until"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="bg-[var(--bg)] text-xs"
              />
            </div>

            <div className="md:col-span-12 space-y-1.5">
              <Label htmlFor="combo-desc" className="text-xs font-bold">
                Descripción
              </Label>
              <Textarea
                id="combo-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Incluye 200 bloques, 3 bolsas de cemento y 2 varillas..."
                className="bg-[var(--bg)] resize-none text-xs"
              />
            </div>
          </div>

          {/* Buscador para agregar componentes */}
          <div className="space-y-2">
            <Label className="text-xs font-black uppercase tracking-wider text-[var(--text-sec)] flex items-center gap-1.5">
              <Package size={14} /> Productos Incluidos y Bonificaciones
            </Label>
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-sec)] pointer-events-none"
              />
              <Input
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchFocused(true);
                  setSearchQuery(e.target.value);
                }}
                placeholder="Haz clic o escribe nombre / código del producto para agregar al combo..."
                className="pl-9 bg-[var(--bg)]"
              />
              {searching && (
                <Loader2
                  size={15}
                  className="animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-[var(--primary)]"
                />
              )}
            </div>

            {(searchResults.length > 0 || (searchFocused && !searching && searchQuery.trim().length > 0)) && (
                <div className="mt-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl max-h-60 overflow-y-auto p-1.5 space-y-1">
                  {searchResults.length === 0 ? (
                    <p className="text-xs text-center text-[var(--text-sec)] py-3">
                      No se encontraron productos para “{searchQuery}”
                    </p>
                  ) : (
                    searchResults.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-[var(--bg)] transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--text-main)] truncate">{p.name}</p>
                          <p className="text-[10px] text-[var(--text-sec)]">
                            {p.internalCode || 'S/C'} • Stock: <strong>{resolveProductStock(p)}</strong> • Costo: ${Number(p.costPrice ?? 0).toFixed(2)} • Precio: ${resolveProductPrice(p).toFixed(2)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleAddComponent(p, false)}
                            className="h-7 text-[11px] font-bold gap-1 cursor-pointer"
                          >
                            <Plus size={12} /> Incluir
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleAddComponent(p, true)}
                            className="h-7 text-[11px] font-bold gap-1 text-amber-600 border-amber-500/40 hover:bg-amber-500/10 cursor-pointer"
                          >
                            <Gift size={12} /> Bonificación
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
            )}
          </div>

          {/* Tabla de componentes */}
          <div className="rounded-xl border border-[var(--border)] overflow-hidden">
            <Table>
              <TableHeader className="bg-[var(--bg)]">
                <TableRow>
                  <TableHead className="text-xs">Producto Componente</TableHead>
                  <TableHead className="text-center text-xs w-36">Medida / Unidad</TableHead>
                  <TableHead className="text-center text-xs w-24">Cantidad</TableHead>
                  <TableHead className="text-right text-xs w-24">Costo Base</TableHead>
                  <TableHead className="text-right text-xs w-24">Precio Base</TableHead>
                  <TableHead className="text-center text-xs w-24">Bonificación</TableHead>
                  <TableHead className="text-right text-xs w-24">Subtotal Costo</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-24 text-center text-xs text-[var(--text-sec)]">
                      Aún no hay productos en el combo. Usa el buscador de arriba para agregar componentes o bonificaciones.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((it, idx) => {
                    const possibleForItem = metrics.perProductPossible.get(it.componentProductId);
                    const isShort = it.trackStock && possibleForItem !== undefined && possibleForItem <= 0;
                    const isLimiting =
                      metrics.limitingComponent !== null &&
                      metrics.limitingComponent.productId === it.componentProductId;
                    return (
                    <TableRow
                      key={`${it.componentProductId}-${it.unitType}-${it.isBonus}-${idx}`}
                      className={isShort ? 'bg-rose-500/5' : undefined}
                    >
                      <TableCell className="py-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs text-[var(--text-main)]">{it.productName}</span>
                          {it.isBonus && (
                            <Badge className="text-[9px] bg-amber-500/15 text-amber-600 border border-amber-500/30 font-bold">
                              BONIFICACIÓN ($0.00)
                            </Badge>
                          )}
                          {isShort ? (
                            <Badge className="text-[9px] bg-rose-500/15 text-rose-600 border border-rose-500/30 font-bold">
                              SIN STOCK SUFICIENTE
                            </Badge>
                          ) : isLimiting && items.length > 1 ? (
                            <Badge className="text-[9px] bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 font-bold">
                              LIMITA DISPONIBILIDAD
                            </Badge>
                          ) : null}
                        </div>
                        <span className="text-[10px] text-[var(--text-sec)]">
                          {it.internalCode || 'S/C'} • Stock sucursal:{' '}
                          <strong className={isShort ? 'text-rose-600' : undefined}>{it.availableStock}</strong> {it.baseUnit}
                          {possibleForItem !== undefined && (
                            <> • Alcanza para <strong>{possibleForItem}</strong></>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="py-2">
                        {it.availableUnits.length > 1 ? (
                          <div className="space-y-0.5">
                            <Select
                              value={it.unitType}
                              onValueChange={(val) => handleChangeItemUnit(idx, val)}
                            >
                              <SelectTrigger className="h-8 text-xs bg-[var(--bg)]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {it.availableUnits.map((u) => (
                                  <SelectItem key={u.unit} value={u.unit}>
                                    {u.unit}{u.factor !== 1 ? ` (×${u.factor})` : ''}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {it.unitFactor !== 1 && (
                              <p className="text-[9px] text-center text-[var(--text-sec)] font-semibold">
                                Descuenta {(it.quantity * it.unitFactor).toFixed(2).replace(/\.00$/, '')} {it.baseUnit}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="text-center">
                            <Badge variant="outline" className="text-[10px] font-bold">
                              {it.unitType}
                            </Badge>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="py-2">
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={it.quantity}
                          onChange={(e) => updateItemField(idx, { quantity: Number(e.target.value) })}
                          className="h-8 text-center font-bold text-xs bg-[var(--bg)]"
                        />
                      </TableCell>
                      <TableCell className="py-2">
                        <Input
                          type="number"
                          step="0.0001"
                          min="0"
                          value={it.unitCost}
                          onChange={(e) => updateItemField(idx, { unitCost: Number(e.target.value) })}
                          className="h-8 text-right text-xs bg-[var(--bg)]"
                        />
                      </TableCell>
                      <TableCell className="py-2">
                        {it.isBonus ? (
                          <div className="h-8 rounded-md border border-amber-500/30 bg-amber-500/10 flex items-center justify-center text-[11px] font-black text-amber-700 dark:text-amber-400">
                            $0.00
                          </div>
                        ) : (
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.regularUnitPrice}
                            onChange={(e) => updateItemField(idx, { regularUnitPrice: Number(e.target.value) })}
                            className="h-8 text-right text-xs bg-[var(--bg)]"
                          />
                        )}
                      </TableCell>
                      <TableCell className="py-2 text-center">
                        <Switch
                          checked={it.isBonus}
                          onCheckedChange={(checked) => updateItemField(idx, { isBonus: checked })}
                        />
                      </TableCell>
                      <TableCell className="py-2 text-right font-bold text-xs text-[var(--text-main)]">
                        ${(it.quantity * it.unitFactor * it.unitCost).toFixed(2)}
                      </TableCell>
                      <TableCell className="py-2 text-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-rose-500 hover:bg-rose-500/10"
                          onClick={() => removeItem(idx)}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </TableCell>
                    </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Resumen financiero y precio promocional */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60">
            <div>
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">Costo Total</span>
              <p className="text-lg font-black text-[var(--text-main)]">${metrics.totalCost.toFixed(2)}</p>
              <span className="text-[10px] text-[var(--text-sec)]">
                {metrics.bonusCostTotal > 0
                  ? `Incluye $${metrics.bonusCostTotal.toFixed(2)} bonificado`
                  : 'Incluye bonificaciones'}
              </span>
            </div>

            <div>
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">Precio Público Normal</span>
              <p className="text-lg font-black text-[var(--text-sec)] line-through">
                ${metrics.regularPrice.toFixed(2)}
              </p>
              <span className="text-[10px] text-[var(--text-sec)]">Suma de componentes</span>
            </div>

            <div className="space-y-1">
              <Label htmlFor="combo-promo" className="text-[10px] font-black uppercase text-[var(--primary)] block">
                Precio Promocional ($) *
              </Label>
              <Input
                id="combo-promo"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={promoPrice}
                onChange={(e) => setPromoPrice(e.target.value)}
                placeholder={metrics.regularPrice > 0 ? metrics.regularPrice.toFixed(2) : '0.00'}
                className="h-9 font-black text-base text-[var(--primary)] bg-[var(--card)] border-[var(--primary)]/50"
              />
              {metrics.savingsAmount > 0 && (
                <span className="text-[10px] font-bold text-emerald-600 block">
                  Ahorro cliente: ${metrics.savingsAmount.toFixed(2)} ({metrics.savingsPercent.toFixed(1)}%)
                </span>
              )}
            </div>

            <div>
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] flex items-center gap-1">
                <TrendingUp size={11} /> Margen / Utilidad
              </span>
              <p
                className={`text-lg font-black ${
                  metrics.profit < 0
                    ? 'text-rose-600'
                    : metrics.marginPercent < 10
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                }`}
              >
                {metrics.marginPercent.toFixed(1)}%
              </p>
              <span className="text-[10px] font-semibold text-[var(--text-sec)]">
                Ganancia: ${metrics.profit.toFixed(2)}
              </span>
            </div>

            <div>
              <span className="text-[10px] font-bold uppercase text-[var(--text-sec)] block">
                Disponibilidad Virtual
              </span>
              <p className={`text-lg font-black ${metrics.virtualStock === 0 && items.length > 0 ? 'text-rose-600' : 'text-indigo-600 dark:text-indigo-400'}`}>
                {items.length > 0
                  ? `${metrics.virtualStock} ${offerType === 'OFERTA' ? 'ofertas' : 'combos'}`
                  : '—'}
              </p>
              <span className="text-[10px] text-[var(--text-sec)] block leading-tight">
                {metrics.remainingQuota !== null && metrics.remainingQuota < metrics.componentVirtualStock
                  ? `Tope promo (${metrics.componentVirtualStock} en stock)`
                  : metrics.limitingComponent
                    ? `Limitado por: ${metrics.limitingComponent.productName}`
                    : 'Calculado del stock real'}
              </span>
            </div>
          </div>

          {metrics.shortages.length > 0 && (
            <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300 font-semibold">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
              <div className="space-y-1">
                <p className="font-black">Faltantes detectados — No hay existencia suficiente para armar ni 1 {offerType === 'OFERTA' ? 'oferta' : 'combo'}:</p>
                <ul className="list-disc pl-4 space-y-0.5 font-medium">
                  {metrics.shortages.map((s) => (
                    <li key={s.productId}>
                      <strong>{s.productName}</strong>: hay {s.availableStock} {s.unit}, se requieren {s.requiredPerCombo} {s.unit} (faltan <strong>{s.missingForOne} {s.unit}</strong>).
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {metrics.promo > 0 && metrics.profit < 0 && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 flex items-center gap-2 text-xs text-rose-600 font-semibold">
              <AlertTriangle size={16} className="shrink-0" />
              Advertencia: El precio promocional (${metrics.promo.toFixed(2)}) es menor al costo total de los componentes (${metrics.totalCost.toFixed(2)}).
            </div>
          )}

          <DialogFooter className="pt-2 border-t border-[var(--border)]">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saving || items.length === 0}
              className="bg-[var(--primary)] hover:bg-[var(--primary)]/90 text-white font-bold gap-1.5"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Layers size={15} />}
              {isEdit
                ? 'Guardar Cambios'
                : offerType === 'OFERTA'
                  ? 'Crear Oferta'
                  : 'Crear Combo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
