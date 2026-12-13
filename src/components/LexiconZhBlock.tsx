import React from 'react';
import { Paper, Stack, Typography } from '@mui/material';
import type { LexiconZh } from '../utils/languagesApi';

const ROWS: { key: keyof LexiconZh; label: string }[] = [
  { key: 'summary', label: '释义' },
  { key: 'register', label: '语体' },
  { key: 'politeness', label: '礼貌' },
  { key: 'listener_feel', label: '听感' },
  { key: 'usage', label: '用法' },
  { key: 'culture', label: '文化' },
];

function parseLexicon(raw: unknown): LexiconZh | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const lex: LexiconZh = {};
  for (const { key } of ROWS) {
    const v = o[key];
    if (typeof v === 'string' && v.trim()) {
      lex[key] = v.trim();
    }
  }
  return Object.keys(lex).length > 0 ? lex : null;
}

export function lexiconFromMetadata(
  metadata: Record<string, unknown> | undefined,
): LexiconZh | null {
  if (!metadata) return null;
  return parseLexicon(metadata.lexicon_zh);
}

interface LexiconZhBlockProps {
  lexicon: LexiconZh;
  title?: string;
}

const LexiconZhBlock: React.FC<LexiconZhBlockProps> = ({
  lexicon,
  title = '中文详解',
}) => (
  <Paper
    elevation={0}
    sx={{ mt: 3, p: 2, borderRadius: 2, border: 1, borderColor: 'divider' }}
  >
    <Typography variant="overline" color="text.secondary">
      {title}
    </Typography>
    <Stack spacing={1.25} sx={{ mt: 1 }}>
      {ROWS.map(({ key, label }) => {
        const text = lexicon[key];
        if (!text) return null;
        return (
          <BoxRow key={key} label={label} text={text} emphasize={key === 'summary'} />
        );
      })}
    </Stack>
  </Paper>
);

function BoxRow({
  label,
  text,
  emphasize,
}: {
  label: string;
  text: string;
  emphasize?: boolean;
}) {
  return (
    <div>
      <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 0 }}>
        {label}
      </Typography>
      <Typography
        variant={emphasize ? 'body1' : 'body2'}
        sx={{
          mt: 0.25,
          lineHeight: 1.65,
          letterSpacing: 0,
          color: emphasize ? 'text.primary' : 'text.secondary',
        }}
      >
        {text}
      </Typography>
    </div>
  );
}

export default LexiconZhBlock;