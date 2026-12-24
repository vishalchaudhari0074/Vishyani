export type AppRole = "master_admin" | "franchise_admin" | "cafe_admin" | "staff";
export type EntityStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED" | "ARCHIVED";
export type TableStatus = "Available" | "Occupied" | "Inactive";
export type WelcomeAnimationStyle =
  | "elegant_fade"
  | "smooth_zoom"
  | "floating_elements"
  | "gradient_motion"
  | "premium_luxury"
  | "minimal";
export type WelcomeFontPreference = "display" | "serif" | "modern";

export type FeatureModuleKey =
  | "qr_ordering"
  | "menu_management"
  | "order_management"
  | "rewards"
  | "sales_reports"
  | "advanced_qr_customization"
  | "advanced_analytics"
  | "multi_cafe_reporting"
  | "staff_management"
  | "custom_integrations"
  | "welcome_screen";

export interface StaffPermissions {
  orders: boolean;
  menu: boolean;
  tables: boolean;
  qr: boolean;
  rewards: boolean;
  reports: boolean;
  settings: boolean;
  staff: boolean;
}

export interface BrandingThemeConfig {
  primary_color?: string;
  secondary_color?: string;
  background_color?: string;
  accent_color?: string;
  highlight_color?: string;
  paper_color?: string;
  tagline?: string;
  welcome_enabled?: boolean;
  allow_cafe_welcome_customization?: boolean;
  allowed_animation_styles?: WelcomeAnimationStyle[];
  welcome_heading?: string;
  welcome_subtitle?: string;
  welcome_message?: string;
  font_preference?: WelcomeFontPreference;
  welcome_animation_style?: WelcomeAnimationStyle;
  welcome_duration_seconds?: number;
  franchise_branding?: Record<string, unknown>;
}

export interface PlatformWelcomeSettings {
  id?: boolean;
  welcome_enabled: boolean;
  allow_cafe_customization: boolean;
  allowed_animation_styles: WelcomeAnimationStyle[];
  max_duration_seconds: number;
  default_heading: string;
  default_subtitle: string;
  default_message: string;
  default_animation_style: WelcomeAnimationStyle;
  default_duration_seconds: number;
  default_primary_color: string;
  default_secondary_color: string;
  default_background_color: string;
  default_accent_color: string;
}

export interface CustomerWelcomeConfig {
  enabled: boolean;
  heading: string;
  subtitle: string;
  message: string;
  logoUrl?: string | null;
  backgroundImageUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  accentColor: string;
  highlightColor?: string;
  fontPreference: WelcomeFontPreference;
  animationStyle: WelcomeAnimationStyle;
  durationSeconds: number;
}

export interface FranchiseMembershipContext {
  franchise_id: string;
  name: string;
  franchise_code: string;
  logo_url?: string | null;
  status: EntityStatus;
  branding_config?: BrandingThemeConfig;
  model_id: string;
  model_name: string;
  model_code: string;
  max_cafes: number;
  max_tables_per_cafe: number;
  role: "franchise_admin";
  features: Record<string, boolean>;
}

export interface CafeMembershipContext {
  cafe_id: string;
  franchise_id: string;
  franchise_name: string;
  franchise_status: EntityStatus;
  name: string;
  cafe_code: string;
  public_code: string;
  logo_url?: string | null;
  whatsapp_number?: string | null;
  opening_hours?: string | null;
  timezone: string;
  status: EntityStatus;
  branding_config?: BrandingThemeConfig;
  role: "cafe_admin" | "staff";
  permissions: StaffPermissions;
  max_tables: number;
  features: Record<string, boolean>;
}

export interface AuthContextResponse {
  authenticated: boolean;
  suspended?: boolean;
  error?: string;
  user?: {
    id: string;
    email: string;
    full_name: string;
    phone?: string | null;
  };
  primary_role?: AppRole | null;
  is_master_admin?: boolean;
  franchises?: FranchiseMembershipContext[];
  cafes?: CafeMembershipContext[];
}

export interface FeatureModule {
  module_key: string;
  name: string;
  description?: string | null;
  category: string;
  is_globally_enabled: boolean;
  sort_order: number;
}

export interface FranchiseModel {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  max_cafes: number;
  max_tables_per_cafe: number;
  is_active: boolean;
  is_system: boolean;
  sort_order: number;
  plan_features?: { module_key: string; is_enabled: boolean }[];
}

export interface FranchiseRecord {
  id: string;
  name: string;
  franchise_code: string;
  logo_url?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  address?: string | null;
  model_id: string;
  status: EntityStatus;
  feature_overrides: Record<string, boolean>;
  branding_config?: BrandingThemeConfig;
  created_at: string;
  updated_at: string;
  franchise_models?: { id: string; name: string; code: string; max_cafes: number; max_tables_per_cafe: number };
  cafe_count?: number;
  admin_emails?: { user_id: string; email: string; full_name: string; is_active: boolean }[];
}

export interface CafeRecord {
  id: string;
  franchise_id: string;
  name: string;
  cafe_code: string;
  public_code: string;
  logo_url?: string | null;
  address?: string | null;
  contact_number?: string | null;
  whatsapp_number?: string | null;
  opening_hours?: string | null;
  timezone: string;
  status: EntityStatus;
  feature_config: Record<string, boolean>;
  cafe_settings?: {
    primary_color?: string;
    accent_color?: string;
    highlight_color?: string;
    tagline?: string;
    qr_card_config?: { paper_color?: string } & Record<string, unknown>;
  } | null;
  created_at: string;
  updated_at: string;
  admin_members?: { user_id: string; email: string; full_name: string; role: string; is_active: boolean }[];
}

export interface CafeSettingsRecord {
  id: string;
  franchise_id: string;
  cafe_id: string;
  tagline: string;
  currency_symbol: string;
  primary_color: string;
  secondary_color?: string;
  background_color?: string;
  accent_color: string;
  highlight_color: string;
  welcome_enabled?: boolean;
  welcome_custom_override?: boolean;
  welcome_heading?: string;
  welcome_subtitle?: string;
  welcome_message?: string;
  welcome_logo_url?: string | null;
  welcome_background_image_url?: string | null;
  font_preference?: WelcomeFontPreference;
  animation_style?: WelcomeAnimationStyle;
  animation_duration?: number;
  qr_headline: string;
  qr_subheadline: string;
  qr_footer_text: string;
  qr_card_config: Record<string, unknown>;
  customer_settings: {
    show_veg_filter?: boolean;
    allow_whatsapp_dispatch?: boolean;
    require_customer_phone?: boolean;
  };
  sound_alarm_enabled: boolean;
}

export interface CafeTableWithQR {
  id: string;
  franchise_id: string;
  cafe_id: string;
  table_number: number;
  table_name: string;
  capacity: number;
  status: TableStatus;
  is_active: boolean;
  archived_at?: string | null;
  active_qr?: {
    id: string;
    qr_token: string;
    version: number;
    created_at: string;
  } | null;
  active_orders_count?: number;
}

export interface CafeStaffMember {
  id: string;
  user_id: string;
  role: "cafe_admin" | "staff";
  permissions: StaffPermissions;
  is_active: boolean;
  created_at: string;
  profile?: {
    id: string;
    email: string;
    full_name: string;
    phone?: string | null;
    is_active: boolean;
  };
}

export interface ActivityLogRecord {
  id: string;
  actor_email?: string | null;
  actor_role?: AppRole | null;
  franchise_id?: string | null;
  cafe_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface MasterAnalyticsResponse {
  summary: {
    totalFranchises: number;
    activeFranchises: number;
    suspendedFranchises: number;
    totalCafes: number;
    activeCafes: number;
    totalAdmins: number;
    totalOrders: number;
    overallSales: number;
  };
  franchises: {
    franchiseId: string;
    name: string;
    franchiseCode: string;
    status: EntityStatus;
    modelName: string;
    cafeCount: number;
    orderCount: number;
    totalSales: number;
  }[];
}

export interface FranchiseAnalyticsResponse {
  summary: {
    totalCafes: number;
    activeCafes: number;
    totalOrders: number;
    dailySales: number;
    monthlySales: number;
  };
  cafes: {
    cafeId: string;
    name: string;
    cafeCode: string;
    status: EntityStatus;
    totalOrders: number;
    activeOrders: number;
    totalSales: number;
  }[];
  popularItems: {
    itemName: string;
    totalQuantity: number;
    totalRevenue: number;
  }[];
}

export interface ResolvedCustomerContext {
  valid: boolean;
  reason?: string;
  cafePublicCode: string;
  tableToken: string;
  cafe?: {
    id: string;
    franchiseId: string;
    franchiseName: string;
    name: string;
    publicCode: string;
    logoUrl?: string | null;
    address?: string | null;
    contactNumber?: string | null;
    whatsappNumber?: string | null;
    openingHours?: string | null;
    timezone: string;
    tagline: string;
    currencySymbol: string;
    primaryColor: string;
    accentColor: string;
    highlightColor: string;
    paperColor?: string;
    welcome?: CustomerWelcomeConfig;
    customerSettings: {
      show_veg_filter?: boolean;
      allow_whatsapp_dispatch?: boolean;
      require_customer_phone?: boolean;
    };
    rewardsEnabled: boolean;
  };
  table?: {
    id: string;
    qrCodeId: string;
    tableNumber: number;
    tableName?: string | null;
  };
  categories?: import("./index").Category[];
  menuItems?: import("./index").MenuItem[];
}
