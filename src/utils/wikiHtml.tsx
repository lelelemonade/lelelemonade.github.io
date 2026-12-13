import React from 'react';
import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';

const INLINE_TAGS = new Set(['b', 'strong', 'i', 'em', 'a', 'span']);

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Keep only safe inline markup from Wiktionary HTML; unwrap everything else. */
export function sanitizeWikiHtml(html: string): string {
  if (typeof DOMParser === 'undefined') {
    return escapeText(html.replace(/<[^>]+>/g, ''));
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeText(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    const children = Array.from(el.childNodes).map(walk).join('');
    if (!INLINE_TAGS.has(tag)) return children;
    if (tag === 'b' || tag === 'strong') return `<strong>${children}</strong>`;
    if (tag === 'i' || tag === 'em') return `<em>${children}</em>`;
    if (tag === 'a') {
      const rawHref = el.getAttribute('href') ?? '';
      const href =
        rawHref.startsWith('/wiki/') ||
        rawHref.startsWith('https://en.wiktionary.org/') ||
        rawHref.startsWith('https://de.wiktionary.org/') ||
        rawHref.startsWith('https://ja.wiktionary.org/')
          ? rawHref.startsWith('/wiki/')
            ? `https://en.wiktionary.org${rawHref}`
            : rawHref
          : '';
      if (!href) return children;
      const safeHref = href.replace(/"/g, '&quot;');
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${children}</a>`;
    }
    return children;
  };

  return Array.from(doc.body.childNodes).map(walk).join('').trim();
}

export function stripWikiTags(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

export const WikiHtml: React.FC<{
  html: string;
  component?: React.ElementType;
  sx?: SxProps<Theme>;
}> = ({ html, component = 'span', sx }) => {
  const safe = sanitizeWikiHtml(html);
  if (!safe) return null;
  return (
    <Box
      component={component}
      sx={sx}
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
};

export interface WikiExample {
  text: string;
  translation?: string;
  /** Language of `text` for labels and TTS (`de` / `en` / `ja`). */
  speechLang?: string;
}

export interface WikiSense {
  partOfSpeech?: string;
  /** Wiktionary section language (lemma language), e.g. "German". */
  language?: string;
  /** Language of the definition gloss for labels and TTS. */
  speechLang: string;
  definitionHtml: string;
  examples: WikiExample[];
}

const DE_MARKERS = /[äöüßÄÖÜ]/;
const DE_FUNCTION_WORDS =
  /\b(der|die|das|und|ist|nicht|ein|eine|einer|einem|einen|ich|sie|wir|den|dem|des|mit|auf|für|von|zu|im|am|wurde|heute|es|auch|noch|nur|aber|oder|wenn|als|nach|bei|aus|über|unter|vor|durch)\b/i;
const EN_FUNCTION_WORDS =
  /\b(the|and|of|to|a|an|is|are|in|for|that|with|as|or|by|from)\b/i;
const JA_KANA = /[\u3040-\u30ff]/;

/** Map a Wiktionary language label or ISO code to a speech code. */
export function normalizeSpeechLang(label: string | undefined, fallback: string): string {
  if (!label) return fallback;
  const lower = label.toLowerCase();
  if (lower.startsWith('german') || lower === 'de') return 'de';
  if (lower.startsWith('english') || lower === 'en') return 'en';
  if (lower.startsWith('japanese') || lower === 'ja') return 'ja';
  return fallback;
}

export function speechLangDisplay(code: string): string {
  switch (normalizeSpeechLang(code, code)) {
    case 'de':
      return 'German';
    case 'en':
      return 'English';
    case 'ja':
      return 'Japanese';
    default:
      return code.toUpperCase();
  }
}

/**
 * Guess the language of Wiktionary glosses/examples.
 * English-edition glosses of German lemmas are English; usage examples are usually the lemma language.
 */
export function detectSpeechLang(text: string, fallback: string): string {
  const t = stripWikiTags(text);
  if (!t) return fallback;
  if (JA_KANA.test(t)) return 'ja';
  if (DE_MARKERS.test(t) || DE_FUNCTION_WORDS.test(t)) return 'de';
  if (EN_FUNCTION_WORDS.test(t)) return 'en';
  return fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function collectParsedExamples(def: Record<string, unknown>): WikiExample[] {
  const out: WikiExample[] = [];
  const parsed = def.parsedExamples;
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      const row = asRecord(item);
      const text = typeof row?.example === 'string' ? row.example : null;
      if (!text) continue;
      const translation =
        typeof row?.translation === 'string' ? row.translation : undefined;
      out.push({ text, translation });
    }
  }
  if (out.length > 0) return out;

  const examples = def.examples;
  if (Array.isArray(examples)) {
    for (const item of examples) {
      if (typeof item === 'string') out.push({ text: item });
    }
  }
  return out;
}

/**
 * Flatten Wiktionary REST `page/definition` payloads into readable senses.
 * `glossSpeechLang` is the edition language (en.wiktionary glosses are English even
 * when the section language is German).
 */
export function extractWikiSenses(
  definitions: unknown,
  defaultLanguage?: string,
  glossSpeechLang?: string,
): WikiSense[] {
  const root = asRecord(definitions);
  if (!root) return [];

  const senses: WikiSense[] = [];
  for (const sections of Object.values(root)) {
    if (!Array.isArray(sections)) continue;
    for (const section of sections) {
      const sec = asRecord(section);
      if (!sec) continue;
      const partOfSpeech =
        typeof sec.partOfSpeech === 'string' ? sec.partOfSpeech : undefined;
      const language =
        typeof sec.language === 'string' ? sec.language : defaultLanguage;
      const glossFallback =
        glossSpeechLang ?? normalizeSpeechLang(language, defaultLanguage ?? 'en');
      const defs = sec.definitions;
      if (!Array.isArray(defs)) continue;
      for (const def of defs) {
        const d = asRecord(def);
        if (!d || typeof d.definition !== 'string') continue;
        const examples = collectParsedExamples(d).map((ex) => ({
          ...ex,
          speechLang: detectSpeechLang(
            ex.text,
            normalizeSpeechLang(language, glossFallback),
          ),
        }));
        senses.push({
          partOfSpeech,
          language,
          speechLang: detectSpeechLang(d.definition, glossFallback),
          definitionHtml: d.definition,
          examples,
        });
      }
    }
  }
  return senses;
}

export function normalizeWikiExamples(
  examples: Array<string | WikiExample> | undefined,
  fallbackLang?: string,
): WikiExample[] {
  if (!examples?.length) return [];
  const seen = new Set<string>();
  const out: WikiExample[] = [];
  for (const item of examples) {
    const row: WikiExample =
      typeof item === 'string'
        ? { text: item }
        : { text: item.text, translation: item.translation, speechLang: item.speechLang };
    const key = stripWikiTags(row.text).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    row.speechLang = row.speechLang ?? detectSpeechLang(row.text, fallbackLang ?? 'en');
    out.push(row);
  }
  return out;
}
