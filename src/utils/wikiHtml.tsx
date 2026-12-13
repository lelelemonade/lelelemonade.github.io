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
}

export interface WikiSense {
  partOfSpeech?: string;
  language?: string;
  definitionHtml: string;
  examples: WikiExample[];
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

/** Flatten Wiktionary REST `page/definition` payloads into readable senses. */
export function extractWikiSenses(
  definitions: unknown,
  defaultLanguage?: string,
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
      const defs = sec.definitions;
      if (!Array.isArray(defs)) continue;
      for (const def of defs) {
        const d = asRecord(def);
        if (!d || typeof d.definition !== 'string') continue;
        senses.push({
          partOfSpeech,
          language,
          definitionHtml: d.definition,
          examples: collectParsedExamples(d),
        });
      }
    }
  }
  return senses;
}

export function normalizeWikiExamples(
  examples: Array<string | WikiExample> | undefined,
): WikiExample[] {
  if (!examples?.length) return [];
  const seen = new Set<string>();
  const out: WikiExample[] = [];
  for (const item of examples) {
    const row: WikiExample =
      typeof item === 'string' ? { text: item } : { text: item.text, translation: item.translation };
    const key = stripWikiTags(row.text).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}
