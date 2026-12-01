import React, { useState, useMemo } from 'react';
import { Tag as TagIcon, Plus, X, Check, Pencil, Trash2, Search, Loader2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { QuoteTag, quotesService } from '../../services/quotes.service';
import { toast } from 'sonner';

const PRESET_COLORS = [
  '#ef4444', // Rojo (Urgente)
  '#f59e0b', // Ámbar (Pendiente)
  '#10b981', // Esmeralda (Recoger / Listo)
  '#3b82f6', // Azul (Estándar)
  '#8b5cf6', // Violeta
  '#ec4899', // Rosa
  '#06b6d4', // Cian
  '#64748b', // Gris (No urgente)
];

export function QuoteTagBadge({
  tag,
  onRemove,
  size = 'sm',
}: {
  tag: QuoteTag;
  onRemove?: () => void;
  size?: 'xs' | 'sm';
}) {
  const color = tag.color || '#3b82f6';
  return (
    <span
      className={
        size === 'xs'
          ? 'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-tight border leading-none'
          : 'inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-bold tracking-tight border leading-none'
      }
      style={{
        backgroundColor: `${color}18`,
        borderColor: `${color}55`,
        color,
      }}
    >
      <span
        className={size === 'xs' ? 'size-1.5 rounded-full shrink-0' : 'size-2 rounded-full shrink-0'}
        style={{ backgroundColor: color }}
      />
      <span>{tag.name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 p-0.5 transition-colors cursor-pointer"
          title={`Quitar etiqueta ${tag.name}`}
        >
          <X size={size === 'xs' ? 10 : 12} />
        </button>
      )}
    </span>
  );
}

interface QuoteTagSelectorProps {
  availableTags: QuoteTag[];
  selectedTagIds: number[];
  onChange: (tagIds: number[]) => void | Promise<void>;
  onTagsCatalogChanged: () => void | Promise<void>;
  buttonLabel?: string;
  disabled?: boolean;
  saving?: boolean;
  emptyText?: string;
}

export function QuoteTagSelector({
  availableTags,
  selectedTagIds,
  onChange,
  onTagsCatalogChanged,
  buttonLabel = 'Añadir etiqueta',
  disabled = false,
  saving = false,
  emptyText = 'Sin etiquetas asignadas',
}: QuoteTagSelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [newColor, setNewColor] = useState(PRESET_COLORS[3]);
  const [creating, setCreating] = useState(false);

  // Estado de edición inline de una etiqueta existente
  const [editingTagId, setEditingTagId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(PRESET_COLORS[3]);
  const [busyTagId, setBusyTagId] = useState<number | null>(null);

  const selectedTags = useMemo(
    () =>
      selectedTagIds
        .map((id) => availableTags.find((t) => t.id === id))
        .filter((t): t is QuoteTag => Boolean(t)),
    [selectedTagIds, availableTags],
  );

  const filteredTags = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return availableTags;
    return availableTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [availableTags, search]);

  const exactMatchExists = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return availableTags.some((t) => t.name.trim().toLowerCase() === q);
  }, [availableTags, search]);

  const toggleTag = (tagId: number) => {
    if (disabled || saving) return;
    const exists = selectedTagIds.includes(tagId);
    const next = exists
      ? selectedTagIds.filter((id) => id !== tagId)
      : [...selectedTagIds, tagId];
    onChange(next);
  };

  const handleCreateTag = async () => {
    const clean = search.trim();
    if (clean.length < 2) {
      toast.error('Escribe al menos 2 caracteres para la etiqueta');
      return;
    }
    setCreating(true);
    try {
      const created = await quotesService.createTag({
        name: clean.toUpperCase(),
        color: newColor,
      });
      await onTagsCatalogChanged();
      if (!selectedTagIds.includes(created.id)) {
        await onChange([...selectedTagIds, created.id]);
      }
      setSearch('');
      toast.success(`Etiqueta "${created.name}" creada y asignada`);
    } catch (e: any) {
      toast.error(e?.message || 'No se pudo crear la etiqueta');
    } finally {
      setCreating(false);
    }
  };

  const handleStartEdit = (tag: QuoteTag, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingTagId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color || PRESET_COLORS[3]);
  };

  const handleSaveEdit = async (tagId: number) => {
    const clean = editName.trim();
    if (clean.length < 2) {
      toast.error('El nombre debe tener al menos 2 caracteres');
      return;
    }
    setBusyTagId(tagId);
    try {
      await quotesService.updateTag(tagId, { name: clean.toUpperCase(), color: editColor });
      await onTagsCatalogChanged();
      setEditingTagId(null);
      toast.success('Etiqueta actualizada');
    } catch (e: any) {
      toast.error(e?.message || 'No se pudo actualizar la etiqueta');
    } finally {
      setBusyTagId(null);
    }
  };

  const handleDeleteTag = async (tag: QuoteTag, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`¿Eliminar la etiqueta "${tag.name}"? Se quitará de las cotizaciones que la tengan asignada.`)) {
      return;
    }
    setBusyTagId(tag.id);
    try {
      await quotesService.deleteTag(tag.id);
      if (selectedTagIds.includes(tag.id)) {
        await onChange(selectedTagIds.filter((id) => id !== tag.id));
      }
      await onTagsCatalogChanged();
      toast.success(`Etiqueta "${tag.name}" eliminada`);
    } catch (e: any) {
      toast.error(e?.message || 'No se pudo eliminar la etiqueta');
    } finally {
      setBusyTagId(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {selectedTags.length > 0 ? (
        selectedTags.map((tag) => (
          <QuoteTagBadge
            key={tag.id}
            tag={tag}
            onRemove={disabled || saving ? undefined : () => toggleTag(tag.id)}
          />
        ))
      ) : (
        <span className="text-xs text-[var(--text-sec)] italic">{emptyText}</span>
      )}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || saving}
            className="h-7 px-2.5 text-xs font-bold gap-1.5 border-dashed border-[var(--primary)]/50 text-[var(--primary)] hover:bg-[var(--primary)]/10 cursor-pointer"
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <TagIcon size={12} />}
            {buttonLabel}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-80 p-3 bg-[var(--card)] border-[var(--border)] shadow-xl z-[80]"
          align="start"
        >
          <div className="space-y-3">
            {/* Buscador */}
            <div className="relative">
              <Search
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-sec)] pointer-events-none"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar o crear etiqueta..."
                className="pl-8 h-8 text-xs bg-[var(--bg)] border-[var(--border)]"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !exactMatchExists && search.trim().length >= 2) {
                    e.preventDefault();
                    handleCreateTag();
                  }
                }}
              />
            </div>

            {/* Lista de etiquetas */}
            <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
              {filteredTags.length === 0 ? (
                <p className="text-xs text-center text-[var(--text-sec)] py-3">
                  No se encontraron etiquetas
                </p>
              ) : (
                filteredTags.map((tag) => {
                  const isSelected = selectedTagIds.includes(tag.id);
                  const isEditing = editingTagId === tag.id;
                  const isBusy = busyTagId === tag.id;

                  if (isEditing) {
                    return (
                      <div
                        key={tag.id}
                        className="p-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="h-7 text-xs bg-[var(--card)]"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveEdit(tag.id);
                            } else if (e.key === 'Escape') {
                              setEditingTagId(null);
                            }
                          }}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {PRESET_COLORS.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setEditColor(c)}
                                className="size-4 rounded-full transition-transform cursor-pointer"
                                style={{
                                  backgroundColor: c,
                                  outline: editColor === c ? `2px solid ${c}` : 'none',
                                  outlineOffset: '2px',
                                }}
                              />
                            ))}
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => setEditingTagId(null)}
                            >
                              Cancelar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              className="h-6 px-2 text-[11px] bg-[var(--primary)] text-white"
                              onClick={() => handleSaveEdit(tag.id)}
                            >
                              {isBusy ? <Loader2 size={11} className="animate-spin" /> : 'Guardar'}
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={tag.id}
                      onClick={() => toggleTag(tag.id)}
                      className="group flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[var(--bg)] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="size-4 rounded border flex items-center justify-center shrink-0 transition-colors"
                          style={{
                            backgroundColor: isSelected ? tag.color : 'transparent',
                            borderColor: isSelected ? tag.color : 'var(--border)',
                            color: '#ffffff',
                          }}
                        >
                          {isSelected && <Check size={11} strokeWidth={3} />}
                        </span>
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: tag.color }}
                        />
                        <span className="text-xs font-semibold text-[var(--text-main)] truncate">
                          {tag.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleStartEdit(tag, e)}
                          className="p-1 rounded hover:bg-[var(--card)] text-[var(--text-sec)] hover:text-[var(--primary)] cursor-pointer"
                          title="Modificar etiqueta"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleDeleteTag(tag, e)}
                          className="p-1 rounded hover:bg-[var(--card)] text-[var(--text-sec)] hover:text-rose-500 cursor-pointer"
                          title="Eliminar etiqueta"
                        >
                          {isBusy ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Crear nueva etiqueta sin salir */}
            {search.trim().length >= 2 && !exactMatchExists && (
              <div className="pt-2 border-t border-[var(--border)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[var(--text-sec)]">
                    Color para nueva etiqueta
                  </span>
                  <div className="flex items-center gap-1">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewColor(c)}
                        className="size-4 rounded-full transition-transform cursor-pointer"
                        style={{
                          backgroundColor: c,
                          outline: newColor === c ? `2px solid ${c}` : 'none',
                          outlineOffset: '2px',
                        }}
                      />
                    ))}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={creating}
                  onClick={handleCreateTag}
                  className="w-full h-8 text-xs font-bold bg-[var(--primary)] text-white hover:bg-[var(--primary)]/90 gap-1.5 cursor-pointer"
                >
                  {creating ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                  Crear “{search.trim().toUpperCase()}”
                </Button>
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
