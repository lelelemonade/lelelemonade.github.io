export type FinanceCategory =
  | 'Travel'
  | 'Groceries'
  | 'Rent'
  | 'Electricity'
  | 'Restaurant'
  | 'Withdraw'
  | 'Other';

export const FINANCE_CATEGORIES: FinanceCategory[] = [
  'Travel',
  'Groceries',
  'Rent',
  'Electricity',
  'Restaurant',
  'Withdraw',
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
    category: 'Withdraw',
    patterns: [
      /\bbilk\b/i,
      /\bstadtsparkasse\s*duesseldorf\b/i,
      /\bstadtsparkasse\s*düsseldorf\b/i,
      /\bgeldautomat\b/i,
      /\batm\b/i,
      /\bbargeld\b/i,
      /\bauszahlung\b/i,
    ],
  },
  {
    category: 'Restaurant',
    patterns: [
      /\byang\s*guo\s*fu\b/i,
      /\brestaurant\b/i,
      /\bgogi\b/i,
      /\bstarbucks\b/i,
      /\bim\s*fuechschen\b/i,
      /\bim\s*füchschen\b/i,
      /\bbrauerei\b/i,
      /\bcafe\b/i,
      /\bcafé\b/i,
      /\bpizzeria\b/i,
      /\bsushi\b/i,
      /\bmc\s*donald/i,
      /\bburger\s*king\b/i,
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
      /\bexpedia\b/i,
      /\bsncb\b/i,
      /\bnmbs\b/i,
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

/** Collapse Abo/contract IDs, SEPA //tails, and timestamps so related charges share one group. */
export function scrubSubscriptionPayee(payee: string): string {
  const head = payee.split('//')[0] ?? payee;
  return head
    .replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\bAbo\s*\d+\b/gi, ' ')
    .replace(/\bzum\s+\d{2}\.\d{2}\.\d{4}\b/gi, ' ')
    .replace(/\b\d{6,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function subscriptionGroupKey(payee: string | null | undefined): string {
  return scrubSubscriptionPayee(payee ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function subscriptionDisplayName(payee: string | null | undefined): string {
  const cleaned = scrubSubscriptionPayee(payee ?? '');
  return cleaned || (payee ?? '').trim() || '(unknown)';
}

export function normalizePayeeKey(payee: string | null | undefined): string {
  const grouped = subscriptionGroupKey(payee);
  if (grouped) return grouped;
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

/** Suggest safe backfill patches: fill Other→rule, and turn subscription on. */
export function suggestRuleBackfill(
  transactions: Array<{
    id: string;
    payee: string | null;
    description: string | null;
    amount_cents: number;
    booking_date: string | null;
    category: string;
    is_subscription: boolean;
  }>,
): Array<{ id: string; category?: FinanceCategory; is_subscription?: boolean }> {
  const detected = detectSubscriptions(
    transactions.map((txn) => ({
      id: txn.id,
      payee: txn.payee,
      description: txn.description,
      amountCents: txn.amount_cents,
      bookingDate: txn.booking_date,
      isSubscription: txn.is_subscription,
    })),
  );

  const updates: Array<{ id: string; category?: FinanceCategory; is_subscription?: boolean }> = [];
  for (let i = 0; i < transactions.length; i += 1) {
    const txn = transactions[i];
    const det = detected[i];
    const text = `${txn.payee ?? ''} ${txn.description ?? ''}`;
    const suggestedCategory = categorizeTransaction(text);
    const patch: { id: string; category?: FinanceCategory; is_subscription?: boolean } = {
      id: txn.id,
    };
    if (txn.category === 'Other' && suggestedCategory !== 'Other') {
      patch.category = suggestedCategory;
    }
    if (!txn.is_subscription && det.isSubscription) {
      patch.is_subscription = true;
    }
    if (patch.category !== undefined || patch.is_subscription !== undefined) {
      updates.push(patch);
    }
  }
  return updates;
}

export interface SubscriptionGroupLike {
  payee: string;
  group_key: string;
  typical_amount_cents: number;
  last_booking_date: string | null;
  charge_count: number;
  monthly: Array<{ month: string; spend_cents: number }>;
}

/** Re-merge API subscription rows after stronger payee scrubbing (e.g. Urban Sports //tails). */
export function mergeSubscriptionGroups<T extends SubscriptionGroupLike>(subs: T[]): T[] {
  const groups = new Map<string, T>();

  for (const sub of subs) {
    const key = subscriptionGroupKey(sub.payee) || sub.group_key || '(unknown)';
    const display = subscriptionDisplayName(sub.payee);
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        ...sub,
        payee: display,
        group_key: key,
        monthly: sub.monthly.map((m) => ({ ...m })),
      });
      continue;
    }

    const totalCharges = existing.charge_count + sub.charge_count;
    const typical =
      totalCharges > 0
        ? Math.round(
            (existing.typical_amount_cents * existing.charge_count +
              sub.typical_amount_cents * sub.charge_count) /
              totalCharges,
          )
        : existing.typical_amount_cents;

    const byMonth = new Map(existing.monthly.map((m) => [m.month, m.spend_cents]));
    for (const m of sub.monthly) {
      byMonth.set(m.month, (byMonth.get(m.month) ?? 0) + m.spend_cents);
    }

    let last = existing.last_booking_date;
    if (
      sub.last_booking_date &&
      (!last || sub.last_booking_date > last)
    ) {
      last = sub.last_booking_date;
    }

    groups.set(key, {
      ...existing,
      payee: display.length < existing.payee.length ? display : existing.payee,
      typical_amount_cents: typical,
      charge_count: totalCharges,
      last_booking_date: last,
      monthly: Array.from(byMonth.entries())
        .map(([month, spend_cents]) => ({ month, spend_cents }))
        .sort((a, b) => a.month.localeCompare(b.month)),
    });
  }

  return Array.from(groups.values()).sort(
    (a, b) =>
      b.typical_amount_cents - a.typical_amount_cents || a.payee.localeCompare(b.payee),
  );
}
