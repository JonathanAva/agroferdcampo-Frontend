import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import {
  Sprout,
  Stethoscope,
  FlaskConical,
  Info,
  Layers,
  FileText,
  Activity,
  CheckCircle2,
  Bug,
  ShieldAlert,
} from "lucide-react";

export interface TechnicalProductData {
  id?: number;
  name: string;
  internalCode?: string | null;
  barcode?: string | null;
  category?: { name: string } | string | null;
  brand?: { name: string } | string | null;
  classification?: string | null;
  chemicalFamily?: string | null;
  agrochemicalType?: string | null;
  formulation?: string | null;
  dosage?: string | null;
  veterinaryType?: string | null;
  targetSpecies?: string | null;
  activeIngredients?: string | null;
  technicalNotes?: string | null;
  description?: string | null;
  technicalData?: Record<string, any> | null;
}

interface ProductTechnicalSheetModalProps {
  product: TechnicalProductData | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function normalizeText(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatTechnicalText(raw?: string | null): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v ?? "").trim()).filter(Boolean).join(", ");
      }
    } catch {
      // mantener texto original
    }
  }
  return trimmed;
}

/** Determina si un producto corresponde a Agroservicio/Veterinaria o posee datos de ficha técnica. */
export function hasTechnicalSheet(product?: TechnicalProductData | null): boolean {
  if (!product) return false;

  const classif = (product.classification || "").toUpperCase();
  if (classif === "AGROQUIMICO" || classif === "VETERINARIO") return true;

  if (
    formatTechnicalText(product.activeIngredients) ||
    product.formulation?.trim() ||
    product.dosage?.trim() ||
    product.chemicalFamily?.trim() ||
    product.agrochemicalType?.trim() ||
    product.veterinaryType?.trim() ||
    product.targetSpecies?.trim() ||
    product.technicalNotes?.trim()
  ) {
    return true;
  }

  if (product.technicalData && typeof product.technicalData === "object") {
    const hasTdValue = Object.values(product.technicalData).some(
      (v) => v !== null && v !== undefined && String(v).trim() !== "",
    );
    if (hasTdValue) return true;
  }

  const categoryName = normalizeText(
    typeof product.category === "string" ? product.category : product.category?.name,
  );
  if (categoryName.includes("agro") || categoryName.includes("veterin")) {
    return true;
  }

  return false;
}

export function ProductTechnicalSheetModal({
  product,
  open,
  onOpenChange,
}: ProductTechnicalSheetModalProps) {
  if (!product) return null;

  const isAgro =
    product.classification === "AGROQUIMICO" ||
    !!product.agrochemicalType ||
    !!product.chemicalFamily;

  const isVet =
    product.classification === "VETERINARIO" ||
    !!product.veterinaryType ||
    !!product.targetSpecies;

  const categoryName =
    typeof product.category === "string"
      ? product.category
      : product.category?.name;

  const brandName =
    typeof product.brand === "string" ? product.brand : product.brand?.name;

  // Extraer información técnica disponible (filtrando campos vacíos)
  const technicalItems: {
    label: string;
    value: string;
    icon: React.ReactNode;
    badge?: boolean;
  }[] = [];

  const formattedActiveIngredients = formatTechnicalText(product.activeIngredients);
  if (formattedActiveIngredients) {
    technicalItems.push({
      label: "Ingrediente Activo",
      value: formattedActiveIngredients,
      icon: <FlaskConical size={16} className="text-emerald-600" />,
    });
  }

  if (product.formulation?.trim()) {
    technicalItems.push({
      label: "Formulación / Concentración",
      value: product.formulation.trim(),
      icon: <Layers size={16} className="text-sky-600" />,
    });
  }

  if (product.dosage?.trim()) {
    technicalItems.push({
      label: "Dosificación",
      value: product.dosage.trim(),
      icon: <Activity size={16} className="text-amber-600" />,
    });
  }

  if (product.chemicalFamily?.trim()) {
    technicalItems.push({
      label: "Familia / Grupo Químico",
      value: product.chemicalFamily.trim(),
      icon: <FlaskConical size={16} className="text-teal-600" />,
    });
  }

  if (product.agrochemicalType?.trim()) {
    technicalItems.push({
      label: "Tipo de Agroquímico",
      value: product.agrochemicalType.trim(),
      icon: <Sprout size={16} className="text-emerald-600" />,
      badge: true,
    });
  }

  if (product.veterinaryType?.trim()) {
    technicalItems.push({
      label: "Tipo Veterinario",
      value: product.veterinaryType.trim(),
      icon: <Stethoscope size={16} className="text-blue-600" />,
      badge: true,
    });
  }

  if (product.targetSpecies?.trim()) {
    technicalItems.push({
      label: "Especies Animales / Destino",
      value: product.targetSpecies.trim(),
      icon: <CheckCircle2 size={16} className="text-indigo-600" />,
    });
  }

  // Revisar technicalData JSON (cultivos, plagas, periodo de carencia, indicaciones, etc.)
  if (product.technicalData && typeof product.technicalData === "object") {
    const td = product.technicalData;
    if (td.crops && String(td.crops).trim()) {
      technicalItems.push({
        label: "Cultivos en los que funciona",
        value: String(td.crops).trim(),
        icon: <Sprout size={16} className="text-emerald-600" />,
      });
    }
    if (td.pests || td.targetPests) {
      const pestsVal = String(td.pests || td.targetPests).trim();
      if (pestsVal) {
        technicalItems.push({
          label: "Plagas o Enfermedades que controla",
          value: pestsVal,
          icon: <Bug size={16} className="text-rose-600" />,
        });
      }
    }
    if (td.applicationMethod || td.usage) {
      const usageVal = String(td.applicationMethod || td.usage).trim();
      if (usageVal) {
        technicalItems.push({
          label: "Forma de Uso / Aplicación",
          value: usageVal,
          icon: <Activity size={16} className="text-purple-600" />,
        });
      }
    }
    if (td.indications || td.veterinaryIndications) {
      const indVal = String(td.indications || td.veterinaryIndications).trim();
      if (indVal) {
        technicalItems.push({
          label: "Indicaciones Veterinarias",
          value: indVal,
          icon: <Stethoscope size={16} className="text-blue-600" />,
        });
      }
    }
    if (td.withdrawalPeriod || td.periodoCarencia) {
      const carencia = String(td.withdrawalPeriod || td.periodoCarencia).trim();
      if (carencia) {
        technicalItems.push({
          label: "Periodo de Retiro / Carencia",
          value: carencia,
          icon: <ShieldAlert size={16} className="text-amber-600" />,
        });
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[88vh] flex flex-col p-0 overflow-hidden bg-[var(--card)] border-[var(--border)] text-[var(--text-main)]">
        <DialogHeader className="p-5 border-b border-[var(--border)] bg-[var(--bg)]/50">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`size-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                  isAgro
                    ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                    : isVet
                    ? "bg-blue-500/10 text-blue-600 border border-blue-500/20"
                    : "bg-teal-500/10 text-teal-600 border border-teal-500/20"
                }`}
              >
                {isAgro ? (
                  <Sprout size={24} />
                ) : isVet ? (
                  <Stethoscope size={24} />
                ) : (
                  <FlaskConical size={24} />
                )}
              </div>
              <div>
                <DialogTitle className="text-lg font-black leading-tight text-[var(--text-main)]">
                  {product.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-[var(--text-sec)] mt-0.5 flex flex-wrap items-center gap-2">
                  {product.internalCode && (
                    <span className="font-mono font-medium">
                      Cód: {product.internalCode}
                    </span>
                  )}
                  {brandName && <span>· Marca: {brandName}</span>}
                  {categoryName && <span>· Cat: {categoryName}</span>}
                </DialogDescription>
              </div>
            </div>
            <div className="shrink-0">
              <Badge
                variant="outline"
                className={`font-black uppercase text-[10px] tracking-wider px-2.5 py-1 ${
                  isAgro
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : isVet
                    ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                    : "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30"
                }`}
              >
                {isAgro
                  ? "Agroservicio"
                  : isVet
                  ? "Veterinaria"
                  : "Ficha Técnica"}
              </Badge>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {technicalItems.length === 0 && !product.description?.trim() && !product.technicalNotes?.trim() ? (
            <div className="p-8 text-center text-[var(--text-sec)]">
              <Info size={32} className="mx-auto mb-2 opacity-40" />
              <p className="text-sm font-medium">
                No hay información técnica detallada registrada para este producto.
              </p>
            </div>
          ) : (
            <>
              {/* Grilla de atributos técnicos */}
              {technicalItems.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {technicalItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 flex flex-col justify-between"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-sec)] flex items-center gap-1.5 mb-1">
                        {item.icon} {item.label}
                      </span>
                      <p className="text-xs font-bold text-[var(--text-main)] break-words">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Indicaciones / Notas técnicas */}
              {product.technicalNotes?.trim() && (
                <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/30 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-sec)] flex items-center gap-1.5">
                    <FileText size={14} className="text-[var(--primary)]" />{" "}
                    Indicaciones / Notas Técnicas
                  </span>
                  <p className="text-xs text-[var(--text-main)] whitespace-pre-wrap leading-relaxed">
                    {product.technicalNotes.trim()}
                  </p>
                </div>
              )}

              {/* Descripción general */}
              {product.description?.trim() && (
                <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/20 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-sec)] flex items-center gap-1.5">
                    <Info size={14} className="text-slate-500" /> Descripción
                  </span>
                  <p className="text-xs text-[var(--text-sec)] whitespace-pre-wrap leading-relaxed">
                    {product.description.trim()}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="p-3 border-t border-[var(--border)] bg-[var(--bg)]/40 flex justify-end">
          <Button
            variant="default"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="font-bold px-5"
          >
            Cerrar Ficha
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
