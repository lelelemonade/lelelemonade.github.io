import { loadAdminSession } from './authService';

const API_BASE = 'https://api.zhongli.dev';

export type WordLanguage = 'de' | 'en' | 'ja';
export type WordPos = 'verb' | 'noun' | 'adjective' | 'adverb' | 'other';

export interface Word {
  id: string;
  language: WordLanguage | string;
  lemma: string;
  pos: WordPos | string;
  learned: boolean;
  explanations_zh: string[];
  metadata: Record<string, unknown>;
  /** 1 = most common; omitted/null when unknown. */
  frequency_rank?: number | null;
  /** True after admin finished audit / approved fixes. */
  fixed?: boolean;
  created_at: number;
  updated_at: number;
}

export interface LinkMetadata {
  note_zh?: string;
}

export interface LinkedWord {
  id: string;
  language: string;
  lemma: string;
  pos: string;
  learned: boolean;
  direction: 'in' | 'out' | string;
  link_metadata?: LinkMetadata | Record<string, unknown>;
}

export interface WordDetail {
  id: string;
  language: string;
  lemma: string;
  pos: string;
  learned: boolean;
  explanations_zh: string[];
  metadata: Record<string, unknown>;
  frequency_rank?: number | null;
  fixed?: boolean;
  created_at: number;
  updated_at: number;
  links: LinkedWord[];
}

export type AuditProposalKind =
  | 'lemma'
  | 'pos'
  | 'explanations_zh'
  | 'frequency_rank'
  | 'metadata.gender'
  | 'metadata.plural'
  | 'metadata.dwds_frequency'
  | 'link.en'
  | 'link.ja'
  | string;

export interface AuditLinkProposed {
  language: string;
  lemma: string;
  pos?: string;
  explanations_zh?: string[];
}

export interface AuditProposal {
  id: string;
  kind: AuditProposalKind;
  current: unknown;
  proposed: unknown;
  confidence: 'high' | 'medium' | 'low' | string;
  source: string;
  reason: string;
}

export interface WordAuditResult {
  word_id: string;
  fixed: boolean;
  proposals: AuditProposal[];
}

export interface LanguageStats {
  languages: Record<
    string,
    {
      total: number;
      learned: number;
      by_pos?: Record<string, { total: number; learned: number }>;
    }
  >;
  side_learning?: Record<string, { status: string; note: string }>;
}

export interface WiktionaryExample {
  text: string;
  translation?: string;
}

export interface WiktionaryResult {
  lemma: string;
  language: string;
  definitions: unknown;
  en_definitions: unknown;
  /** Legacy string[] or structured rows with optional translation. */
  examples: Array<string | WiktionaryExample>;
  audio: string[];
  candidates: Array<{ lemma: string; language: string; source: string }>;
}

function authHeaders(): HeadersInit {
  const session = loadAdminSession();
  if (!session) return { 'Content-Type': 'application/json' };
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.token}`,
  };
}

/** Billing / mutating Languages APIs — require a live passkey admin session. */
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

export async function fetchLanguageStats(): Promise<LanguageStats> {
  const response = await fetch(`${API_BASE}/languages/stats`);
  return parseJson(response);
}

export async function fetchWords(params: {
  lang?: string;
  q?: string;
  pos?: string;
  learned?: boolean;
  cursor?: string;
  limit?: number;
}): Promise<{ words: Word[]; next_cursor: string | null }> {
  const search = new URLSearchParams();
  if (params.lang) search.set('lang', params.lang);
  if (params.q) search.set('q', params.q);
  if (params.pos) search.set('pos', params.pos);
  if (params.learned === true) search.set('learned', '1');
  if (params.learned === false) search.set('learned', '0');
  if (params.cursor) search.set('cursor', params.cursor);
  if (params.limit) search.set('limit', String(params.limit));
  const response = await fetch(`${API_BASE}/languages/words?${search}`);
  return parseJson(response);
}

function normalizeWordDetail(raw: WordDetail & { word?: Omit<WordDetail, 'links'>; links?: LinkedWord[] }): WordDetail {
  if (raw.word) {
    return { ...raw.word, links: raw.links ?? [] };
  }
  return { ...raw, links: raw.links ?? [] };
}

export async function fetchWord(id: string): Promise<WordDetail> {
  const response = await fetch(`${API_BASE}/languages/words/${encodeURIComponent(id)}`);
  return normalizeWordDetail(await parseJson(response));
}

export async function patchWord(
  id: string,
  body: Partial<{
    lemma: string;
    pos: string;
    learned: boolean;
    explanations_zh: string[];
    metadata: Record<string, unknown>;
    frequency_rank: number | null;
    fixed: boolean;
  }>,
): Promise<WordDetail> {
  const response = await fetch(`${API_BASE}/languages/words/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: requireAuthHeaders(),
    body: JSON.stringify(body),
  });
  return normalizeWordDetail(await parseJson(response));
}

export async function fetchWordAudit(id: string): Promise<WordAuditResult> {
  const response = await fetch(`${API_BASE}/languages/words/${encodeURIComponent(id)}/audit`, {
    headers: requireAuthHeaders(),
  });
  return parseJson(response);
}

export async function createWord(body: {
  language: string;
  lemma: string;
  pos?: string;
  learned?: boolean;
  explanations_zh?: string[];
  metadata?: Record<string, unknown>;
  frequency_rank?: number | null;
  link_to?: string[];
}): Promise<WordDetail> {
  const response = await fetch(`${API_BASE}/languages/words`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify(body),
  });
  return normalizeWordDetail(await parseJson(response));
}

export async function createLink(body: {
  from_word_id: string;
  to_word_id: string;
  relation?: string;
  metadata?: LinkMetadata | Record<string, unknown>;
}): Promise<void> {
  const response = await fetch(`${API_BASE}/languages/links`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify(body),
  });
  await parseJson(response);
}

export async function deleteLink(body: {
  from_word_id: string;
  to_word_id: string;
  relation?: string;
}): Promise<void> {
  const response = await fetch(`${API_BASE}/languages/links`, {
    method: 'DELETE',
    headers: requireAuthHeaders(),
    body: JSON.stringify(body),
  });
  await parseJson(response);
}

export async function importCsv(pos: string, csv: string): Promise<{
  imported: number;
  linked_en: number;
  overwritten?: number;
  errors: string[];
  truncated?: boolean;
}> {
  const response = await fetch(`${API_BASE}/languages/import`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify({ pos, csv }),
  });
  return parseJson(response);
}

export async function fetchWiktionary(params: {
  lemma: string;
  lang?: string;
  candidates?: boolean;
}): Promise<WiktionaryResult> {
  const search = new URLSearchParams();
  search.set('lemma', params.lemma);
  if (params.lang) search.set('lang', params.lang);
  if (params.candidates) search.set('candidates', '1');
  const response = await fetch(`${API_BASE}/languages/wiktionary?${search}`, {
    headers: params.candidates ? authHeaders() : undefined,
  });
  return parseJson(response);
}

export interface TranslateItem {
  text: string;
  translated: string;
  from: string;
  to: string;
  cached: boolean;
}

export async function translateTexts(params: {
  texts: string[];
  from?: string;
  to?: string;
}): Promise<{ translations: TranslateItem[]; to: string }> {
  const response = await fetch(`${API_BASE}/languages/translate`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify({
      texts: params.texts,
      from: params.from,
      to: params.to ?? 'zh-Hans',
    }),
  });
  return parseJson(response);
}

export interface ExplainAlternative {
  lemma: string;
  pos?: string | null;
  note_zh?: string | null;
}

export interface ExplainProposal {
  language: WordLanguage | string;
  lemma: string;
  pos: WordPos | string;
  explanations_zh: string[];
  note_zh?: string | null;
  exists: boolean;
  existing_id?: string | null;
}

export interface LexiconZh {
  summary?: string;
  register?: string;
  politeness?: string;
  listener_feel?: string;
  usage?: string;
  culture?: string;
}

export interface ExplainResult {
  explanation_zh: string;
  lexicon_zh?: LexiconZh;
  azure_literals: {
    de?: string | null;
    en?: string | null;
    ja?: string | null;
  };
  alternatives: {
    de: ExplainAlternative[];
    en: ExplainAlternative[];
    ja: ExplainAlternative[];
  };
  proposals: ExplainProposal[];
  model: string;
}

/** Workers AI + Azure vocabulary coach (admin only). */
export async function explainWord(message: string): Promise<ExplainResult> {
  const response = await fetch(`${API_BASE}/languages/explain`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify({ message }),
  });
  return parseJson(response);
}

export interface ProposedLink {
  language: string;
  lemma: string;
  pos: string;
  explanations_zh: string[];
}

export interface ExistingWordHit {
  id: string;
  language: string;
  lemma: string;
  pos: string;
}

/** Draft for a word that is not saved until the owner approves it. */
export interface WordProposal {
  language: WordLanguage | string;
  lemma: string;
  pos: string;
  explanations_zh: string[];
  frequency_rank: number | null;
  metadata: Record<string, unknown>;
  links: ProposedLink[];
  existing: ExistingWordHit[];
}

/** Fill in gloss, frequency, part of speech, and related lemmas. Does not write. */
export async function proposeWord(body: {
  text: string;
  language?: WordLanguage;
}): Promise<WordProposal> {
  const payload: { text: string; language?: WordLanguage } = { text: body.text };
  if (body.language) payload.language = body.language;
  const response = await fetch(`${API_BASE}/languages/words/propose`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson(response);
}

/** BCP-47 tags used for Web Speech; iOS Safari also needs an explicit matching voice. */
const SPEECH_LANG: Record<string, string> = {
  de: 'de-DE',
  ja: 'ja-JP',
  en: 'en-US',
};

let cachedVoices: SpeechSynthesisVoice[] = [];
let speakSettleTimer: ReturnType<typeof setTimeout> | null = null;

function normalizeVoiceLang(lang: string): string {
  return lang.replace(/_/g, '-').toLowerCase();
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return cachedVoices;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) cachedVoices = voices;
  return cachedVoices;
}

function ensureSpeechVoices(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  refreshVoices();
  const synth = window.speechSynthesis;
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', () => {
      refreshVoices();
    });
  } else {
    synth.onvoiceschanged = () => {
      refreshVoices();
    };
  }
  // Safari often returns [] on the first getVoices(); poll briefly so a voice
  // is ready before the user taps Speak.
  let attempts = 0;
  const poll = () => {
    if (refreshVoices().length > 0 || attempts >= 20) return;
    attempts += 1;
    window.setTimeout(poll, 100);
  };
  poll();
}

function pickVoiceForLang(langTag: string): SpeechSynthesisVoice | undefined {
  const voices = refreshVoices();
  if (voices.length === 0) return undefined;

  const wanted = normalizeVoiceLang(langTag);
  const prefix = wanted.slice(0, 2);

  const exact =
    voices.find((v) => normalizeVoiceLang(v.lang) === wanted) ??
    voices.find((v) => normalizeVoiceLang(v.lang).startsWith(prefix));

  if (!exact) return undefined;

  // Prefer a local voice when several match the same language.
  const sameLang = voices.filter((v) =>
    normalizeVoiceLang(v.lang).startsWith(prefix),
  );
  return sameLang.find((v) => v.localService) ?? exact;
}

function queueUtterance(text: string, langTag: string): void {
  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = langTag;
  const voice = pickVoiceForLang(langTag);
  // iOS Safari ignores lang alone and keeps the English default unless voice is set.
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
}

/**
 * Pronounce a lemma via the browser Web Speech API.
 * Hardened for iOS Safari: explicit voice selection, avoid cancel→speak races,
 * and keep the first speak() synchronous inside the user gesture.
 */
export function speakLemma(lemma: string, language: string): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const text = lemma.replace(/\//g, '').trim();
  if (!text) return;

  const langTag = SPEECH_LANG[language] ?? 'en-US';
  const synth = window.speechSynthesis;

  if (speakSettleTimer !== null) {
    clearTimeout(speakSettleTimer);
    speakSettleTimer = null;
  }

  const run = () => queueUtterance(text, langTag);

  // cancel() then immediate speak() often drops the next utterance in WebKit.
  // Only interrupt when something is already queued/playing, then settle briefly.
  if (synth.speaking || synth.pending) {
    synth.cancel();
    speakSettleTimer = setTimeout(() => {
      speakSettleTimer = null;
      run();
    }, 120);
    return;
  }

  run();
}

if (typeof window !== 'undefined') {
  ensureSpeechVoices();
}
