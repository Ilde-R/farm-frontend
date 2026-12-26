export enum WsEventType {
  PRESSURE_READING = "pressure_reading",
  DEVICE_ONLINE = "device_online",
  DEVICE_OFFLINE = "device_offline",
  DEVICE_INFO = "device_info",
  UPDATE_THRESHOLD = "update_threshold",
}

export interface PressureReading {
  psi: number;
  blowerId: string;
  tenantId?: string;
  blowerConfigId?: string;
  deviceTs?: number;
  deviceTime?: string;
  isAlert?: boolean;
  currentThreshold?: number;
  source?: string;
}

export interface DeviceOnlineEvent {
  blowerId: string;
  blowerConfigId?: string;
}

export interface DeviceOfflineEvent {
  blowerId: string;
}

export interface DeviceInfoEvent {
  blowerId: string;
  blowerConfigId?: string;
  firmwareVersion?: string | null;
  wifiRssi?: number | null;
  uptimeMs?: number | null;
  freeHeap?: number | null;
}

export interface UpdateThresholdEvent {
  threshold: number;
  blowerId: string;
}

export interface WsEventPayloadMap {
  [WsEventType.PRESSURE_READING]: PressureReading;
  [WsEventType.DEVICE_ONLINE]: DeviceOnlineEvent;
  [WsEventType.DEVICE_OFFLINE]: DeviceOfflineEvent;
  [WsEventType.DEVICE_INFO]: DeviceInfoEvent;
  [WsEventType.UPDATE_THRESHOLD]: UpdateThresholdEvent;
}