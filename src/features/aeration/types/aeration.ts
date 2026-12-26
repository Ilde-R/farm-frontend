export interface AerationConfig {
    id?: string;
    tenantId?: string;
    blowerId: string;
    name: string | null;
    currentThreshold: number;
    firmwareVersion?: string | null;
    wifiRssi?: number | null;
    uptimeMs?: number | null;
    freeHeap?: number | null;
    readIntervalMs?: number | null;
    scaleFactor?: number | null;
    saveIntervalSeconds: number;
    lastSaveAt?: string | null;
    lastAlertState?: boolean;
}

export interface Aeration {
    id: string;
    key: string;
    isActive: boolean;
    blowerConfigId: string;
    createdAt?: string;
    blowerConfig: AerationConfig;
}

export interface CreateAerationPayload {
    blowerId: string;
    blowerName: string;
}

export interface CreateAerationResponse {
    data: {
        deviceKey: string;
        blowerConfigId: string;
        blowerId: string;
        tenantId?: string;
        currentThreshold: number;
    };
}

export interface UpdateAerationPayload {
    name?: string;
    currentThreshold?: number;
    saveIntervalSeconds?: number;
    scaleFactor?: number;
}

export interface UpdateAerationResponse {
    data: {
        id: string;
        tenantId?: string;
        blowerId: string;
        name: string;
        currentThreshold: number;
        firmwareVersion?: string;
        wifiRssi?: number;
        uptimeMs?: number;
        freeHeap?: number;
        readIntervalMs?: number;
        scaleFactor?: number;
        saveIntervalSeconds: number;
        lastSaveAt?: string;
        lastAlertState?: boolean;
    };
}

export type AerationReadingPeriod = "today" | "7d" | "month" | "year" | "all";

export interface AerationChartReading {
    date: string;
    psi: number;
    isAlert: boolean;
    blowerConfigId?: string | null;
    blowerId?: string;
    blowerName?: string | null;
    minPsi?: number;
    maxPsi?: number;
    samplesCount?: number;
    alertsCount?: number;
}

export interface AerationIncident {
    id: string;
    blowerConfigId: string;
    blowerId: string;
    blowerName: string | null;
    startedAt: string;
    endedAt: string | null;
    durationMinutes: number;
    minPsi: number;
    readingsCount: number;
    ongoing: boolean;
}

export interface AerationIncidentsData {
    totalIncidents: number;
    ongoingCount: number;
    totalDurationMinutes: number;
    items: AerationIncident[];
}

export interface GetAerationIncidentsResponse {
    data: AerationIncidentsData;
}

export interface ConfigureEspPayload {
    ssid: string;
    pass: string;
    deviceKey: string;
}