import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { detectSubscriptions, type FinanceCategory } from './financeCategorize';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** pdfjs TextItem shape we rely on (not re-exported from the package entry). */
type PdfTextItem = {
  str: string;
  transform: number[];
};

export interface ParsedFinanceTransaction {
  bookingDate: string | null;
  valueDate: string | null;
  amountCents: number;
  currency: string;
  payee: string | null;
  description: string | null;
  reference: string | null;
  balanceAfterCents: number | null;
  category: FinanceCategory;
  isSubscription: boolean;
  raw: Record<string, unknown>;
}

export interface ParsedFinanceStatement {
  filename: string;
  accountIban: string | null;
  accountNumber: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalanceCents: number | null;
  closingBalanceCents: number | null;
  currency: string;
  rawMeta: Record<string, unknown>;
  transactions: ParsedFinanceTransaction[];
  textLines: string[];
}

const FOOTER_START =
  /^(Firma:|Kontakt:|Postanschrift:|Telefon:|Telefax:|http:|USt-IdNr|St\.-Nr|HRA |SWIFT\/BIC|Bankleitzahl:|S Mittelbrandenburgische|Mittelbrandenburgische Sparkasse|Anstalt des|Mit freundlichen|Hinweise zum Kontoauszug|Sehr geehrte|Bitte beachten|Anzahl Anlagen|Entgeltabschluss|Entgelte vom|Grundpreis|abzüglich|Abrechnung |Es handelt sich|Rechnungsnummer:|l {2})/i;

const AMOUNT_RE = /^([+-]?)(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})$/;
const TXN_START_RE =
  /^(\d{2}\.\d{2}\.\d{4})\s+(.+)$/;
const IBAN_RE = /\b([A-Z]{2}\d{2}(?:\s?\d{4}){4,7})\b/;
const ACCOUNT_RE = /Privatgirokonto\s+(\d+)/i;
const AUSZUG_RE = /Kontoauszug\s+(\d+)\s*\/\s*(\d{4})/i;
const OPENING_RE =
  /Kontostand am\s+(\d{2}\.\d{2}\.\d{4}).*?Auszug Nr\.\s*\d+\s+(-?\d{1,3}(?:\.\d{3})*,\d{2})/i;
const CLOSING_RE =
  /Kontostand am\s+(\d{2}\.\d{2}\.\d{4}).*?(?:Uhr\s+)?(-?\d{1,3}(?:\.\d{3})*,\d{2})\s*$/i;
const VALUE_DATE_RE = /Wert:\s*(\d{2}\.\d{2}\.\d{4})/i;

function parseGermanAmount(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, '');
  const m = cleaned.match(AMOUNT_RE);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const euros = Number(m[2].replace(/\./g, ''));
  const cents = Number(m[3]);
  if (!Number.isFinite(euros) || !Number.isFinite(cents)) return null;
  return sign * (euros * 100 + cents);
}

function deDateToIso(de: string): string | null {
  const m = de.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function lastDayOfMonth(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month, 0));
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

async function extractLines(data: ArrayBuffer): Promise<string[]> {
  const doc = await getDocument({ data: new Uint8Array(data), useSystemFonts: true }).promise;
  const lines: string[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    let buf = '';

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const textItem = item as PdfTextItem;
      const y = Math.round(textItem.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        const trimmed = buf.trim();
        if (trimmed) lines.push(trimmed);
        buf = '';
      }
      buf += (buf && !buf.endsWith(' ') ? ' ' : '') + textItem.str;
      lastY = y;
    }
    const trimmed = buf.trim();
    if (trimmed) lines.push(trimmed);
  }

  return lines;
}

function isNoiseLine(line: string): boolean {
  if (!line.trim()) return true;
  if (FOOTER_START.test(line)) return true;
  if (/^Seite\s+\d+\s+von\s+\d+$/i.test(line)) return true;
  if (/^Datum\s+Erläuterung\s+Betrag/i.test(line)) return true;
  if (/^Sparkasse$/i.test(line)) return true;
  if (/^Zhongli Shen$/i.test(line)) return true;
  if (/^Herrn$/i.test(line)) return true;
  if (/^\d{5}\s+\S+/i.test(line) && /Düsseldorf|Potsdam|Madrid/i.test(line)) return true;
  if (/^Merowingerstr/i.test(line)) return true;
  return false;
}

function extractPayee(type: string, detailLines: string[]): string | null {
  const first = detailLines.find((l) => l.trim().length > 0) ?? '';
  if (/^Kartenzahlung/i.test(type)) {
    const merchant = first.split(/\s{2,}|\sDebitk\.|\sZahl\.System|\sTeillieferung/)[0]?.trim();
    return merchant || first || type;
  }
  if (/Überweisung|Lastschrift|Echtzeit|Gehalt|Lohn|Rente|Gutschrift/i.test(type)) {
    const payee = first
      .replace(/\bDATUM\s+\d{2}\.\d{2}\.\d{4}.*$/i, '')
      .replace(/\bGläubiger-ID:.*$/i, '')
      .trim();
    return payee || type;
  }
  return first || type;
}

function extractReference(detailLines: string[]): string | null {
  for (const line of detailLines) {
    const creditor = line.match(/Gläubiger-ID:\s*(\S+)/i);
    if (creditor) return creditor[1];
    const foerder = line.match(/Foerderer-ID:\s*(\S+)/i);
    if (foerder) return foerder[1];
    if (/^\d{6,}[-/]?\d*/.test(line.trim())) return line.trim().slice(0, 80);
  }
  return null;
}

export async function parseSparkasseKontoauszug(
  file: File | Blob,
  filename = file instanceof File ? file.name : 'statement.pdf',
): Promise<ParsedFinanceStatement> {
  const buffer = await file.arrayBuffer();
  const textLines = await extractLines(buffer);

  let accountIban: string | null = null;
  let accountNumber: string | null = null;
  let statementMonth: number | null = null;
  let statementYear: number | null = null;
  let openingBalanceCents: number | null = null;
  let closingBalanceCents: number | null = null;
  let openingDate: string | null = null;
  let closingDate: string | null = null;

  const bodyLines: string[] = [];
  for (const line of textLines) {
    if (isNoiseLine(line)) continue;

    const auszug = line.match(AUSZUG_RE);
    if (auszug) {
      statementMonth = Number(auszug[1]);
      statementYear = Number(auszug[2]);
    }

    const account = line.match(ACCOUNT_RE);
    if (account) accountNumber = account[1];

    const iban = line.match(IBAN_RE);
    if (iban) accountIban = iban[1].replace(/\s+/g, '');

    const opening = line.match(OPENING_RE);
    if (opening) {
      openingDate = deDateToIso(opening[1]);
      openingBalanceCents = parseGermanAmount(opening[2]);
      continue;
    }

    const closing = line.match(CLOSING_RE);
    if (closing && !/Auszug Nr/i.test(line)) {
      closingDate = deDateToIso(closing[1]);
      closingBalanceCents = parseGermanAmount(closing[2]);
      continue;
    }

    if (/^Der Kontostand kann Beträge/i.test(line)) continue;

    bodyLines.push(line);
  }

  const periodStart =
    statementYear && statementMonth
      ? `${statementYear}-${String(statementMonth).padStart(2, '0')}-01`
      : openingDate;
  const periodEnd =
    statementYear && statementMonth
      ? lastDayOfMonth(statementYear, statementMonth)
      : closingDate;

  type Draft = {
    bookingDate: string | null;
    valueDate: string | null;
    amountCents: number | null;
    type: string;
    detailLines: string[];
    amountRaw: string | null;
  };

  const drafts: Draft[] = [];
  let current: Draft | null = null;

  const flush = () => {
    if (current) drafts.push(current);
    current = null;
  };

  for (const line of bodyLines) {
    const amountOnly = parseGermanAmount(line.trim());
    if (amountOnly !== null && /^\s*[+-]?\d/.test(line) && AMOUNT_RE.test(line.trim().replace(/\s/g, '')) && current) {
      // Prefer first amount after details; keep if not set yet.
      if (current.amountCents === null) {
        current.amountCents = amountOnly;
        current.amountRaw = line.trim();
      }
      continue;
    }

    // Some amount lines may include trailing spaces already handled; also match
    // pure amount lines even when RE needs comma form without spaces.
    if (current && amountOnly !== null && line.trim().length <= 14 && /,/.test(line)) {
      if (current.amountCents === null) {
        current.amountCents = amountOnly;
        current.amountRaw = line.trim();
      }
      continue;
    }

    const start = line.match(TXN_START_RE);
    if (start) {
      flush();
      const bookingDate = deDateToIso(start[1]);
      const rest = start[2].trim();
      const valueMatch = rest.match(VALUE_DATE_RE);
      current = {
        bookingDate,
        valueDate: valueMatch ? deDateToIso(valueMatch[1]) : bookingDate,
        amountCents: null,
        type: rest.replace(/\s*\/\s*Wert:.*$/i, '').trim(),
        detailLines: [],
        amountRaw: null,
      };
      continue;
    }

    if (current) {
      current.detailLines.push(line);
    }
  }
  flush();

  const parsed = drafts
    .filter((d) => d.amountCents !== null)
    .map((d) => {
      const amountCents = d.amountCents as number;
      const payee = extractPayee(d.type, d.detailLines);
      const description = [d.type, ...d.detailLines].join('\n');
      const reference = extractReference(d.detailLines);
      return {
        bookingDate: d.bookingDate,
        valueDate: d.valueDate,
        amountCents,
        currency: 'EUR',
        payee,
        description,
        reference,
        balanceAfterCents: null as number | null,
        // Categories come from Gemini backfill after import.
        category: 'Other' as const,
        isSubscription: false,
        raw: {
          type: d.type,
          detailLines: d.detailLines,
          amountRaw: d.amountRaw,
          bookingDateRaw: d.bookingDate,
        },
      };
    });

  const withSubs = detectSubscriptions(parsed);

  // Running balance from opening when available.
  if (openingBalanceCents !== null) {
    let bal = openingBalanceCents;
    for (const txn of withSubs) {
      bal += txn.amountCents;
      txn.balanceAfterCents = bal;
    }
  }

  return {
    filename,
    accountIban,
    accountNumber,
    periodStart,
    periodEnd,
    openingBalanceCents,
    closingBalanceCents,
    currency: 'EUR',
    rawMeta: {
      bank: 'Mittelbrandenburgische Sparkasse',
      statementMonth,
      statementYear,
      openingDate,
      closingDate,
      lineCount: textLines.length,
      transactionCount: withSubs.length,
    },
    transactions: withSubs,
    textLines,
  };
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
