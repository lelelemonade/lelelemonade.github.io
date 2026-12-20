import { loadAdminSession } from './authService';
import type { FinanceCategory } from './financeCategorize';
import type { ParsedFinanceStatement } from './financePdfParser';

const API_BASE = 'https://api.zhongli.dev';

export interface FinanceCredentials {
  access_key_id: string;
  secret_access_key: string;
  session_token: string;
  expiration: string;
}

export interface FinanceStatement {
  id: string;
  r2_key: string;
  filename: string;
  content_sha256: string;
  account_iban: string | null;
  account_number: string | null;
  period_start: string | null;
  period_end: string | null;
  opening_balance_cents: number | null;
  closing_balance_cents: number | null;
  currency: string;
  raw_meta: Record<string, unknown>;
  transaction_count: number;
  created_at: number;
  updated_at: number;
}

export interface FinanceTransaction {
  id: string;
  statement_id: string;
  booking_date: string | null;
  value_date: string | null;
  amount_cents: number;
  currency: string;
  payee: string | null;
  description: string | null;
  reference: string | null;
  balance_after_cents: number | null;
  category: string;
  is_subscription: boolean;
  raw: Record<string, unknown>;
  created_at: number;
  updated_at: number;
}

export interface FinanceSubscriptionMonth {
  month: string;
  spend_cents: number;
}

export interface FinanceSubscription {
  payee: string;
  group_key: string;
  typical_amount_cents: number;
  last_booking_date: string | null;
  charge_count: number;
  monthly: FinanceSubscriptionMonth[];
}

export interface FinanceOverview {
  statement_count: number;
  transaction_count: number;
  monthly_spend: Array<{ month: string; spend_cents: number; income_cents: number }>;
  category_totals: Array<{ category: string; spend_cents: number }>;
  category_by_month: Array<{ month: string; category: string; spend_cents: number }>;
  monthly_balances: Array<{ month: string; balance_cents: number }>;
  subscriptions: FinanceSubscription[];
}

function requireAuthHeaders(): HeadersInit {
  const session = loadAdminSession();
  if (!session) {
    throw new Error('Passkey verification required');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.token}`,
  };
}

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export async function fetchFinanceWriteCredentials(): Promise<FinanceCredentials> {
  const response = await fetch(`${API_BASE}/finance/write`, {
    method: 'POST',
    headers: requireAuthHeaders(),
  });
  return parseJson<FinanceCredentials>(response);
}

export async function importFinanceStatement(params: {
  r2Key: string;
  contentSha256: string;
  parsed: ParsedFinanceStatement;
}): Promise<{ duplicated: boolean; statement: FinanceStatement }> {
  const { r2Key, contentSha256, parsed } = params;
  const response = await fetch(`${API_BASE}/finance/import`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify({
      r2_key: r2Key,
      filename: parsed.filename,
      content_sha256: contentSha256,
      account_iban: parsed.accountIban,
      account_number: parsed.accountNumber,
      period_start: parsed.periodStart,
      period_end: parsed.periodEnd,
      opening_balance_cents: parsed.openingBalanceCents,
      closing_balance_cents: parsed.closingBalanceCents,
      currency: parsed.currency,
      raw_meta: {
        ...parsed.rawMeta,
        text_line_count: parsed.textLines.length,
      },
      transactions: parsed.transactions.map((txn) => ({
        booking_date: txn.bookingDate,
        value_date: txn.valueDate,
        amount_cents: txn.amountCents,
        currency: txn.currency,
        payee: txn.payee,
        description: txn.description,
        reference: txn.reference,
        balance_after_cents: txn.balanceAfterCents,
        category: txn.category,
        is_subscription: txn.isSubscription,
        raw: txn.raw,
      })),
    }),
  });
  return parseJson(response);
}

export async function fetchFinanceOverview(): Promise<FinanceOverview> {
  const response = await fetch(`${API_BASE}/finance/overview`, {
    headers: requireAuthHeaders(),
  });
  return parseJson<FinanceOverview>(response);
}

export async function fetchFinanceStatements(): Promise<FinanceStatement[]> {
  const response = await fetch(`${API_BASE}/finance/statements`, {
    headers: requireAuthHeaders(),
  });
  const body = await parseJson<{ statements: FinanceStatement[] }>(response);
  return body.statements;
}

export async function fetchFinanceTransactions(params?: {
  month?: string;
  category?: string;
  subscription?: boolean;
  limit?: number;
}): Promise<FinanceTransaction[]> {
  const query = new URLSearchParams();
  if (params?.month) query.set('month', params.month);
  if (params?.category) query.set('category', params.category);
  if (params?.subscription) query.set('subscription', '1');
  if (params?.limit) query.set('limit', String(params.limit));
  const suffix = query.toString() ? `?${query}` : '';
  const response = await fetch(`${API_BASE}/finance/transactions${suffix}`, {
    headers: requireAuthHeaders(),
  });
  const body = await parseJson<{ transactions: FinanceTransaction[] }>(response);
  return body.transactions;
}

export async function patchFinanceTransaction(
  id: string,
  patch: { category?: FinanceCategory | string; is_subscription?: boolean },
): Promise<FinanceTransaction> {
  const response = await fetch(`${API_BASE}/finance/transactions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: requireAuthHeaders(),
    body: JSON.stringify(patch),
  });
  const body = await parseJson<{ transaction: FinanceTransaction }>(response);
  return body.transaction;
}

export async function bulkPatchFinanceTransactions(
  updates: Array<{ id: string; category?: FinanceCategory | string; is_subscription?: boolean }>,
): Promise<number> {
  if (updates.length === 0) return 0;
  const response = await fetch(`${API_BASE}/finance/transactions/bulk-patch`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify({ updates }),
  });
  const body = await parseJson<{ updated: number }>(response);
  return body.updated;
}

/** Workers AI backfill: classify Other → known categories (never overwrites non-Other). */
export async function classifyFinanceTransactions(limit = 300): Promise<{
  updated: number;
  scanned: number;
  model: string;
}> {
  const response = await fetch(`${API_BASE}/finance/transactions/classify`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify({ limit }),
  });
  return parseJson<{ updated: number; scanned: number; model: string }>(response);
}
