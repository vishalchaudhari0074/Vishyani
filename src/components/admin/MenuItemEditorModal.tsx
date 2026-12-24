import { useState } from "react";
import type { MenuItem, Category } from "../../types";
import { uploadCafeAsset } from "../../services/cafeSettingsService";
import { ConfirmModal } from "../ui/ConfirmModal";

interface Props {
  franchiseId: string;
  cafeId: string;
  currencySymbol?: string;
  categories: Category[];
  existingItems?: MenuItem[];
  initialItem?: MenuItem;
  onSave: (item: Partial<MenuItem>) => Promise<{ success: boolean; error?: string } | void>;
  onDelete?: (itemId: string) => Promise<void> | void;
  onClose: () => void;
}

export function MenuItemEditorModal({
  franchiseId,
  cafeId,
  currencySymbol = "₹",
  categories,
  existingItems = [],
  initialItem,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const [name, setName] = useState(initialItem?.name || "");
  const [categoryId, setCategoryId] = useState(initialItem?.categoryId || categories[0]?.id || "");
  const [description, setDescription] = useState(initialItem?.description || "");
  const [price, setPrice] = useState(initialItem?.price ? String(initialItem.price) : "");
  const [imageUrl, setImageUrl] = useState(initialItem?.imageUrl || "");
  const [isVeg, setIsVeg] = useState(initialItem?.isVeg ?? true);
  const [isAvailable, setIsAvailable] = useState(initialItem?.isAvailable ?? true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setIsUploading(true);
    try {
      const res = await uploadCafeAsset({ franchiseId, cafeId, folder: "menu", file });
      if (res.success && res.publicUrl) {
        setImageUrl(res.publicUrl);
      } else {
        setError(res.error || "Image upload failed.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setError("Item name must be between 2 and 100 characters.");
      return;
    }

    if (!categoryId || !categories.some((c) => c.id === categoryId)) {
      setError("Please select a valid category.");
      return;
    }

    const parsedPrice = parseFloat(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError(`Price must be greater than ${currencySymbol}0.`);
      return;
    }

    const trimmedImageUrl = imageUrl.trim();
    if (trimmedImageUrl) {
      try {
        const url = new URL(trimmedImageUrl);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          setError("Image URL must start with http:// or https://.");
          return;
        }
      } catch {
        setError("Please enter a valid image URL.");
        return;
      }
    }

    const duplicate = existingItems.find(
      (m) =>
        m.categoryId === categoryId &&
        m.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
        m.id !== initialItem?.id
    );
    if (duplicate) {
      setError(`An item named "${duplicate.name}" already exists in this category.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onSave({
        id: initialItem?.id,
        name: trimmedName,
        categoryId,
        description: description.trim(),
        price: Math.round(parsedPrice * 100) / 100,
        imageUrl: trimmedImageUrl || undefined,
        isVeg,
        isAvailable,
      });

      if (result && !result.success) {
        setError(result.error || "Failed to save menu item.");
        return;
      }
      onClose();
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
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-0 left-1/2 z-50 flex max-h-[90vh] w-full max-w-[480px] -translate-x-1/2 flex-col rounded-t-[20px] bg-white shadow-[0_-10px_40px_rgba(0,0,0,0.25)]"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-slate-200" />

        <div className="flex items-center justify-between border-b border-slate-100 px-5 pb-3 pt-3">
          <h2 className="font-display text-lg font-bold text-navy">
            {initialItem ? "Edit Food Item" : "Add Food Item"}
          </h2>
          <button
            aria-label="Close modal"
            onClick={onClose}
            className="flex h-[32px] w-[32px] items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-500 hover:bg-slate-200"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="item-name" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Item Name *
            </label>
            <input
              id="item-name"
              type="text"
              required
              placeholder="e.g. Veg Supreme Burger"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="item-category" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Category *
              </label>
              <select
                id="item-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="item-price" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Price ({currencySymbol}) *
              </label>
              <input
                id="item-price"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="120"
                value={price}
                onChange={(e) => {
                  setPrice(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="item-desc" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Description
            </label>
            <textarea
              id="item-desc"
              rows={2}
              placeholder="Short description of ingredients..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="item-image-url" className="block text-xs font-bold uppercase tracking-wider text-slate-600">
              Image URL or Upload (Optional)
            </label>
            <input
              id="item-image-url"
              type="url"
              placeholder="https://..."
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <div className="flex items-center gap-3">
              <label className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                {isUploading ? "Uploading..." : "📷 Upload Image"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileUpload}
                  disabled={isUploading}
                  className="hidden"
                />
              </label>
              {imageUrl && (
                <img src={imageUrl} alt="Preview" className="h-9 w-9 rounded-lg object-cover border border-slate-200" />
              )}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3">
            <label htmlFor="item-is-veg" className="text-xs font-bold text-slate-700">
              Vegetarian Item
            </label>
            <input
              id="item-is-veg"
              type="checkbox"
              checked={isVeg}
              onChange={(e) => setIsVeg(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-blueink focus:ring-blueink"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3">
            <div>
              <label htmlFor="item-is-available" className="text-xs font-bold text-slate-700 block">
                Available for Ordering
              </label>
              <div className="text-[11px] text-slate-400">If unchecked, displays "Currently Unavailable"</div>
            </div>
            <input
              id="item-is-available"
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-blueink focus:ring-blueink"
            />
          </div>

          <div className="mt-4 flex gap-2 pt-2">
            <button
              type="submit"
              disabled={isSubmitting || isUploading}
              className="flex-1 rounded-xl bg-blueink py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-60"
            >
              {isSubmitting ? "Saving..." : initialItem ? "Save Changes" : "Add Food Item"}
            </button>
            {initialItem && onDelete && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmDeleteOpen(true)}
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 hover:bg-rose-100 disabled:opacity-60"
              >
                Delete
              </button>
            )}
          </div>
        </form>
      </div>
      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Menu Item"
        message={`Are you sure you want to delete "${initialItem?.name || "this menu item"}"? Historical order records will remain intact.`}
        confirmLabel="Delete"
        destructive={true}
        loading={isSubmitting}
        onConfirm={async () => {
          if (!initialItem || !onDelete) return;
          setIsSubmitting(true);
          try {
            await onDelete(initialItem.id);
            setConfirmDeleteOpen(false);
            onClose();
          } finally {
            setIsSubmitting(false);
          }
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
