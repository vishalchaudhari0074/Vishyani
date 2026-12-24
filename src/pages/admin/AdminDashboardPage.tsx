import { lazy, Suspense, useState, useEffect, useMemo, useRef, useCallback } from "react";
import { PortalLayout, type NavItem } from "../../components/layout/PortalLayout";
import { supabase } from "../../services/supabaseClient";
import { fetchCafeOrders, updateOrderStatus, deleteOrder } from "../../services/orderService";
import {
  fetchMenuItems,
  fetchCategories,
  saveMenuItem,
  deleteMenuItem,
  saveCategory,
  deleteCategory,
} from "../../services/menuService";
import { fetchAllRewardRequests } from "../../services/rewardService";
import { fetchCafeTablesWithQR } from "../../services/tableQrService";
import { fetchCafeActivityLogs, fetchCafeDetailsAndSettings } from "../../services/cafeSettingsService";
import {
  fetchPersistentNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../services/notificationService";
import { logoutAdmin } from "../../services/authService";
import type { BrandTheme } from "../../utils/themeUtils";
import type { OrderDetails, OrderStatus, MenuItem, Category } from "../../types";
import type {
  ActivityLogRecord,
  AuthContextResponse,
  CafeTableWithQR,
  StaffPermissions,
} from "../../types/saas";

import { OrderDetailsModal } from "../../components/admin/OrderDetailsModal";
import { MenuItemEditorModal } from "../../components/admin/MenuItemEditorModal";
import { CategoryEditorModal } from "../../components/admin/CategoryEditorModal";
import { NotificationPanel, type AdminNotification } from "../../components/admin/NotificationPanel";
import { NewOrderModal } from "../../components/admin/NewOrderModal";
import { TablesAndQRTab } from "../../components/admin/TablesAndQRTab";
import { CafeSettingsTab } from "../../components/admin/CafeSettingsTab";
import { CafeStaffTab } from "../../components/admin/CafeStaffTab";
import { ConfirmModal } from "../../components/ui/ConfirmModal";
import { SpotlightCard } from "../../components/ui/SpotlightCard";
import { useToast } from "../../components/ui/ToastProvider";
import alarmSound from "../../assets/alarm_classic.mp3";
import {
  getTodayDateString,
  getYesterdayDateString,
  getOrderDateString,
  formatFriendlyDate,
  formatOrderDateTime,
} from "../../utils/dateUtils";

const RewardsAdminTab = lazy(() =>
  import("../../components/admin/RewardsAdminTab").then((m) => ({ default: m.RewardsAdminTab }))
);
const SalesReportTab = lazy(() =>
  import("../../components/admin/SalesReportTab").then((m) => ({ default: m.SalesReportTab }))
);

interface Props {
  authContext: AuthContextResponse;
  onRefreshAuth: () => Promise<void>;
  onLoggedOut: () => void;
  onOpenQRCodes: (cafeId: string, canManageQr: boolean) => void;
}

type CafeAdminTab =
  | "dashboard"
  | "orders"
  | "tables"
  | "menu"
  | "history"
  | "rewards"
  | "sales_report"
  | "settings"
  | "staff"
  | "logs";

const statusColors: Record<OrderStatus, { bg: string; text: string }> = {
  New: { bg: "bg-amber-100", text: "text-amber-800" },
  Accepted: { bg: "bg-blue-100", text: "text-blue-800" },
  Preparing: { bg: "bg-purple-100", text: "text-purple-800" },
  Ready: { bg: "bg-teal-100", text: "text-teal-800" },
  Completed: { bg: "bg-emerald-100", text: "text-emerald-800" },
  Cancelled: { bg: "bg-rose-100", text: "text-rose-800" },
};

export function AdminDashboardPage({
  authContext,
  onRefreshAuth,
  onLoggedOut,
  onOpenQRCodes,
}: Props) {
  const cafeCtx = authContext.cafes?.[0];
  const [activeTab, setActiveTab] = useState<CafeAdminTab>("dashboard");
  const [orders, setOrders] = useState<OrderDetails[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tables, setTables] = useState<CafeTableWithQR[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [currencySymbol, setCurrencySymbol] = useState("₹");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cafeLogoUrl, setCafeLogoUrl] = useState<string | null>(cafeCtx?.logo_url || null);
  const [cafeTheme, setCafeTheme] = useState<BrandTheme>(() => ({
    primaryColor: cafeCtx?.branding_config?.primary_color,
    accentColor: cafeCtx?.branding_config?.accent_color,
    highlightColor: cafeCtx?.branding_config?.highlight_color,
    paperColor: cafeCtx?.branding_config?.paper_color,
  }));
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [menuFeedback, setMenuFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [todayDateStr, setTodayDateStr] = useState<string>(getTodayDateString());
  const todayDateStrRef = useRef<string>(todayDateStr);
  useEffect(() => {
    todayDateStrRef.current = todayDateStr;
  }, [todayDateStr]);

  const notifStorageKey = cafeCtx ? `cafora_admin_notifs_${cafeCtx.cafe_id}` : "cafora_admin_notifs";
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  const previousOrdersRef = useRef<Map<string, OrderDetails>>(new Map());
  const processedEventIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef(true);

  const [pendingNewOrderModalQueue, setPendingNewOrderModalQueue] = useState<OrderDetails[]>([]);
  const [confirmDeleteOrderTarget, setConfirmDeleteOrderTarget] = useState<OrderDetails | null>(null);
  const [historyVisibleCount, setHistoryVisibleCount] = useState(25);
  const toast = useToast();
  const alarmAudioRef = useRef<HTMLAudioElement | null>(null);

  // Modals & Filters
  const [selectedOrder, setSelectedOrder] = useState<OrderDetails | null>(null);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | "new" | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | "new" | null>(null);
  const [historySearch, setHistorySearch] = useState("");
  const [historyDateFilter, setHistoryDateFilter] = useState<string>("all");
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>("all");

  const can = useCallback(
    (perm: keyof StaffPermissions, moduleKey?: string): boolean => {
      if (!cafeCtx) return false;
      const roleAllowed = cafeCtx.role === "cafe_admin" || Boolean(cafeCtx.permissions?.[perm]);
      const moduleAllowed = moduleKey ? Boolean(cafeCtx.features?.[moduleKey]) : true;
      return roleAllowed && moduleAllowed;
    },
    [cafeCtx]
  );

  const startAlarmLoop = useCallback(() => {
    if (!soundEnabled) return;
    try {
      if (!alarmAudioRef.current) {
        alarmAudioRef.current = new Audio(alarmSound || "/Audio/alarm_classic.mp3");
      }
      alarmAudioRef.current.loop = true;
      alarmAudioRef.current.volume = 1.0;
      alarmAudioRef.current.play().catch(() => {});
    } catch {
      // Ignore autoplay errors
    }
  }, [soundEnabled]);

  const stopAlarmLoop = useCallback(() => {
    if (alarmAudioRef.current) {
      try {
        alarmAudioRef.current.pause();
        alarmAudioRef.current.currentTime = 0;
      } catch {
        // Ignore audio errors
      }
    }
  }, []);

  useEffect(() => {
    if (pendingNewOrderModalQueue.length > 0) {
      startAlarmLoop();
    } else {
      stopAlarmLoop();
    }
  }, [pendingNewOrderModalQueue.length, startAlarmLoop, stopAlarmLoop]);

  useEffect(() => () => stopAlarmLoop(), [stopAlarmLoop]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(notifStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.date === todayDateStr && Array.isArray(parsed.notifications)) {
        setNotifications(parsed.notifications);
      }
    } catch {
      // ignore
    }
  }, [notifStorageKey, todayDateStr]);

  useEffect(() => {
    try {
      localStorage.setItem(
        notifStorageKey,
        JSON.stringify({ date: todayDateStr, notifications })
      );
    } catch {
      // ignore
    }
  }, [notifStorageKey, todayDateStr, notifications]);

  const loadAllData = useCallback(
    async (showLoader = false) => {
      if (!cafeCtx) return;
      if (showLoader) setLoading(true);
      setErrorMessage(null);

      try {
        const [detailsRes, ordersRes, itemsRes, catsRes, tblsRes] = await Promise.all([
          fetchCafeDetailsAndSettings(cafeCtx.cafe_id),
          can("orders") || can("reports", "sales_reports")
            ? fetchCafeOrders(cafeCtx.cafe_id, { limit: 400 })
            : Promise.resolve([]),
          can("menu") ? fetchMenuItems(cafeCtx.cafe_id) : Promise.resolve([]),
          can("menu") ? fetchCategories(cafeCtx.cafe_id) : Promise.resolve([]),
          can("tables") || can("qr") ? fetchCafeTablesWithQR(cafeCtx.cafe_id) : Promise.resolve([]),
        ]);

        setCurrencySymbol(detailsRes.settings.currency_symbol || "₹");
        setSoundEnabled(detailsRes.settings.sound_alarm_enabled);
        setCafeLogoUrl(detailsRes.cafe.logo_url || null);
        setCafeTheme({
          primaryColor: detailsRes.settings.primary_color,
          accentColor: detailsRes.settings.accent_color,
          highlightColor: detailsRes.settings.highlight_color,
          paperColor: (detailsRes.settings.qr_card_config as { paper_color?: string } | undefined)?.paper_color,
        });
        setMenuItems(itemsRes);
        setCategories(catsRes);
        setTables(tblsRes);

        const activeTodayStr = todayDateStrRef.current;
        const todayOnly = ordersRes.filter((o) => getOrderDateString(o) === activeTodayStr);

        if (isInitialLoadRef.current) {
          todayOnly.forEach((o) => {
            previousOrdersRef.current.set(o.orderId, o);
          });
          const pendingNew = todayOnly.filter((o) => o.status === "New");
          if (pendingNew.length > 0 && can("orders")) {
            setPendingNewOrderModalQueue(pendingNew);
          }
          isInitialLoadRef.current = false;
        } else if (can("orders")) {
          const newArrivals: OrderDetails[] = [];
          const newNotifs: AdminNotification[] = [];

          todayOnly.forEach((o) => {
            const prev = previousOrdersRef.current.get(o.orderId);
            const eventId = `order_${o.orderId}`;
            if (!prev && o.status === "New" && !processedEventIdsRef.current.has(eventId)) {
              processedEventIdsRef.current.add(eventId);
              newArrivals.push(o);
              newNotifs.push({
                id: `${eventId}_${Date.now()}`,
                type: "new_order",
                orderId: o.orderId,
                tableNumber: o.tableNumber,
                customerName: o.customer.name,
                amount: o.totalAmount,
                itemsCount: o.lines.reduce((s, l) => s + l.quantity, 0),
                timestamp: o.orderTime,
                createdAt: Date.now(),
                isUnread: true,
              });
            }
            previousOrdersRef.current.set(o.orderId, o);
          });

          if (newArrivals.length > 0) {
            setPendingNewOrderModalQueue((q) => {
              const ids = new Set(q.map((x) => x.orderId));
              return [...q, ...newArrivals.filter((a) => !ids.has(a.orderId))];
            });
          }
          if (newNotifs.length > 0) {
            setNotifications((prev) => [...newNotifs, ...prev].slice(0, 60));
          }
        }

        if (can("rewards", "rewards")) {
          const reqs = await fetchAllRewardRequests(cafeCtx.cafe_id).catch(() => []);
          const rewardNotifs: AdminNotification[] = [];
          reqs
            .filter((r) => r.requestStatus === "PENDING")
            .forEach((r) => {
              const evt = `rew_${r.id}`;
              if (!processedEventIdsRef.current.has(evt)) {
                processedEventIdsRef.current.add(evt);
                rewardNotifs.push({
                  id: `${evt}_${Date.now()}`,
                  type: "reward_request",
                  orderId: r.orderId || "REWARD",
                  tableNumber: 0,
                  customerName: r.customerName,
                  amount: 0,
                  itemsCount: 1,
                  visitNumber: r.visitNumber,
                  activityType: r.activityType,
                  timestamp: new Date(r.submittedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                  createdAt: Date.now(),
                  isUnread: true,
                });
              }
            });
          if (rewardNotifs.length > 0) {
            setNotifications((prev) => {
              const existingKeys = new Set(prev.map((n) => n.id.split("_").slice(0, 2).join("_")));
              const fresh = rewardNotifs.filter(
                (n) => !existingKeys.has(n.id.split("_").slice(0, 2).join("_"))
              );
              return fresh.length > 0 ? [...fresh, ...prev].slice(0, 60) : prev;
            });
          }
        }

        if (cafeCtx.role === "cafe_admin") {
          const logs = await fetchCafeActivityLogs(cafeCtx.cafe_id, 50).catch(() => []);
          setActivityLogs(logs);
        }

        if (can("orders", "order_management")) {
          const persistent = await fetchPersistentNotifications(cafeCtx.cafe_id, 30).catch(() => null);
          if (persistent && persistent.items.length > 0) {
            const dbNotifs: AdminNotification[] = persistent.items
              .filter((n) => !n.isRead)
              .map((n) => {
                const meta = n.metadata || {};
                const orderNum =
                  typeof meta.order_number === "string"
                    ? meta.order_number
                    : typeof meta.orderId === "string"
                      ? meta.orderId
                      : n.title;
                const mappedType: AdminNotification["type"] = n.type.toUpperCase().includes("REWARD")
                  ? "reward_request"
                  : n.type.toUpperCase().includes("STATUS")
                    ? "status_change"
                    : "new_order";
                return {
                  id: `db_${n.id}`,
                  type: mappedType,
                  orderId: orderNum,
                  tableNumber: typeof meta.table_number === "number" ? meta.table_number : 0,
                  customerName: typeof meta.customer_name === "string" ? meta.customer_name : n.title,
                  amount: typeof meta.total_amount === "number" ? meta.total_amount : 0,
                  itemsCount: typeof meta.items_count === "number" ? meta.items_count : 1,
                  timestamp: new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                  createdAt: new Date(n.createdAt).getTime() || Date.now(),
                  isUnread: true,
                };
              });
            if (dbNotifs.length > 0) {
              setNotifications((prev) => {
                const seen = new Set(prev.map((p) => p.id));
                const fresh = dbNotifs.filter((d) => !seen.has(d.id));
                return fresh.length > 0 ? [...fresh, ...prev].slice(0, 60) : prev;
              });
            }
          }
        }

        setOrders(ordersRes);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Failed to load cafe operations.");
      } finally {
        setLoading(false);
      }
    },
    [cafeCtx, can]
  );

  useEffect(() => {
    loadAllData(true);
  }, [loadAllData]);

  // Supabase Realtime scoped by cafe_id with 300ms burst debounce + fallback refresh
  useEffect(() => {
    if (!cafeCtx || !supabase) return;

    let debounceTimer: number | undefined;
    const scheduleRefresh = () => {
      if (debounceTimer !== undefined) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = undefined;
        loadAllData(false);
      }, 300);
    };

    const channel = supabase
      .channel(`cafe-ops-${cafeCtx.cafe_id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `cafe_id=eq.${cafeCtx.cafe_id}` },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cafe_tables", filter: `cafe_id=eq.${cafeCtx.cafe_id}` },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reward_verification_requests", filter: `cafe_id=eq.${cafeCtx.cafe_id}` },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `cafe_id=eq.${cafeCtx.cafe_id}` },
        scheduleRefresh
      )
      .subscribe();

    const fallbackInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadAllData(false);
      }
    }, 15000);

    return () => {
      if (debounceTimer !== undefined) {
        window.clearTimeout(debounceTimer);
      }
      supabase?.removeChannel(channel);
      clearInterval(fallbackInterval);
    };
  }, [cafeCtx, loadAllData]);

  // Midnight 12:00 AM Auto-Reset
  useEffect(() => {
    const midnightInterval = setInterval(() => {
      const realToday = getTodayDateString();
      if (realToday !== todayDateStr) {
        setTodayDateStr(realToday);
        setNotifications([]);
        previousOrdersRef.current.clear();
        processedEventIdsRef.current.clear();
        loadAllData(false);
      }
    }, 5000);
    return () => clearInterval(midnightInterval);
  }, [todayDateStr, loadAllData]);

  const todayOrders = useMemo(
    () => orders.filter((o) => getOrderDateString(o) === todayDateStr),
    [orders, todayDateStr]
  );

  const activeTodayOrders = useMemo(
    () => todayOrders.filter((o) => o.status !== "Completed" && o.status !== "Cancelled"),
    [todayOrders]
  );

  const todaySalesTotal = useMemo(
    () =>
      todayOrders
        .filter((o) => o.status !== "Cancelled")
        .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0),
    [todayOrders]
  );

  const filteredHistoryOrders = useMemo(() => {
    return orders.filter((o) => {
      if (historyStatusFilter !== "all" && o.status !== historyStatusFilter) return false;
      const d = getOrderDateString(o);
      if (historyDateFilter === "today" && d !== todayDateStr) return false;
      if (historyDateFilter === "yesterday" && d !== getYesterdayDateString()) return false;
      if (historyDateFilter.match(/^\d{4}-\d{2}-\d{2}$/) && d !== historyDateFilter) return false;
      if (historySearch.trim()) {
        const q = historySearch.trim().toLowerCase();
        if (
          !o.orderId.toLowerCase().includes(q) &&
          !o.customer.name.toLowerCase().includes(q) &&
          !o.customer.phone.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [orders, historyStatusFilter, historyDateFilter, historySearch, todayDateStr]);

  if (!cafeCtx) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-navy">No Cafe Access Assigned</h2>
          <p className="mt-2 text-xs text-slate-500">
            Your account does not have an active cafe assignment. Contact your Franchise Admin.
          </p>
          <button
            onClick={() => logoutAdmin().then(onLoggedOut)}
            className="mt-4 rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const handleOrderStatusChange = async (orderUuidOrNumber: string, status: OrderStatus) => {
    const target = orders.find((o) => o.id === orderUuidOrNumber || o.orderId === orderUuidOrNumber);
    const uuid = target?.id || orderUuidOrNumber;
    const res = await updateOrderStatus(uuid, status, cafeCtx.cafe_id);
    if (!res.success) {
      setErrorMessage(res.error || "Could not update order status.");
      return;
    }
    setPendingNewOrderModalQueue((q) => q.filter((o) => o.id !== uuid && o.orderId !== orderUuidOrNumber));
    setSelectedOrder(null);
    await loadAllData(false);
  };

  const handleDeleteOrder = (orderUuidOrNumber: string) => {
    const target = orders.find((o) => o.id === orderUuidOrNumber || o.orderId === orderUuidOrNumber);
    if (!target?.id) return;
    setConfirmDeleteOrderTarget(target);
  };

  const confirmDeleteOrder = async () => {
    const target = confirmDeleteOrderTarget;
    if (!target?.id) return;
    const res = await deleteOrder(target.id, cafeCtx.cafe_id);
    setConfirmDeleteOrderTarget(null);
    if (!res.success) {
      setErrorMessage(res.error || "Failed to delete order.");
      toast.error(res.error || "Failed to delete order.");
      return;
    }
    toast.success(`Order ${target.orderId} deleted.`);
    setSelectedOrder(null);
    await loadAllData(false);
  };

  const navItems: NavItem[] = [
    { id: "dashboard", label: "Dashboard", icon: "📊" },
    ...(can("orders", "order_management")
      ? [{ id: "orders", label: "Today's Orders", icon: "🧾", badge: activeTodayOrders.length }]
      : []),
    ...(can("tables") || can("qr")
      ? [{ id: "tables", label: "Tables & QR", icon: "🪑", badge: tables.length }]
      : []),
    ...(can("menu", "menu_management")
      ? [{ id: "menu", label: "Menu & Categories", icon: "🍽️" }]
      : []),
    ...(can("orders", "order_management")
      ? [{ id: "history", label: "Order History", icon: "📚" }]
      : []),
    ...(can("rewards", "rewards")
      ? [{ id: "rewards", label: "Rewards", icon: "🎁" }]
      : []),
    ...(can("reports", "sales_reports")
      ? [{ id: "sales_report", label: "Sales Report", icon: "📈" }]
      : []),
    ...(can("settings")
      ? [{ id: "settings", label: "Branding & Settings", icon: "⚙️" }]
      : []),
    ...(can("staff", "staff_management")
      ? [{ id: "staff", label: "Staff & Permissions", icon: "👥" }]
      : []),
    ...(cafeCtx.role === "cafe_admin"
      ? [{ id: "logs", label: "Activity Logs", icon: "🛡️" }]
      : []),
  ];

  const unreadCount = notifications.filter((n) => n.isUnread).length;

  return (
    <PortalLayout
      title={cafeCtx.name}
      subtitle={`${cafeCtx.franchise_name} • ${cafeCtx.cafe_code}`}
      roleLabel={`Level 3 • ${cafeCtx.role === "cafe_admin" ? "Cafe Owner / Admin" : "Cafe Staff"}`}
      userEmail={authContext.user?.email || ""}
      logoUrl={cafeLogoUrl || cafeCtx.logo_url}
      theme={cafeTheme}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as CafeAdminTab)}
      onLogout={async () => {
        stopAlarmLoop();
        await logoutAdmin();
        onLoggedOut();
      }}
      headerActions={
        <>
          {can("qr") && (
            <button
              onClick={() => onOpenQRCodes(cafeCtx.cafe_id, can("qr"))}
              className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blueink hover:bg-blue-100"
            >
              📱 QR Codes
            </button>
          )}
          <button
            onClick={() => {
              setIsNotificationOpen(true);
              setNotifications((prev) => prev.map((n) => ({ ...n, isUnread: false })));
            }}
            className="relative rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            🔔
            {unreadCount > 0 && (
              <span className="ml-1 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                {unreadCount}
              </span>
            )}
          </button>
        </>
      }
    >
      {errorMessage && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)}>✕</button>
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="py-16 text-center text-sm font-semibold text-slate-400">
          Loading {cafeCtx.name} Dashboard...
        </div>
      ) : activeTab === "dashboard" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <SpotlightCard className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-slate-400">Today's Orders</div>
              <div className="kpi-value mt-1 text-2xl font-black text-navy">{todayOrders.length}</div>
              <div className="text-[11px] text-slate-500">{activeTodayOrders.length} active</div>
            </SpotlightCard>
            <SpotlightCard
              spotlightColor="rgba(16, 185, 129, 0.14)"
              className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm"
            >
              <div className="text-[11px] font-bold uppercase text-emerald-800">Today's Net Sales</div>
              <div className="kpi-value mt-1 text-2xl font-black text-emerald-700">
                {currencySymbol}
                {todaySalesTotal.toLocaleString("en-IN")}
              </div>
            </SpotlightCard>
            <SpotlightCard className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-slate-400">Occupied Tables</div>
              <div className="kpi-value mt-1 text-2xl font-black text-amber-600">
                {tables.filter((t) => t.status === "Occupied").length} / {tables.length}
              </div>
            </SpotlightCard>
            <SpotlightCard className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-slate-400">Menu Items</div>
              <div className="kpi-value mt-1 text-2xl font-black text-blueink">{menuItems.length}</div>
              <div className="text-[11px] text-slate-500">{categories.length} categories</div>
            </SpotlightCard>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-navy">
                Active Kitchen Queue ({activeTodayOrders.length})
              </h2>
              <button
                type="button"
                onClick={() => loadAllData(false)}
                className="min-h-[36px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
              >
                🔄 Refresh
              </button>
            </div>
            {activeTodayOrders.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">No active orders right now.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {activeTodayOrders.map((o) => {
                  const st = statusColors[o.status || "New"];
                  return (
                    <div
                      key={o.orderId}
                      onClick={() => setSelectedOrder(o)}
                      className="cursor-pointer rounded-2xl border border-slate-200 p-4 hover:border-blueink transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-bold text-blueink">{o.orderId}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${st.bg} ${st.text}`}>
                          {o.status}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-navy">
                        Table {o.tableNumber} • {o.customer.name}
                      </div>
                      <div className="mt-1 flex justify-between text-xs text-slate-500">
                        <span>{o.lines.map((l) => `${l.quantity}× ${l.item.name}`).join(", ")}</span>
                        <span className="font-bold text-navy">
                          {currencySymbol}
                          {o.totalAmount}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : activeTab === "orders" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-navy">Today's Orders ({todayOrders.length})</h2>
              <p className="text-xs text-slate-500">
                Real-time order stream for {formatFriendlyDate(todayDateStr)}. Historical records remain preserved.
              </p>
            </div>
            <button
              onClick={() => loadAllData(false)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold"
            >
              🔄 Refresh
            </button>
          </div>
          {todayOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
              No orders placed today yet.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {todayOrders.map((o) => {
                const st = statusColors[o.status || "New"];
                return (
                  <div
                    key={o.orderId}
                    onClick={() => setSelectedOrder(o)}
                    className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blueink"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-blueink">{o.orderId}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${st.bg} ${st.text}`}>
                        {o.status}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      Table {o.tableNumber} • {o.customer.name} (+91 {o.customer.phone})
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                      <span className="text-slate-500 truncate max-w-[70%]">
                        {o.lines.map((l) => `${l.quantity}× ${l.item.name}`).join(", ")}
                      </span>
                      <span className="font-black text-navy">
                        {currencySymbol}
                        {o.totalAmount}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === "tables" ? (
        <TablesAndQRTab
          cafeId={cafeCtx.cafe_id}
          cafePublicCode={cafeCtx.public_code}
          maxTablesAllowed={cafeCtx.max_tables}
          tables={tables}
          canManageTables={can("tables")}
          canManageQr={can("qr")}
          onRefresh={() => loadAllData(false)}
          onOpenQrPage={() => onOpenQRCodes(cafeCtx.cafe_id, can("qr"))}
        />
      ) : activeTab === "menu" ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <h2 className="font-display text-lg font-bold text-navy">Menu & Categories</h2>
              <p className="text-xs text-slate-500">Manage {cafeCtx.name}'s categories and menu items.</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setEditingCategory("new")}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-navy hover:bg-slate-50"
              >
                + Add Category
              </button>
              <button
                disabled={categories.length === 0}
                onClick={() => setEditingMenuItem("new")}
                className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                + Add Food Item
              </button>
            </div>
          </div>

          {menuFeedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                menuFeedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {menuFeedback.message}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setEditingCategory(c)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-navy hover:border-blueink"
              >
                {c.icon} {c.name} ({menuItems.filter((m) => m.categoryId === c.id).length})
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {menuItems.map((item) => (
              <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-navy text-sm">{item.name}</div>
                    <span className="font-bold text-blueink text-sm">
                      {currencySymbol}
                      {item.price}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-2">{item.description}</p>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                  <button
                    onClick={async () => {
                      const res = await saveMenuItem(
                        {
                          franchiseId: cafeCtx.franchise_id,
                          cafeId: cafeCtx.cafe_id,
                          itemData: { ...item, isAvailable: !item.isAvailable },
                        },
                        categories
                      );
                      if (!res.success) {
                        setMenuFeedback({ type: "error", message: res.error || "Could not update item availability." });
                        return;
                      }
                      await loadAllData(false);
                    }}
                    className={`rounded-lg px-2.5 py-1 font-bold ${
                      item.isAvailable ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {item.isAvailable ? "Available" : "Unavailable"}
                  </button>
                  <button
                    onClick={() => setEditingMenuItem(item)}
                    className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-50"
                  >
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === "history" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <input
              type="search"
              placeholder="Search Order ID, customer name, or phone..."
              value={historySearch}
              onChange={(e) => {
                setHistorySearch(e.target.value);
                setHistoryVisibleCount(25);
              }}
              className="w-full sm:w-72 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={historyDateFilter}
                onChange={(e) => {
                  setHistoryDateFilter(e.target.value);
                  setHistoryVisibleCount(25);
                }}
                className="rounded-xl border border-slate-200 px-3 py-2 font-semibold"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
              </select>
              <select
                value={historyStatusFilter}
                onChange={(e) => {
                  setHistoryStatusFilter(e.target.value);
                  setHistoryVisibleCount(25);
                }}
                className="rounded-xl border border-slate-200 px-3 py-2 font-semibold"
              >
                <option value="all">All Statuses</option>
                {(["New", "Accepted", "Preparing", "Ready", "Completed", "Cancelled"] as OrderStatus[]).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-slate-500">
            <span>
              Showing {Math.min(historyVisibleCount, filteredHistoryOrders.length)} of{" "}
              {filteredHistoryOrders.length} orders
            </span>
          </div>

          {filteredHistoryOrders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-12 text-center text-xs font-semibold text-slate-400">
              No orders match your current search or filter.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {filteredHistoryOrders.slice(0, historyVisibleCount).map((o) => (
                <div
                  key={o.orderId}
                  onClick={() => setSelectedOrder(o)}
                  className="flex flex-wrap items-center justify-between gap-3 p-4 cursor-pointer hover:bg-slate-50 text-xs"
                >
                  <div>
                    <div className="font-mono font-bold text-blueink">{o.orderId}</div>
                    <div className="text-slate-600">
                      Table {o.tableNumber} • {o.customer.name} (+91 {o.customer.phone}) • {formatOrderDateTime(o)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="kpi-value font-black text-navy text-sm">
                      {currencySymbol}
                      {o.totalAmount}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold">{o.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredHistoryOrders.length > historyVisibleCount && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setHistoryVisibleCount((prev) => prev + 25)}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-5 py-2 text-xs font-bold text-navy shadow-sm hover:bg-slate-50"
              >
                Load More Orders ({filteredHistoryOrders.length - historyVisibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      ) : activeTab === "rewards" ? (
        <Suspense fallback={<div className="py-12 text-center text-xs text-slate-400">Loading Rewards Console...</div>}>
          <RewardsAdminTab
            franchiseId={cafeCtx.franchise_id}
            cafeId={cafeCtx.cafe_id}
            cafeName={cafeCtx.name}
            onRequestUpdated={() => loadAllData(false)}
          />
        </Suspense>
      ) : activeTab === "sales_report" ? (
        <Suspense fallback={<div className="py-12 text-center text-xs text-slate-400">Loading Sales Report...</div>}>
          <SalesReportTab cafeId={cafeCtx.cafe_id} cafeName={cafeCtx.name} currencySymbol={currencySymbol} />
        </Suspense>
      ) : activeTab === "settings" ? (
        <CafeSettingsTab
          franchiseId={cafeCtx.franchise_id}
          cafeId={cafeCtx.cafe_id}
          advancedQrEnabled={Boolean(cafeCtx.features?.advanced_qr_customization)}
          welcomeFeatureEnabled={cafeCtx.features?.welcome_screen !== false}
          onUpdated={async () => {
            await onRefreshAuth();
            await loadAllData(false);
          }}
        />
      ) : activeTab === "staff" ? (
        <CafeStaffTab cafeId={cafeCtx.cafe_id} />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-display text-base font-bold text-navy mb-4">Cafe Activity Logs</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {activityLogs.map((l) => (
              <div key={l.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-mono font-bold text-blueink">{l.action}</span> on {l.entity_type}
                  <div className="text-[11px] text-slate-400">By {l.actor_email || "System"}</div>
                </div>
                <span className="text-[11px] text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {pendingNewOrderModalQueue.length > 0 && can("orders") && (
        <NewOrderModal
          order={pendingNewOrderModalQueue[0]}
          currencySymbol={currencySymbol}
          pendingCount={pendingNewOrderModalQueue.length}
          onAccept={(id) => handleOrderStatusChange(id, "Accepted")}
          onCancel={(id) => handleOrderStatusChange(id, "Cancelled")}
        />
      )}

      {isNotificationOpen && (
        <NotificationPanel
          notifications={notifications}
          currencySymbol={currencySymbol}
          onClose={() => setIsNotificationOpen(false)}
          onClearAll={() => {
            setNotifications([]);
            markAllNotificationsRead(cafeCtx.cafe_id).catch(() => {});
          }}
          onClearNotification={(id) => {
            setNotifications((prev) => prev.filter((n) => n.id !== id));
            if (id.startsWith("db_")) {
              markNotificationRead(cafeCtx.cafe_id, id.slice(3)).catch(() => {});
            }
          }}
          onSelectOrder={(orderId) => {
            const ord = orders.find((o) => o.orderId === orderId);
            if (ord) setSelectedOrder(ord);
          }}
          onSelectRewardTab={() => {
            if (can("rewards", "rewards")) setActiveTab("rewards");
          }}
        />
      )}

      {selectedOrder && (
        <OrderDetailsModal
          order={selectedOrder}
          currencySymbol={currencySymbol}
          onUpdateStatus={handleOrderStatusChange}
          onDeleteOrder={cafeCtx.role === "cafe_admin" ? handleDeleteOrder : undefined}
          onClose={() => setSelectedOrder(null)}
        />
      )}

      {editingCategory && (
        <CategoryEditorModal
          categories={categories}
          initialCategory={editingCategory === "new" ? undefined : editingCategory}
          linkedItemCount={
            editingCategory === "new"
              ? 0
              : menuItems.filter((m) => m.categoryId === editingCategory.id).length
          }
          onSave={async (catData) => {
            const res = await saveCategory(
              { franchiseId: cafeCtx.franchise_id, cafeId: cafeCtx.cafe_id, categoryData: catData },
              categories
            );
            if (res.success) {
              setMenuFeedback({ type: "success", message: "Category saved." });
              await loadAllData(false);
            }
            return res;
          }}
          onDelete={async (catId) => {
            const res = await deleteCategory(catId, cafeCtx.cafe_id, menuItems);
            if (res.success) {
              setMenuFeedback({ type: "success", message: "Category archived." });
              await loadAllData(false);
            }
            return res;
          }}
          onClose={() => setEditingCategory(null)}
        />
      )}

      {editingMenuItem && (
        <MenuItemEditorModal
          franchiseId={cafeCtx.franchise_id}
          cafeId={cafeCtx.cafe_id}
          currencySymbol={currencySymbol}
          categories={categories}
          existingItems={menuItems}
          initialItem={editingMenuItem === "new" ? undefined : editingMenuItem}
          onSave={async (itemData) => {
            const res = await saveMenuItem(
              { franchiseId: cafeCtx.franchise_id, cafeId: cafeCtx.cafe_id, itemData },
              categories
            );
            if (res.success) {
              setMenuFeedback({ type: "success", message: "Menu item saved." });
              await loadAllData(false);
            }
            return res;
          }}
          onDelete={async (itemId) => {
            const res = await deleteMenuItem(itemId, cafeCtx.cafe_id);
            if (res.success) {
              setMenuFeedback({ type: "success", message: "Menu item archived." });
              await loadAllData(false);
            } else {
              setMenuFeedback({ type: "error", message: res.error || "Could not delete item." });
            }
          }}
          onClose={() => setEditingMenuItem(null)}
        />
      )}
      <ConfirmModal
        open={Boolean(confirmDeleteOrderTarget)}
        title="Delete Order"
        message={`Permanently delete order ${confirmDeleteOrderTarget?.orderId || ""}? This action cannot be undone.`}
        confirmLabel="Delete Order"
        destructive={true}
        onConfirm={confirmDeleteOrder}
        onCancel={() => setConfirmDeleteOrderTarget(null)}
      />
    </PortalLayout>
  );
}
