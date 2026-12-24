import { loadAdminSession } from './authService';

const API_BASE = 'https://api.zhongli.dev';

export interface UsageMeter {
  id: string;
  provider: string;
  label: string;
  used: number | null;
  limit: number;
  unit: string;
  period: string;
  period_key: string;
  source: string;
  note?: string | null;
}

export interface GeminiDimMeter {
  used: number | null;
  limit: number;
  unit: string;
  period: string;
  period_key: string;
}

export interface GeminiModelUsage {
  id: string;
  name: string;
  rpm: GeminiDimMeter;
  tpm: GeminiDimMeter;
  rpd: GeminiDimMeter;
}

export interface GeminiUsageBlock {
  default_model: string;
  note: string;
  models: GeminiModelUsage[];
}

export interface UsageSnapshot {
  as_of: string;
  meters: UsageMeter[];
  gemini?: GeminiUsageBlock;
}

export async function fetchUsageSnapshot(): Promise<UsageSnapshot> {
  const session = loadAdminSession();
  if (!session) {
    throw new Error('Passkey verification required');
  }
  const response = await fetch(`${API_BASE}/usage`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  if (!response.ok) {
    let message = `Usage request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return (await response.json()) as UsageSnapshot;
}
