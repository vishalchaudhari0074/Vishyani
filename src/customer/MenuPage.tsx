import { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { Header } from "../components/Header";
import { CategoryNav } from "../components/CategoryNav";
import { FoodCard } from "../components/FoodCard";
import { CartBar } from "../components/CartBar";
import { CartDrawer } from "../components/CartDrawer";
import { CustomerInfoForm } from "../components/CustomerInfoForm";
import { OrderReviewModal } from "../components/OrderReviewModal";
import { OrderConfirmation } from "../components/OrderConfirmation";
import { CustomerBottomNav, CustomerTab } from "../components/customer/CustomerBottomNav";
import { OrdersPage } from "./OrdersPage";
import { AccountPage } from "./AccountPage";
import { RewardsPage } from "./RewardsPage";
import { CustomerReadyModal } from "../components/customer/CustomerReadyModal";
import { WelcomeScreen } from "../components/customer/WelcomeScreen";
import { SeoHead } from "../components/seo/SeoHead";
import { useCart } from "../hooks/useCart";
import { createCustomerOrder, fetchCustomerOrders } from "../services/orderService";
import { fetchCustomerRewardContext } from "../services/rewardService";
import type { CustomerInfo, OrderDetails, CheckoutStep } from "../types";
import type { ResolvedCustomerContext } from "../types/saas";
import { formatWhatsAppOrderMessage, getWhatsAppUrl } from "../utils/orderUtils";
import { getLocalCustomerProfile, saveLocalCustomerProfile } from "../utils/customerUtils";
import { buildThemeCssVars } from "../utils/themeUtils";

interface Props {
  resolvedContext: ResolvedCustomerContext;
}

export function MenuPage({ resolvedContext }: Props) {
  const cafe = resolvedContext.cafe!;
  const table = resolvedContext.table!;
  const categories = resolvedContext.categories || [];
  const menuItems = resolvedContext.menuItems || [];

  const { cart, lines, totalItems, subtotal, increment, decrement, clear } = useCart(
    menuItems,
    cafe.id,
    table.id
  );

  const [activeTab, setActiveTab] = useState<CustomerTab>("menu");
  const [showWelcome, setShowWelcome] = useState<boolean>(() => Boolean(cafe.welcome?.enabled));
  const [activeCategoryId, setActiveCategoryId] = useState<string>("");
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep | "none">("none");
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | undefined>(() =>
    getLocalCustomerProfile(cafe.id)
  );
  const [completedOrder, setCompletedOrder] = useState<OrderDetails | null>(null);
  const [orderNotes, setOrderNotes] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [customerOrders, setCustomerOrders] = useState<OrderDetails[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [hasPendingRewardRequest, setHasPendingRewardRequest] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [popupReadyOrder, setPopupReadyOrder] = useState<OrderDetails | null>(null);
  const notifiedOrderIdsRef = useRef<Set<string>>(new Set());

  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const isClickScrolling = useRef(false);
  const isSubmittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const showVegFilter = cafe.customerSettings?.show_veg_filter !== false;

  const filteredMenuItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (vegOnly && !item.isVeg) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q)
      );
    });
  }, [menuItems, vegOnly, searchQuery]);

  const visibleCategories = useMemo(
    () => categories.filter((cat) => filteredMenuItems.some((m) => m.categoryId === cat.id)),
    [categories, filteredMenuItems]
  );

  const currentActiveCategory = activeCategoryId || visibleCategories[0]?.id || "";

  const scrollToCategory = (id: string) => {
    setActiveCategoryId(id);
    isClickScrolling.current = true;
    const el = sectionRefs.current[id];
    if (el) {
      const topOffset = 135;
      const y = el.getBoundingClientRect().top + window.pageYOffset - topOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
    setTimeout(() => {
      isClickScrolling.current = false;
    }, 800);
  };

  useEffect(() => {
    if (activeTab !== "menu" || visibleCategories.length === 0) return;

    let ticking = false;
    const handleScroll = () => {
      if (isClickScrolling.current || ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        if (isClickScrolling.current) return;

        const offset = 180;
        let currentId = visibleCategories[0]?.id || "";

        for (const cat of visibleCategories) {
          const el = sectionRefs.current[cat.id];
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.top <= offset) {
              currentId = cat.id;
            }
          }
        }

        if (currentId && currentId !== activeCategoryId) {
          setActiveCategoryId(currentId);
        }
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [activeTab, visibleCategories, activeCategoryId]);

  const loadCustomerOrders = useCallback(async () => {
    const profile = customerInfo || getLocalCustomerProfile(cafe.id);
    if (!profile?.phone) return;

    try {
      const fetched = await fetchCustomerOrders(
        resolvedContext.cafePublicCode,
        resolvedContext.tableToken,
        profile.phone
      );
      setCustomerOrders(fetched);

      for (const ord of fetched) {
        if (ord.status === "Ready" && !notifiedOrderIdsRef.current.has(ord.orderId)) {
          notifiedOrderIdsRef.current.add(ord.orderId);
          setPopupReadyOrder(ord);
        }
      }
    } catch (err) {
      console.error("Error loading customer orders:", err);
    }
  }, [customerInfo, cafe.id, resolvedContext.cafePublicCode, resolvedContext.tableToken]);

  useEffect(() => {
    setOrdersLoading(true);
    loadCustomerOrders().finally(() => setOrdersLoading(false));

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadCustomerOrders();
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [loadCustomerOrders]);

  useEffect(() => {
    if (!cafe.rewardsEnabled) {
      setHasPendingRewardRequest(false);
      return;
    }
    const profile = customerInfo || getLocalCustomerProfile(cafe.id);
    if (!profile?.phone) return;
    let cancelled = false;
    fetchCustomerRewardContext({
      cafePublicCode: resolvedContext.cafePublicCode,
      tableToken: resolvedContext.tableToken,
      customerPhone: profile.phone,
    })
      .then((res) => {
        if (!cancelled && res.success) {
          setHasPendingRewardRequest(res.activeRequest?.requestStatus === "PENDING");
        }
      })
      .catch(() => {
        // non-blocking badge check
      });
    return () => {
      cancelled = true;
    };
  }, [cafe.rewardsEnabled, cafe.id, customerInfo, resolvedContext.cafePublicCode, resolvedContext.tableToken, activeTab]);

  const handleCustomerInfoSubmit = (info: CustomerInfo) => {
    setCustomerInfo(info);
    saveLocalCustomerProfile(info, cafe.id);
    setSubmitError(null);
    setCheckoutStep("review");
  };

  const handleSaveCustomerInfoDirect = (info: CustomerInfo) => {
    setCustomerInfo(info);
    saveLocalCustomerProfile(info, cafe.id);
  };

  const handleSendWhatsAppOrder = async () => {
    if (!customerInfo || lines.length === 0 || isSubmitting || isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const result = await createCustomerOrder({
        cafePublicCode: resolvedContext.cafePublicCode,
        tableToken: resolvedContext.tableToken,
        customerName: customerInfo.name,
        customerPhone: customerInfo.phone,
        lines,
        notes: orderNotes.trim() || undefined,
      });

      if (!result.success || !result.order) {
        setSubmitError(result.error || "Order failed to save. Please try again.");
        return;
      }

      const savedOrder = result.order;
      setCompletedOrder(savedOrder);
      setCustomerOrders((prev) => [savedOrder, ...prev]);
      setOrderNotes("");

      if (cafe.customerSettings?.allow_whatsapp_dispatch !== false && cafe.whatsappNumber) {
        const message = formatWhatsAppOrderMessage(savedOrder, cafe.name, cafe.currencySymbol);
        const whatsAppUrl = getWhatsAppUrl(message, cafe.whatsappNumber);
        if (whatsAppUrl) {
          window.open(whatsAppUrl, "_blank", "noopener,noreferrer");
        }
      }

      setCheckoutStep("confirmation");
      clear();
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleNewOrder = () => {
    setCompletedOrder(null);
    setCheckoutStep("none");
    setActiveTab("orders");
  };

  const activeOrdersCount = customerOrders.filter(
    (o) => o.status !== "Completed" && o.status !== "Cancelled"
  ).length;

  const themeStyle = useMemo(
    () =>
      buildThemeCssVars({
        primaryColor: cafe.primaryColor,
        accentColor: cafe.accentColor,
        highlightColor: cafe.highlightColor,
        paperColor: cafe.paperColor,
      }),
    [cafe.primaryColor, cafe.accentColor, cafe.highlightColor, cafe.paperColor]
  );

  if (checkoutStep === "confirmation" && completedOrder) {
    return (
      <div className="app-shell flex min-h-screen flex-col bg-paper" style={themeStyle}>
        <SeoHead
          title={`Order Confirmed — ${cafe.name}`}
          description={`Order confirmation for ${cafe.name}.`}
          robots="noindex, nofollow"
        />
        <Header
          tableNumber={table.tableNumber}
          tableName={table.tableName}
          cafeName={cafe.name}
          tagline={cafe.tagline}
          logoUrl={cafe.logoUrl}
          primaryColor={cafe.primaryColor}
          highlightColor={cafe.highlightColor}
        />
        <OrderConfirmation
          order={completedOrder}
          cafeName={cafe.name}
          currencySymbol={cafe.currencySymbol}
          whatsappNumber={cafe.whatsappNumber}
          onNewOrder={handleNewOrder}
        />
        <CustomerBottomNav
          activeTab={activeTab}
          onTabChange={(tab) => {
            setCheckoutStep("none");
            setActiveTab(tab);
          }}
          activeOrdersCount={activeOrdersCount}
          rewardsEnabled={cafe.rewardsEnabled}
        />
      </div>
    );
  }

  return (
    <div className="app-shell flex min-h-screen flex-col bg-paper" style={themeStyle}>
      <SeoHead
        title={`${cafe.name} — Table ${table.tableNumber} Menu`}
        description={`Digital table menu for ${cafe.name}.`}
        robots="noindex, nofollow"
      />
      {showWelcome && cafe.welcome?.enabled && (
        <WelcomeScreen
          cafeName={cafe.name}
          tableNumber={table.tableNumber}
          tableName={table.tableName}
          welcome={cafe.welcome}
          onComplete={() => setShowWelcome(false)}
        />
      )}
      <Header
        tableNumber={table.tableNumber}
        tableName={table.tableName}
        cafeName={cafe.name}
        tagline={cafe.tagline}
        logoUrl={cafe.logoUrl}
        primaryColor={cafe.primaryColor}
        highlightColor={cafe.highlightColor}
      />

      {activeTab === "menu" && (
        <>
          <CategoryNav
            categories={visibleCategories}
            activeCategoryId={currentActiveCategory}
            onSelect={scrollToCategory}
          />

          <div className="flex-1 px-4 pb-32 pt-4">
            <div className="mb-3 flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search menu items..."
                  aria-label="Search menu items"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blueink/15"
                />
              </div>
              {showVegFilter && (
                <button
                  type="button"
                  aria-pressed={vegOnly}
                  onClick={() => setVegOnly((prev) => !prev)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    vegOnly
                      ? "border-veg bg-emerald-50 text-veg"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span className="flex h-3 w-3 items-center justify-center rounded-[2px] border border-veg">
                    <span className="h-1.5 w-1.5 rounded-full bg-veg" />
                  </span>
                  <span>Veg Only</span>
                </button>
              )}
            </div>

            {visibleCategories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-12 text-center">
                <p className="text-sm font-semibold text-slate-500">
                  {searchQuery.trim() || vegOnly
                    ? "No menu items match your filter."
                    : "Menu items are being updated. Please check back shortly."}
                </p>
                {(searchQuery.trim() || vegOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setVegOnly(false);
                    }}
                    className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-bold text-navy hover:bg-slate-100"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              visibleCategories.map((cat) => {
                const items = filteredMenuItems.filter((m) => m.categoryId === cat.id);
                if (items.length === 0) return null;
                return (
                  <div key={cat.id} ref={(el) => (sectionRefs.current[cat.id] = el)}>
                    <div className="mb-2.5 mt-6 flex items-center gap-2 text-xl font-semibold first:mt-1 text-navy font-display">
                      {cat.icon} {cat.name}
                    </div>
                    {items.map((item) => (
                      <FoodCard
                        key={item.id}
                        item={item}
                        icon={cat.icon}
                        currencySymbol={cafe.currencySymbol}
                        quantity={cart[item.id] ?? 0}
                        onAdd={increment}
                        onIncrement={increment}
                        onDecrement={decrement}
                      />
                    ))}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {activeTab === "orders" && (
        <OrdersPage
          orders={customerOrders}
          tableNumber={table.tableNumber}
          currencySymbol={cafe.currencySymbol}
          loading={ordersLoading}
          onGoToMenu={() => setActiveTab("menu")}
          onRefresh={loadCustomerOrders}
        />
      )}

      {activeTab === "account" && (
        <AccountPage
          customerInfo={customerInfo || getLocalCustomerProfile(cafe.id)}
          tableNumber={table.tableNumber}
          cafeName={cafe.name}
          tagline={cafe.tagline}
          openingHours={cafe.openingHours}
          contactNumber={cafe.contactNumber}
          whatsappNumber={cafe.whatsappNumber}
          address={cafe.address}
          rewardsEnabled={cafe.rewardsEnabled}
          onGoToMenu={() => setActiveTab("menu")}
          onGoToOrders={() => setActiveTab("orders")}
          onGoToRewards={() => setActiveTab("rewards")}
        />
      )}

      {activeTab === "rewards" && cafe.rewardsEnabled && (
        <RewardsPage
          cafeName={cafe.name}
          cafePublicCode={resolvedContext.cafePublicCode}
          tableToken={resolvedContext.tableToken}
          customerInfo={customerInfo || getLocalCustomerProfile(cafe.id)}
          tableNumber={table.tableNumber}
          onGoToMenu={() => setActiveTab("menu")}
          onGoToOrders={() => setActiveTab("orders")}
          onSaveCustomerInfo={handleSaveCustomerInfoDirect}
        />
      )}

      <CartBar
        totalItems={totalItems}
        subtotal={subtotal}
        currencySymbol={cafe.currencySymbol}
        onOpen={() => setCheckoutStep("cart")}
        hasBottomNav={true}
      />

      <CustomerBottomNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        activeOrdersCount={activeOrdersCount}
        hasPendingRewardRequest={hasPendingRewardRequest}
        rewardsEnabled={cafe.rewardsEnabled}
      />

      {popupReadyOrder && (
        <CustomerReadyModal
          readyOrder={popupReadyOrder}
          onDismiss={() => setPopupReadyOrder(null)}
          onViewOrder={() => {
            setPopupReadyOrder(null);
            setActiveTab("orders");
          }}
        />
      )}

      {checkoutStep === "cart" && (
        <CartDrawer
          lines={lines}
          subtotal={subtotal}
          currencySymbol={cafe.currencySymbol}
          onIncrement={increment}
          onDecrement={decrement}
          onClose={() => setCheckoutStep("none")}
          onContinue={() => setCheckoutStep("customer_info")}
        />
      )}

      {checkoutStep === "customer_info" && (
        <CustomerInfoForm
          cafeId={cafe.id}
          tableNumber={table.tableNumber}
          initialInfo={customerInfo}
          onProceed={handleCustomerInfoSubmit}
          onBack={() => setCheckoutStep("cart")}
        />
      )}

      {checkoutStep === "review" && customerInfo && (
        <OrderReviewModal
          tableNumber={table.tableNumber}
          customer={customerInfo}
          lines={lines}
          subtotal={subtotal}
          totalAmount={subtotal}
          currencySymbol={cafe.currencySymbol}
          hasWhatsApp={Boolean(cafe.whatsappNumber && cafe.customerSettings?.allow_whatsapp_dispatch !== false)}
          isSubmitting={isSubmitting}
          submitError={submitError}
          notes={orderNotes}
          onNotesChange={setOrderNotes}
          onConfirmSendWhatsApp={handleSendWhatsAppOrder}
          onEditOrder={() => setCheckoutStep("cart")}
          onEditCustomer={() => setCheckoutStep("customer_info")}
        />
      )}
    </div>
  );
}
