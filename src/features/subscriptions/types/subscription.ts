export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "suspended"
  | "canceled"
  | null;

export type SubscriptionBlockReason =
  | "TENANT_INACTIVE"
  | "SUBSCRIPTION_SUSPENDED"
  | "SUBSCRIPTION_CANCELED"
  | "SUBSCRIPTION_EXPIRED"
  | "NO_SUBSCRIPTION";

export interface SubscriptionPlan {
  code: string;
  name: string;
  priceMonthlyMxn: number;
  maxBlowers: number;
  maxTanks: number;
  maxUsers: number;
  historyDays: number;
  pushNotificationsEnabled: boolean;
  realtimeAlertsEnabled: boolean;
}

export interface SubscriptionUsageMetric {
  used: number;
  limit: number;
}

export interface SubscriptionUsage {
  blowers: SubscriptionUsageMetric;
  tanks: SubscriptionUsageMetric;
  users: SubscriptionUsageMetric;
}

export interface SubscriptionMe {
  tenantActive: boolean;
  hasSubscription: boolean;
  isAllowed: boolean;
  blockReason: SubscriptionBlockReason | null;
  status: SubscriptionStatus;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  gracePeriodDays: number;
  inGracePeriod: boolean;
  daysRemaining: number;
  plan: SubscriptionPlan | null;
  usage: SubscriptionUsage;
}

export interface GetSubscriptionMeResponse {
  data: SubscriptionMe;
}
