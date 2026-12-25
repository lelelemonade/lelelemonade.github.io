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
  /** Enrichment schema version on this row (0 = never enriched). */
  version?: number;
  /** Code target; rows with version < enrich_target_version need fix. */
  enrich_target_version?: number;
  created_at: number;
  updated_at: number;
  /** Present on list results when search matched an alternate form, not the lemma. */
  matched_form?: WordForm;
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

export interface SenseExample {
  id: string;
  sentence: string;
  translation_zh: string;
  sort_order: number;
}

export interface WordSense {
  id: string;
  glosses_zh: string[];
  notes: string;
  examples: SenseExample[];
  sort_order: number;
}

export interface WordForm {
  id: string;
  surface: string;
  label: string;
  sort_order: number;
}

export type WordsSort = 'frequency' | 'newest' | 'oldest';

export interface WordDetail {
  id: string;
  language: string;
  lemma: string;
  pos: string;
  learned: boolean;
  explanations_zh: string[];
  metadata: Record<string, unknown>;
  frequency_rank?: number | null;
  version?: number;
  enrich_target_version?: number;
  created_at: number;
  updated_at: number;
  links: LinkedWord[];
  senses?: WordSense[];
  forms?: WordForm[];
}

/** True when the word still needs the shared enrich / fix path. */
export function wordNeedsEnrich(word: {
  version?: number;
  enrich_target_version?: number;
}): boolean {
  const version = word.version ?? 0;
  const target = word.enrich_target_version ?? 2;
  return version < target;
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
  version?: number;
  enrich_target_version?: number;
  /** @deprecated Prefer version < enrich_target_version */
  fixed?: boolean;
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
  sort?: WordsSort;
  cursor?: string;
  limit?: number;
}): Promise<{ words: Word[]; next_cursor: string | null; sort?: WordsSort }> {
  const search = new URLSearchParams();
  if (params.lang) search.set('lang', params.lang);
  if (params.q) search.set('q', params.q);
  if (params.pos) search.set('pos', params.pos);
  if (params.learned === true) search.set('learned', '1');
  if (params.learned === false) search.set('learned', '0');
  if (params.sort && params.sort !== 'frequency') search.set('sort', params.sort);
  if (params.cursor) search.set('cursor', params.cursor);
  if (params.limit) search.set('limit', String(params.limit));
  const response = await fetch(`${API_BASE}/languages/words?${search}`);
  const data = await parseJson<{
    words: Word[];
    next_cursor: string | null;
    sort?: WordsSort;
  }>(response);
  return {
    ...data,
    words: (data.words ?? []).map(withLemmaCasing),
  };
}

function withLemmaCasing<T extends { language: string; pos: string; lemma: string }>(
  word: T,
): T {
  return {
    ...word,
    lemma: normalizeLemmaCasing(word.language, word.pos, word.lemma),
  };
}

function normalizeWordDetail(
  raw: WordDetail & {
    word?: Omit<WordDetail, 'links' | 'senses' | 'forms'>;
    links?: LinkedWord[];
    senses?: WordSense[];
    forms?: WordForm[];
  },
): WordDetail {
  if (raw.word) {
    const base = withLemmaCasing(raw.word);
    return {
      ...base,
      links: (raw.links ?? []).map(withLemmaCasing),
      senses: raw.senses ?? [],
      forms: raw.forms ?? [],
    };
  }
  const base = withLemmaCasing(raw);
  return {
    ...base,
    links: (raw.links ?? []).map(withLemmaCasing),
    senses: raw.senses ?? [],
    forms: raw.forms ?? [],
  };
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

/** Run the same enrichment path as the word-fix cron for one word. */
export async function fixWord(id: string): Promise<WordDetail> {
  const response = await fetch(`${API_BASE}/languages/words/${encodeURIComponent(id)}/fix`, {
    method: 'POST',
    headers: requireAuthHeaders(),
  });
  return normalizeWordDetail(await parseJson(response));
}

/** Normalize DE gender tokens to `m` | `f` | `n`. */
export function normalizeGermanGender(raw: unknown): 'm' | 'f' | 'n' | null {
  if (typeof raw !== 'string') return null;
  const token = raw.trim().toLowerCase();
  if (token === 'm' || token === 'maskulin' || token === 'masculine' || token === 'der') {
    return 'm';
  }
  if (token === 'f' || token === 'feminin' || token === 'feminine' || token === 'die') {
    return 'f';
  }
  if (token === 'n' || token === 'neutrum' || token === 'neuter' || token === 'das') {
    return 'n';
  }
  return null;
}

/** Nominative singular definite article for a German gender token. */
export function germanDefiniteArticle(gender: unknown): 'der' | 'die' | 'das' | null {
  const g = normalizeGermanGender(gender);
  if (g === 'm') return 'der';
  if (g === 'f') return 'die';
  if (g === 'n') return 'das';
  return null;
}

/** Only German nouns keep an initial capital; other lemmas are lowercased. */
export function normalizeLemmaCasing(
  language: string,
  pos: string,
  lemma: string,
): string {
  const trimmed = lemma.trim();
  if (!trimmed) return '';
  if (language === 'ja') return trimmed;
  const locale = language === 'de' ? 'de' : 'en';
  const lower = trimmed.toLocaleLowerCase(locale);
  if (language === 'de' && pos === 'noun') {
    return capitalizeFirstLetter(lower, locale);
  }
  return lower;
}

function capitalizeFirstLetter(value: string, locale: string): string {
  const chars = Array.from(value);
  for (let i = 0; i < chars.length; i += 1) {
    if (/\p{L}/u.test(chars[i]!)) {
      chars[i] = chars[i]!.toLocaleUpperCase(locale);
      break;
    }
  }
  return chars.join('');
}

/** Display/speak string for a DE noun lemma with article when gender is known. */
export function formatGermanNounLemma(lemma: string, gender: unknown): string {
  const clean = normalizeLemmaCasing('de', 'noun', lemma.replace(/\//g, ''));
  if (!clean) return '';
  const article = germanDefiniteArticle(gender);
  return article ? `${article} ${clean}` : clean;
}

/** Nominative plural definite article + surface (always `die`). */
export function formatGermanPluralSurface(surface: string): string {
  const clean = normalizeLemmaCasing('de', 'noun', surface.replace(/\//g, ''));
  if (!clean) return '';
  return `die ${clean}`;
}

export function isGermanNoun(word: { language: string; pos: string }): boolean {
  return word.language === 'de' && word.pos === 'noun';
}

/** True when a Plural form label should get `die`. */
export function isGermanPluralFormLabel(label: string | undefined | null): boolean {
  if (!label) return false;
  return label.trim().toLowerCase() === 'plural';
}

/**
 * Display/speak text for a vocabulary lemma. DE nouns get der/die/das when gender is known.
 * Only German nouns are capitalized.
 */
export function displayLemmaForWord(word: {
  language: string;
  pos: string;
  lemma: string;
  metadata?: Record<string, unknown>;
}): string {
  const lemma = normalizeLemmaCasing(word.language, word.pos, word.lemma);
  if (!isGermanNoun(word)) return lemma;
  return formatGermanNounLemma(lemma, word.metadata?.gender);
}

/**
 * If this is a DE noun missing gender, run cron-equivalent fix and return updated detail.
 * Otherwise returns null (caller keeps current word).
 */
export async function ensureGermanNounGrammar(
  word: { id: string; language: string; pos: string; metadata?: Record<string, unknown> },
): Promise<WordDetail | null> {
  if (!isGermanNoun(word)) return null;
  if (germanDefiniteArticle(word.metadata?.gender)) return null;
  return fixWord(word.id);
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
  const pos = body.pos ?? 'other';
  const response = await fetch(`${API_BASE}/languages/words`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify({
      ...body,
      pos,
      lemma: normalizeLemmaCasing(body.language, pos, body.lemma),
    }),
  });
  return normalizeWordDetail(await parseJson(response));
}

export async function putWordSenses(
  id: string,
  senses: Array<{
    glosses_zh: string[];
    notes?: string;
    examples?: Array<{ sentence: string; translation_zh?: string }>;
  }>,
): Promise<WordDetail> {
  const response = await fetch(
    `${API_BASE}/languages/words/${encodeURIComponent(id)}/senses`,
    {
      method: 'PUT',
      headers: requireAuthHeaders(),
      body: JSON.stringify({ senses }),
    },
  );
  return normalizeWordDetail(await parseJson(response));
}

export async function putWordForms(
  id: string,
  forms: Array<{ surface: string; label?: string }>,
): Promise<WordDetail> {
  const response = await fetch(
    `${API_BASE}/languages/words/${encodeURIComponent(id)}/forms`,
    {
      method: 'PUT',
      headers: requireAuthHeaders(),
      body: JSON.stringify({ forms }),
    },
  );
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
  /** Detected input language: zh | de | en | ja */
  input_language?: string | null;
  source?: 'llm' | 'azure_fallback' | string;
  timings?: { llm_ms: number; azure_ms: number };
}

export interface ExplainModelInfo {
  id: string;
  name: string;
  description?: string | null;
  input_price_per_m?: number | null;
  output_price_per_m?: number | null;
}

export interface ExplainModelsResponse {
  default: string;
  source: string;
  models: ExplainModelInfo[];
}

/** Gemini free-tier catalog for the vocab coach picker (admin only). */
export async function fetchExplainModels(
  signal?: AbortSignal,
): Promise<ExplainModelsResponse> {
  const response = await fetch(`${API_BASE}/languages/explain/models`, {
    method: 'GET',
    headers: requireAuthHeaders(),
    signal,
  });
  return parseJson(response);
}

/** Gemini vocabulary coach (admin only). */
export async function explainWord(
  message: string,
  options?: { model?: string; signal?: AbortSignal },
): Promise<ExplainResult> {
  const body: { message: string; model?: string } = { message };
  if (options?.model?.trim()) body.model = options.model.trim();
  const response = await fetch(`${API_BASE}/languages/explain`, {
    method: 'POST',
    headers: requireAuthHeaders(),
    body: JSON.stringify(body),
    signal: options?.signal,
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

/** Wiktionary-backed sense preview from `/languages/words/propose` (read-only). */
export interface ProposalSenseExample {
  sentence: string;
  translation_zh?: string | null;
}

export interface ProposalSensePreview {
  glosses_zh: string[];
  examples: ProposalSenseExample[];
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
  /** Optional Wiktionary senses + examples for the Add Word review step. */
  senses_preview?: ProposalSensePreview[];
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

const SPEECH_LANG_CANDIDATES: Record<string, string[]> = {
  de: ['de-DE', 'de'],
  ja: ['ja-JP', 'ja'],
  en: ['en-US', 'en-GB', 'en'],
};

/** Apple/WebKit speech voices that read more naturally for short lemmas. */
const VOICE_NAME_SCORE: Record<string, number> = {
  samantha: 40,
  alex: 38,
  aaron: 36,
  nicky: 34,
  karen: 30,
  daniel: 40,
  anna: 38,
  markus: 36,
  kyoko: 40,
  otoya: 38,
};

let cachedVoices: SpeechSynthesisVoice[] = [];
let speakSettleTimer: ReturnType<typeof setTimeout> | null = null;
let iosSpeechWatchdog: ReturnType<typeof setInterval> | null = null;
/** iOS GC-collects local SpeechSynthesisUtterance refs before playback starts. */
let activeUtterance: SpeechSynthesisUtterance | null = null;

function normalizeVoiceLang(lang: string): string {
  return lang.replace(/_/g, '-').toLowerCase();
}

function speechLanguageKey(language: string): string {
  const key = language.trim().toLowerCase();
  if (key in SPEECH_LANG) return key;
  if (key.startsWith('en')) return 'en';
  if (key.startsWith('de')) return 'de';
  if (key.startsWith('ja')) return 'ja';
  return key.slice(0, 2);
}

function primarySpeechLang(language: string): string {
  const key = speechLanguageKey(language);
  return SPEECH_LANG[key] ?? 'en-US';
}

function speechLangCandidates(language: string): string[] {
  const key = speechLanguageKey(language);
  return SPEECH_LANG_CANDIDATES[key] ?? [primarySpeechLang(language)];
}

function isAppleSpeechWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos =
    /iP(?:hone|ad|od)/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari =
    /Safari\//.test(ua) &&
    !/Chrome\//.test(ua) &&
    !/Chromium\//.test(ua) &&
    !/Edg\//.test(ua);
  return isIos || isSafari;
}

/**
 * iOS Safari often ignores speak() on pointerdown (no user activation for Web Speech).
 * Visual press feedback can still run on pointerdown; queue audio on click.
 */
export function shouldSpeakOnPointerDown(): boolean {
  return !isAppleSpeechWebKit();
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

function scoreVoiceForLanguage(
  voice: SpeechSynthesisVoice,
  language: string,
  langTag: string,
): number {
  const norm = normalizeVoiceLang(voice.lang);
  const wanted = normalizeVoiceLang(langTag);
  const langPrefix = speechLanguageKey(language);
  if (!norm.startsWith(langPrefix)) return -1;

  let score = 0;
  if (norm === wanted) score += 60;
  else if (norm.startsWith(wanted.slice(0, 2))) score += 30;
  if (voice.localService) score += 25;
  if (langPrefix === 'en' && norm.startsWith('en-us')) score += 20;
  if (langPrefix === 'de' && norm.startsWith('de-de')) score += 15;
  if (langPrefix === 'ja' && norm.startsWith('ja-jp')) score += 15;

  const name = voice.name.toLowerCase();
  for (const [needle, bonus] of Object.entries(VOICE_NAME_SCORE)) {
    if (name.includes(needle)) score += bonus;
  }
  if (/low quality|bad/.test(name)) score -= 30;

  // Enhanced/Siri voices show up in getVoices() on iOS 16+ but speak() is a
  // silent no-op (no start/end/error). Compact voices actually play.
  if (isAppleSpeechWebKit()) {
    if (/compact/.test(name)) score += 45;
    if (/siri|premium|enhanced|neural|novelty/.test(name)) score -= 50;
    if (voice.default) score -= 20;
  } else if (/compact/.test(name)) {
    score -= 30;
  }

  return score;
}

function pickVoiceForLanguage(language: string): SpeechSynthesisVoice | undefined {
  const voices = refreshVoices();
  if (voices.length === 0) return undefined;

  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -1;

  for (const langTag of speechLangCandidates(language)) {
    for (const voice of voices) {
      const score = scoreVoiceForLanguage(voice, language, langTag);
      if (score > bestScore) {
        bestScore = score;
        best = voice;
      }
    }
  }

  return best;
}

function stopIosSpeechWatchdog(): void {
  if (iosSpeechWatchdog !== null) {
    clearInterval(iosSpeechWatchdog);
    iosSpeechWatchdog = null;
  }
}

function startIosSpeechWatchdog(utterance: SpeechSynthesisUtterance): void {
  if (!isAppleSpeechWebKit()) return;
  stopIosSpeechWatchdog();
  const synth = window.speechSynthesis;
  iosSpeechWatchdog = window.setInterval(() => {
    if (!synth.speaking && !synth.pending) {
      stopIosSpeechWatchdog();
      return;
    }
    synth.pause();
    synth.resume();
  }, 250);
  const cleanup = () => stopIosSpeechWatchdog();
  utterance.addEventListener('end', cleanup);
  utterance.addEventListener('error', cleanup);
}

function primeSpeechInUserGesture(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const synth = window.speechSynthesis;
  if (typeof synth.resume === 'function') synth.resume();
  refreshVoices();
}

const BENIGN_SPEECH_ERRORS = new Set(['canceled', 'interrupted']);
const SPEECH_START_TIMEOUT_MS = 2500;
let speakGeneration = 0;

function formatThrown(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  if (typeof error === 'string') {
    return error;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function formatSpeechDiagnostics(params: {
  reason: string;
  language: string;
  utterance?: SpeechSynthesisUtterance;
  event?: SpeechSynthesisErrorEvent;
  thrown?: unknown;
}): string {
  const lines: string[] = [params.reason];
  if (params.event) {
    lines.push(`SpeechSynthesisErrorEvent.error: ${params.event.error || '(empty)'}`);
    lines.push(`event.type: ${params.event.type}`);
    if (typeof params.event.charIndex === 'number') {
      lines.push(`event.charIndex: ${params.event.charIndex}`);
    }
    if (typeof params.event.elapsedTime === 'number') {
      lines.push(`event.elapsedTime: ${params.event.elapsedTime}`);
    }
    const extra = params.event as SpeechSynthesisErrorEvent & { message?: string };
    if (extra.message) lines.push(`event.message: ${extra.message}`);
  }
  if (params.thrown !== undefined) {
    lines.push(`thrown: ${formatThrown(params.thrown)}`);
  }
  lines.push(`text: ${params.utterance?.text ?? '(n/a)'}`);
  lines.push(`requested language: ${params.language}`);
  lines.push(`utterance.lang: ${params.utterance?.lang ?? '(n/a)'}`);
  const voice = params.utterance?.voice;
  lines.push(
    voice
      ? `voice: ${voice.name} lang=${voice.lang} local=${String(voice.localService)} default=${String(voice.default)}`
      : 'voice: (none — iOS often ignores lang unless a voice is set)',
  );
  const voices = refreshVoices();
  const langs = [...new Set(voices.map((v) => v.lang || '(blank)'))].join(', ');
  lines.push(`voices loaded: ${voices.length}${langs ? ` [${langs}]` : ''}`);
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    const synth = window.speechSynthesis;
    lines.push(
      `synth: speaking=${String(synth.speaking)} pending=${String(synth.pending)} paused=${String(synth.paused)}`,
    );
  } else {
    lines.push('synth: window.speechSynthesis is undefined');
  }
  if (typeof navigator !== 'undefined') {
    lines.push(`userAgent: ${navigator.userAgent}`);
  }
  return lines.join('\n');
}

function queueUtterance(text: string, language: string, generation: number): Promise<void> {
  const synth = window.speechSynthesis;
  const langTag = primarySpeechLang(language);
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = langTag;
  utterance.rate = 1;
  utterance.pitch = 1;
  utterance.volume = 1;
  const voice = pickVoiceForLanguage(language);
  // iOS Safari ignores lang alone unless a voice is set — but default/Siri
  // voices (e.g. Anna) list successfully and then never start. Prefer compact;
  // if that is all we have, leave voice unset rather than bind the Siri one.
  const appleUnusableDefault =
    isAppleSpeechWebKit() &&
    !!voice &&
    voice.default &&
    !/compact/i.test(voice.name);
  if (voice && !appleUnusableDefault) {
    utterance.voice = voice;
    utterance.lang = voice.lang || langTag;
  }

  activeUtterance = utterance;

  return new Promise((resolve, reject) => {
    let settled = false;
    let started = false;
    let startTimer: number | null = null;

    const finishOk = () => {
      if (settled) return;
      settled = true;
      if (startTimer !== null) window.clearTimeout(startTimer);
      if (activeUtterance === utterance) activeUtterance = null;
      resolve();
    };

    const finishFail = (message: string) => {
      if (settled) return;
      settled = true;
      if (startTimer !== null) window.clearTimeout(startTimer);
      if (activeUtterance === utterance) activeUtterance = null;
      reject(new Error(message));
    };

    const onStart = () => {
      started = true;
      if (startTimer !== null) {
        window.clearTimeout(startTimer);
        startTimer = null;
      }
    };

    const onError = (event: SpeechSynthesisErrorEvent) => {
      if (generation !== speakGeneration) {
        finishOk();
        return;
      }
      const code = event.error;
      if (BENIGN_SPEECH_ERRORS.has(code)) {
        finishOk();
        return;
      }
      finishFail(
        formatSpeechDiagnostics({
          reason: 'Web Speech API reported an error (SpeechSynthesisErrorEvent).',
          language,
          utterance,
          event,
        }),
      );
    };

    // WebKit is unreliable with addEventListener on utterances; set both.
    utterance.onstart = onStart;
    utterance.onend = finishOk;
    utterance.onerror = onError;
    utterance.addEventListener('start', onStart);
    utterance.addEventListener('end', finishOk);
    utterance.addEventListener('error', onError);

    startTimer = window.setTimeout(() => {
      if (settled || started || generation !== speakGeneration) return;
      // Audio is actually playing; wait for end/error instead of false-alarming.
      if (synth.speaking) return;
      finishFail(
        formatSpeechDiagnostics({
          reason: `No start/end/error event after ${SPEECH_START_TIMEOUT_MS}ms (browser did not fire SpeechSynthesisErrorEvent).`,
          language,
          utterance,
        }),
      );
    }, SPEECH_START_TIMEOUT_MS);

    startIosSpeechWatchdog(utterance);
    try {
      synth.speak(utterance);
    } catch (thrown) {
      stopIosSpeechWatchdog();
      finishFail(
        formatSpeechDiagnostics({
          reason: 'speechSynthesis.speak() threw.',
          language,
          utterance,
          thrown,
        }),
      );
    }
  });
}

/**
 * Normalize text before TTS.
 * For Japanese, strips parenthetical word annotations / furigana such as
 * `私(わたし)` or `会（あ）` so the engine does not pronounce readings twice.
 */
export function prepareSpeechText(text: string, language: string): string {
  let out = text.replace(/\//g, '').trim();
  if (!out) return '';
  if (speechLanguageKey(language) === 'ja') {
    out = out.replace(/[（(][^）)]*[）)]/g, '');
    out = out.replace(/\s+/g, ' ').trim();
  }
  return out;
}

/**
 * Pronounce a lemma via the browser Web Speech API.
 * Hardened for iOS Safari: compact (not Siri) voices, retained utterance,
 * speak on click, skip cancel→speak, keep speak() in the user gesture.
 * Rejects with a diagnostic string when the browser reports (or silently fails) playback.
 */
export function speakLemma(lemma: string, language: string): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('window is undefined (not a browser).'));
  }
  if (!window.speechSynthesis) {
    return Promise.reject(
      new Error(
        formatSpeechDiagnostics({
          reason: 'window.speechSynthesis is undefined — this browser has no Web Speech API.',
          language,
        }),
      ),
    );
  }
  const text = prepareSpeechText(lemma, language);
  if (!text) return Promise.resolve();

  const generation = ++speakGeneration;
  const synth = window.speechSynthesis;
  primeSpeechInUserGesture();

  if (speakSettleTimer !== null) {
    clearTimeout(speakSettleTimer);
    speakSettleTimer = null;
  }

  if (synth.speaking || synth.pending) {
    // cancel() then speak() in the same turn is dropped on iOS with no events.
    if (!isAppleSpeechWebKit()) {
      synth.cancel();
      stopIosSpeechWatchdog();
      return new Promise((resolve, reject) => {
        speakSettleTimer = setTimeout(() => {
          speakSettleTimer = null;
          if (generation !== speakGeneration) {
            resolve();
            return;
          }
          queueUtterance(text, language, generation).then(resolve, reject);
        }, 120);
      });
    }
  }

  return queueUtterance(text, language, generation);
}

if (typeof window !== 'undefined') {
  ensureSpeechVoices();
}
