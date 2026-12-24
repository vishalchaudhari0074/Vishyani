import { useState } from "react";
import type { Category } from "../../types";
import { ConfirmModal } from "../ui/ConfirmModal";

interface Props {
  categories: Category[];
  initialCategory?: Category;
  linkedItemCount?: number;
  onSave: (category: Partial<Category>) => Promise<{ success: boolean; error?: string }>;
  onDelete?: (categoryId: string) => Promise<{ success: boolean; error?: string }>;
  onClose: () => void;
}

const PRESET_ICONS = [
  "🍔", "🥪", "🍟", "🍜", "🍝", "🧀",
  "☕", "🥤", "🥛", "🍵", "🍹", "🍓",
  "🌯", "🥟", "🧇", "🍰", "🎁", "🍽️",
];

export function CategoryEditorModal({
  categories,
  initialCategory,
  linkedItemCount = 0,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const nextDefaultOrder = categories.reduce(
    (max, cat) => Math.max(max, cat.sortOrder ?? 0),
    0
  ) + 1;

  const [name, setName] = useState(initialCategory?.name || "");
  const [icon, setIcon] = useState(initialCategory?.icon || "🍽️");
  const [sortOrder, setSortOrder] = useState<string>(
    initialCategory?.sortOrder !== undefined ? String(initialCategory.sortOrder) : String(nextDefaultOrder)
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 50) {
      setError("Category name must be between 2 and 50 characters.");
      return;
    }

    const duplicate = categories.find(
      (c) => c.name.trim().toLowerCase() === trimmedName.toLowerCase() && c.id !== initialCategory?.id
    );
    if (duplicate) {
      setError(`A category named "${duplicate.name}" already exists.`);
      return;
    }

    const parsedOrder = Number(sortOrder);
    if (!Number.isFinite(parsedOrder) || parsedOrder < 0) {
      setError("Display order must be 0 or greater.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onSave({
        id: initialCategory?.id,
        name: trimmedName,
        icon: icon.trim() || "🍽️",
        sortOrder: Math.floor(parsedOrder),
      });

      if (result.success) {
        onClose();
      } else {
        setError(result.error || "Could not save category.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const handleDeleteClick = () => {
    if (!initialCategory || !onDelete || linkedItemCount > 0 || isSubmitting) return;
    setConfirmDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!initialCategory || !onDelete) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await onDelete(initialCategory.id);
      setConfirmDeleteOpen(false);
      if (result.success) {
        onClose();
      } else {
        setError(result.error || "Could not delete category.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 animate-[fadeIn_0.2s_ease] bg-[rgba(6,9,20,0.5)]"
        onClick={onClose}
      />
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-0 left-1/2 z-50 flex max-h-[90vh] w-full max-w-[480px] -translate-x-1/2 flex-col rounded-t-[20px] bg-white shadow-[0_-10px_40px_rgba(0,0,0,0.25)]"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-slate-200" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 pb-3 pt-3">
          <h2 className="font-display text-lg font-bold text-navy">
            {initialCategory ? "Edit Category" : "Add Category"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-[32px] w-[32px] items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-500 hover:bg-slate-200"
          >
            ✕
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Category Name *
            </label>
            <input
              type="text"
              required
              maxLength={50}
              placeholder="e.g. Smoothie"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Icon (Emoji)
              </label>
              <input
                type="text"
                maxLength={8}
                placeholder="🍽️"
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-center text-lg focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Display Order *
              </label>
              <input
                type="number"
                min={0}
                required
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Quick Icon Picker
            </div>
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-100 bg-slate-50 p-2.5">
              {PRESET_ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setIcon(emoji)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg text-base transition-all ${
                    icon === emoji
                      ? "bg-blueink text-white shadow-sm scale-105"
                      : "bg-white border border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Lower display order numbers appear first on the customer menu.
            </p>
          </div>

          {initialCategory && linkedItemCount > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              This category currently has <strong>{linkedItemCount}</strong> menu item
              {linkedItemCount > 1 ? "s" : ""}. Reassign or delete those items before deleting this category.
            </div>
          )}

          {/* Actions */}
          <div className="mt-4 flex gap-2 pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-xl bg-blueink py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-60"
            >
              {isSubmitting ? "Saving..." : initialCategory ? "Save Category" : "Add Category"}
            </button>
            {initialCategory && onDelete && (
              <button
                type="button"
                disabled={linkedItemCount > 0 || isSubmitting}
                onClick={handleDeleteClick}
                title={
                  linkedItemCount > 0
                    ? "Move or delete items in this category first"
                    : "Delete category"
                }
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Delete
              </button>
            )}
          </div>
        </form>
      </div>
      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Category"
        message={`Are you sure you want to delete the category "${initialCategory?.name || ""}"?`}
        confirmLabel="Delete"
        destructive={true}
        loading={isSubmitting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
