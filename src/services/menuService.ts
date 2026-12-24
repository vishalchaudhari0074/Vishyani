import { supabase, isSupabaseConfigured } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import type { Category, MenuItem } from "../types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(id?: string): boolean {
  return Boolean(id && UUID_REGEX.test(id));
}

function sortCategoriesList(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => {
    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name);
  });
}

export async function fetchCategories(cafeId: string): Promise<Category[]> {
  if (!isValidUuid(cafeId)) return [];
  if (isSpringBackendEnabled) {
    const res = await apiRequest<Category[]>(`/cafes/${cafeId}/menu/categories`);
    if (!res.ok) throw new Error(res.error || "Failed to fetch categories.");
    return sortCategoriesList(res.data || []);
  }
  if (!isSupabaseConfigured || !supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("cafe_id", cafeId)
    .is("archived_at", null)
    .order("display_order", { ascending: true });

  if (error) {
    throw new Error(error.message || "Failed to fetch categories.");
  }

  return sortCategoriesList(
    (data || []).map((item: any) => ({
      id: item.id,
      cafeId: item.cafe_id,
      name: item.name,
      icon: item.icon || "🍽️",
      sortOrder: item.display_order ?? 0,
    }))
  );
}

export async function saveCategory(
  params: {
    franchiseId: string;
    cafeId: string;
    categoryData: Partial<Category>;
  },
  existingCategories: Category[] = []
): Promise<{ success: boolean; category?: Category; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Database connection unavailable." };
  }

  const trimmedName = (params.categoryData.name || "").trim();
  if (trimmedName.length < 2 || trimmedName.length > 60) {
    return { success: false, error: "Category name must be between 2 and 60 characters." };
  }

  const icon = (params.categoryData.icon || "🍽️").trim() || "🍽️";
  const parsedOrder = Number(params.categoryData.sortOrder);
  const sortOrder = Number.isFinite(parsedOrder) && parsedOrder >= 0 ? Math.floor(parsedOrder) : 0;

  const duplicate = existingCategories.find(
    (c) => c.name.trim().toLowerCase() === trimmedName.toLowerCase() && c.id !== params.categoryData.id
  );
  if (duplicate) {
    return { success: false, error: `A category named "${duplicate.name}" already exists.` };
  }

  if (isSpringBackendEnabled) {
    const isUpdate = Boolean(params.categoryData.id && isValidUuid(params.categoryData.id));
    const res = await apiRequest<Category>(
      isUpdate
        ? `/cafes/${params.cafeId}/menu/categories/${params.categoryData.id}`
        : `/cafes/${params.cafeId}/menu/categories`,
      {
        method: isUpdate ? "PUT" : "POST",
        body: { name: trimmedName, icon, sortOrder },
      }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Failed to save category." };
    return { success: true, category: res.data };
  }

  if (params.categoryData.id && isValidUuid(params.categoryData.id)) {
    const { data, error } = await supabase
      .from("categories")
      .update({
        name: trimmedName,
        icon,
        display_order: sortOrder,
      })
      .eq("id", params.categoryData.id)
      .eq("cafe_id", params.cafeId)
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        return { success: false, error: `A category named "${trimmedName}" already exists.` };
      }
      return { success: false, error: error.message || "Failed to update category." };
    }

    return {
      success: true,
      category: {
        id: data.id,
        cafeId: data.cafe_id,
        name: data.name,
        icon: data.icon,
        sortOrder: data.display_order,
      },
    };
  }

  const { data, error } = await supabase
    .from("categories")
    .insert({
      franchise_id: params.franchiseId,
      cafe_id: params.cafeId,
      name: trimmedName,
      icon,
      display_order: sortOrder,
    })
    .select("*")
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return { success: false, error: `A category named "${trimmedName}" already exists.` };
    }
    return { success: false, error: error?.message || "Failed to create category." };
  }

  return {
    success: true,
    category: {
      id: data.id,
      cafeId: data.cafe_id,
      name: data.name,
      icon: data.icon,
      sortOrder: data.display_order,
    },
  };
}

export async function deleteCategory(
  categoryId: string,
  cafeId: string,
  currentMenuItems?: MenuItem[]
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Database connection unavailable." };
  }
  if (!isValidUuid(categoryId)) {
    return { success: false, error: "Invalid category ID." };
  }

  if (isSpringBackendEnabled) {
    const res = await apiRequest<void>(`/cafes/${cafeId}/menu/categories/${categoryId}`, { method: "DELETE" });
    if (!res.ok) return { success: false, error: res.error || "Failed to archive category." };
    return { success: true };
  }

  if (currentMenuItems) {
    const localRefCount = currentMenuItems.filter((item) => item.categoryId === categoryId).length;
    if (localRefCount > 0) {
      return {
        success: false,
        error: `Cannot delete this category because ${localRefCount} menu item${localRefCount > 1 ? "s" : ""} belong to it. Move or delete those items first.`,
      };
    }
  }

  const { count, error: countErr } = await supabase
    .from("menu_items")
    .select("id", { count: "exact", head: true })
    .eq("cafe_id", cafeId)
    .eq("category_id", categoryId)
    .is("archived_at", null);

  if (countErr) {
    return { success: false, error: "Could not verify linked menu items." };
  }

  if ((count ?? 0) > 0) {
    return {
      success: false,
      error: `Cannot delete this category because ${count} menu item${count! > 1 ? "s" : ""} reference it. Move or delete those items first.`,
    };
  }

  // Soft-archive to preserve historical integrity while freeing category name
  const { error: delErr } = await supabase
    .from("categories")
    .update({ archived_at: new Date().toISOString(), is_active: false })
    .eq("id", categoryId)
    .eq("cafe_id", cafeId);

  if (delErr) {
    return { success: false, error: delErr.message || "Failed to archive category." };
  }

  return { success: true };
}

export async function fetchMenuItems(cafeId: string): Promise<MenuItem[]> {
  if (!isValidUuid(cafeId)) return [];
  if (isSpringBackendEnabled) {
    const res = await apiRequest<MenuItem[]>(`/cafes/${cafeId}/menu/items`);
    if (!res.ok) throw new Error(res.error || "Failed to fetch menu items.");
    return res.data || [];
  }
  if (!isSupabaseConfigured || !supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("menu_items")
    .select("*")
    .eq("cafe_id", cafeId)
    .is("archived_at", null)
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(error.message || "Failed to fetch menu items.");
  }

  return (data || []).map((item: any) => ({
    id: item.id,
    cafeId: item.cafe_id,
    categoryId: item.category_id,
    name: item.name,
    description: item.description || "",
    price: Number(item.price),
    isVeg: Boolean(item.is_veg),
    isAvailable: Boolean(item.is_available),
    imageUrl: item.image_url || undefined,
  }));
}

export async function saveMenuItem(
  params: {
    franchiseId: string;
    cafeId: string;
    itemData: Partial<MenuItem>;
  },
  categories: Category[]
): Promise<{ success: boolean; item?: MenuItem; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Database connection unavailable." };
  }

  const trimmedName = (params.itemData.name || "").trim();
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    return { success: false, error: "Item name must be between 2 and 100 characters." };
  }

  const parsedPrice = Number(params.itemData.price);
  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
    return { success: false, error: "Price must be a valid amount greater than 0." };
  }
  const normalizedPrice = Math.round(parsedPrice * 100) / 100;

  const targetCategoryId = params.itemData.categoryId || categories[0]?.id || "";
  if (!isValidUuid(targetCategoryId) || (categories.length > 0 && !categories.some((c) => c.id === targetCategoryId))) {
    return { success: false, error: "Please select a valid category." };
  }

  const trimmedImageUrl = params.itemData.imageUrl?.trim() || undefined;
  if (trimmedImageUrl) {
    try {
      const parsedUrl = new URL(trimmedImageUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        return { success: false, error: "Image URL must start with http:// or https://." };
      }
    } catch {
      return { success: false, error: "Please enter a valid image URL." };
    }
  }

  if (isSpringBackendEnabled) {
    const isUpdate = Boolean(params.itemData.id && isValidUuid(params.itemData.id));
    const res = await apiRequest<MenuItem>(
      isUpdate
        ? `/cafes/${params.cafeId}/menu/items/${params.itemData.id}`
        : `/cafes/${params.cafeId}/menu/items`,
      {
        method: isUpdate ? "PUT" : "POST",
        body: {
          categoryId: targetCategoryId,
          name: trimmedName,
          description: (params.itemData.description || "").trim(),
          price: normalizedPrice,
          isVeg: params.itemData.isVeg ?? true,
          isAvailable: params.itemData.isAvailable ?? true,
          imageUrl: trimmedImageUrl || null,
        },
      }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Failed to save menu item." };
    return { success: true, item: res.data };
  }

  if (params.itemData.id && isValidUuid(params.itemData.id)) {
    const { data, error } = await supabase
      .from("menu_items")
      .update({
        name: trimmedName,
        description: (params.itemData.description || "").trim(),
        price: normalizedPrice,
        category_id: targetCategoryId,
        is_veg: params.itemData.isVeg ?? true,
        is_available: params.itemData.isAvailable ?? true,
        image_url: trimmedImageUrl || null,
      })
      .eq("id", params.itemData.id)
      .eq("cafe_id", params.cafeId)
      .select("*")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        return { success: false, error: `An item named "${trimmedName}" already exists in this category.` };
      }
      return { success: false, error: error?.message || "Failed to update menu item." };
    }

    return {
      success: true,
      item: {
        id: data.id,
        cafeId: data.cafe_id,
        categoryId: data.category_id,
        name: data.name,
        description: data.description || "",
        price: Number(data.price),
        isVeg: Boolean(data.is_veg),
        isAvailable: Boolean(data.is_available),
        imageUrl: data.image_url || undefined,
      },
    };
  }

  const { data, error } = await supabase
    .from("menu_items")
    .insert({
      franchise_id: params.franchiseId,
      cafe_id: params.cafeId,
      name: trimmedName,
      description: (params.itemData.description || "").trim(),
      price: normalizedPrice,
      category_id: targetCategoryId,
      is_veg: params.itemData.isVeg ?? true,
      is_available: params.itemData.isAvailable ?? true,
      image_url: trimmedImageUrl || null,
    })
    .select("*")
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return { success: false, error: `An item named "${trimmedName}" already exists in this category.` };
    }
    return { success: false, error: error?.message || "Failed to create menu item." };
  }

  return {
    success: true,
    item: {
      id: data.id,
      cafeId: data.cafe_id,
      categoryId: data.category_id,
      name: data.name,
      description: data.description || "",
      price: Number(data.price),
      isVeg: Boolean(data.is_veg),
      isAvailable: Boolean(data.is_available),
      imageUrl: data.image_url || undefined,
    },
  };
}

export async function deleteMenuItem(itemId: string, cafeId: string): Promise<{ success: boolean; error?: string }> {
  if (!isValidUuid(itemId)) {
    return { success: false, error: "Invalid menu item or database unavailable." };
  }
  if (isSpringBackendEnabled) {
    const res = await apiRequest<void>(`/cafes/${cafeId}/menu/items/${itemId}`, { method: "DELETE" });
    if (!res.ok) return { success: false, error: res.error || "Failed to delete menu item." };
    return { success: true };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Invalid menu item or database unavailable." };
  }

  // Soft-archive so historical order_items references remain intact
  const { error } = await supabase
    .from("menu_items")
    .update({ archived_at: new Date().toISOString(), is_available: false })
    .eq("id", itemId)
    .eq("cafe_id", cafeId);

  if (error) {
    return { success: false, error: error.message || "Failed to delete menu item." };
  }
  return { success: true };
}
