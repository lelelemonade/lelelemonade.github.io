export type FinanceCategory = 'Travel' | 'Groceries' | 'Rent' | 'Electricity' | 'Other';

export const FINANCE_CATEGORIES: FinanceCategory[] = [
  'Travel',
  'Groceries',
  'Rent',
  'Electricity',
  'Other',
];

const RULES: Array<{ category: FinanceCategory; patterns: RegExp[] }> = [
  {
    category: 'Rent',
    patterns: [/\bmiete\b/i, /\brent\b/i, /\bwohnung\b/i, /\bhousing\b/i],
  },
  {
    category: 'Electricity',
    patterns: [
      /\bstrom\b/i,
      /\belectric/i,
      /\bstadtwerke\b/i,
      /\bvattenfall\b/i,
      /\be\.?\s*on\b/i,
      /\benbw\b/i,
      /\binnogy\b/i,
      /\benergy\b/i,
      /\bgas\b/i,
      /\bwasser\b/i,
    ],
  },
  {
    category: 'Travel',
    patterns: [
      /\bairbnb\b/i,
      /\beurowings\b/i,
      /\blufthansa\b/i,
      /\bryanair\b/i,
      /\beasyjet\b/i,
      /\bbooking\.?com\b/i,
      /\bhotel\b/i,
      /\bflixbus\b/i,
      /\bdeutsche\s*bahn\b/i,
      /\bdb\s*vertrieb\b/i,
      /\bairport\b/i,
      /\baeropuerto\b/i,
      /\btrainline\b/i,
      /\bomio\b/i,
      /\buber\b/i,
      /\bfreenow\b/i,
      /\bbbolt\b/i,
    ],
  },
  {
    category: 'Groceries',
    patterns: [
      /\bnetto\b/i,
      /\bkaufland\b/i,
      /\brewe\b/i,
      /\bedeka\b/i,
      /\blidl\b/i,
      /\baldi\b/i,
      /\bpenny\b/i,
      /\bcarrefour\b/i,
      /\bsupermarket\b/i,
      /\bsuper\s*market\b/i,
      /\bmarken-?discou/i,
      /\bpaschmann\b/i,
      /\basiamarkt\b/i,
      /\bmetro\b/i,
      /\bdm\s*drogerie\b/i,
      /\brossmann\b/i,
      /\bmarket\b/i,
      /\bmini\s*market\b/i,
    ],
  },
];

const SUBSCRIPTION_HINTS = [
  /urban\s*sports/i,
  /\bwwf\b/i,
  /\bspotify\b/i,
  /\bnetflix\b/i,
  /\bapple\.com\/bill/i,
  /\bgoogle\s*\*?youtube/i,
  /\byoutube\s*premium/i,
  /\bamazon\s*prime/i,
  /\bdisney\+/i,
  /\biCloud/i,
  /\bmicrosoft\b/i,
  /\badobe\b/i,
  /\bgithub\b/i,
  /\bopenai\b/i,
  /\bchatgpt\b/i,
  /\bmembership|mitgliedschaft|abo\b|subscription/i,
];

export function categorizeTransaction(text: string): FinanceCategory {
  const haystack = text.trim();
  if (!haystack) return 'Other';
  for (const rule of RULES) {
    if (rule.patterns.some((re) => re.test(haystack))) {
      return rule.category;
    }
  }
  return 'Other';
}

export function looksLikeSubscription(text: string): boolean {
  return SUBSCRIPTION_HINTS.some((re) => re.test(text));
}

export function normalizePayeeKey(payee: string | null | undefined): string {
  return (payee ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export interface RecurringCandidate {
  payee: string;
  amountCents: number;
  bookingDate: string | null;
}

/**
 * Mark transactions as subscriptions when the same payee appears in 2+ distinct
 * months with amounts within ±15%, or when keyword hints match.
 */
export function detectSubscriptions<
  T extends {
    payee?: string | null;
    description?: string | null;
    amountCents: number;
    bookingDate?: string | null;
    isSubscription?: boolean;
  },
>(transactions: T[]): T[] {
  const outflowGroups = new Map<string, RecurringCandidate[]>();

  for (const txn of transactions) {
    if (txn.amountCents >= 0) continue;
    const key = normalizePayeeKey(txn.payee);
    if (!key || key.length < 3) continue;
    const list = outflowGroups.get(key) ?? [];
    list.push({
      payee: txn.payee ?? key,
      amountCents: txn.amountCents,
      bookingDate: txn.bookingDate ?? null,
    });
    outflowGroups.set(key, list);
  }

  const recurringKeys = new Set<string>();
  for (const [key, items] of outflowGroups) {
    const months = new Set(
      items
        .map((i) => i.bookingDate?.slice(0, 7))
        .filter((m): m is string => !!m && m.length >= 7),
    );
    if (months.size < 2) continue;
    const absAmounts = items.map((i) => Math.abs(i.amountCents));
    const avg = absAmounts.reduce((a, b) => a + b, 0) / absAmounts.length;
    if (avg <= 0) continue;
    const similar = absAmounts.every((a) => Math.abs(a - avg) / avg <= 0.15);
    if (similar) recurringKeys.add(key);
  }

  return transactions.map((txn) => {
    const text = `${txn.payee ?? ''} ${txn.description ?? ''}`;
    const key = normalizePayeeKey(txn.payee);
    const isSubscription =
      !!txn.isSubscription ||
      looksLikeSubscription(text) ||
      (txn.amountCents < 0 && recurringKeys.has(key));
    return { ...txn, isSubscription };
  });
}
