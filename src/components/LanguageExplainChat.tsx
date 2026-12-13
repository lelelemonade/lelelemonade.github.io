import React, { useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { Link as RouterLink } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  createLink,
  createWord,
  explainWord,
  ExplainResult,
  fetchWord,
  patchWord,
} from '../utils/languagesApi';
import { appleSpring, pressScale } from '../utils/motion';

interface ChatTurn {
  id: string;
  query: string;
  result?: ExplainResult;
  error?: string;
}

function langLabel(lang: string): string {
  if (lang === 'de') return 'German';
  if (lang === 'en') return 'English';
  if (lang === 'ja') return 'Japanese';
  return lang;
}

function newId(): string {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

interface ExplainTarget {
  language: string;
  lemma: string;
  pos: string;
  explanations_zh?: string[];
  note_zh?: string | null;
  exists: boolean;
  existing_id?: string | null;
}

function targetKey(language: string, lemma: string): string {
  return `${language}:${lemma.trim().toLowerCase()}`;
}

function buildExplainTargets(result: ExplainResult): ExplainTarget[] {
  const map = new Map<string, ExplainTarget>();
  const add = (t: ExplainTarget) => {
    const lemma = t.lemma.trim();
    if (!lemma) return;
    const key = targetKey(t.language, lemma);
    if (!map.has(key)) {
      map.set(key, { ...t, lemma, pos: t.pos || 'other' });
    }
  };

  for (const p of result.proposals) {
    add({
      language: p.language,
      lemma: p.lemma,
      pos: p.pos || 'other',
      explanations_zh: p.explanations_zh,
      note_zh: p.note_zh,
      exists: p.exists,
      existing_id: p.existing_id,
    });
  }

  for (const lang of ['en', 'ja'] as const) {
    for (const a of result.alternatives?.[lang] ?? []) {
      const match = result.proposals.find(
        (p) =>
          p.language === lang &&
          p.lemma.trim().toLowerCase() === a.lemma.trim().toLowerCase(),
      );
      add({
        language: lang,
        lemma: a.lemma,
        pos: a.pos || match?.pos || 'other',
        explanations_zh: match?.explanations_zh,
        note_zh: a.note_zh ?? match?.note_zh,
        exists: match?.exists ?? false,
        existing_id: match?.existing_id,
      });
    }
  }

  return [...map.values()];
}

async function addFromExplain(
  result: ExplainResult,
): Promise<{ created: number; linked: number; skipped: number; deId: string | null }> {
  const targets = buildExplainTargets(result);
  const deProposal = result.proposals.find((p) => p.language === 'de');
  const deFromTargets = targets.find((t) => t.language === 'de');
  const deTarget: ExplainTarget | undefined =
    deFromTargets ??
    (deProposal
      ? {
          language: 'de',
          lemma: deProposal.lemma,
          pos: deProposal.pos || 'other',
          explanations_zh: deProposal.explanations_zh,
          note_zh: deProposal.note_zh,
          exists: deProposal.exists,
          existing_id: deProposal.existing_id,
        }
      : undefined);
  const sideTargets = targets.filter(
    (t) => t.language === 'en' || t.language === 'ja',
  );

  if (!deTarget && sideTargets.length === 0) {
    return { created: 0, linked: 0, skipped: targets.length, deId: null };
  }

  const lexicon = result.lexicon_zh ?? {};
  const summaryGloss =
    lexicon.summary?.trim() ||
    result.explanation_zh.trim() ||
    deTarget?.explanations_zh?.[0];

  let created = 0;
  let linked = 0;
  let skipped = 0;

  if (!deTarget) {
    return { created, linked, skipped, deId: null };
  }

  const deWord = await createWord({
    language: 'de',
    lemma: deTarget.lemma.trim(),
    pos: deTarget.pos || 'other',
    explanations_zh: summaryGloss ? [summaryGloss] : deTarget.explanations_zh,
    metadata: Object.keys(lexicon).length > 0 ? { lexicon_zh: lexicon } : undefined,
    learned: false,
  });
  const deId = deWord.id;
  if (!deTarget.exists) created += 1;
  else skipped += 1;

  if (Object.keys(lexicon).length > 0 || summaryGloss) {
    const current = await fetchWord(deId);
    await patchWord(deId, {
      metadata: { ...current.metadata, lexicon_zh: lexicon },
      explanations_zh: summaryGloss ? [summaryGloss] : undefined,
    });
  }

  for (const t of sideTargets) {
    const note = t.note_zh?.trim();
    const word = await createWord({
      language: t.language,
      lemma: t.lemma.trim(),
      pos: t.pos || 'other',
      explanations_zh: t.explanations_zh?.length ? t.explanations_zh : undefined,
      learned: false,
    });
    if (!t.exists) created += 1;
    else skipped += 1;

    await createLink({
      from_word_id: deId,
      to_word_id: word.id,
      metadata: note ? { note_zh: note } : undefined,
    });
    linked += 1;
  }

  return { created, linked, skipped, deId };
}

const LanguageExplainChat: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const send = async (): Promise<void> => {
    const message = input.trim();
    if (!message || busy) return;
    setBusy(true);
    setBanner(null);
    setInput('');
    const id = newId();
    setTurns((prev) => [...prev, { id, query: message }]);
    try {
      const result = await explainWord(message);
      setTurns((prev) =>
        prev.map((t) => (t.id === id ? { ...t, result } : t)),
      );
    } catch (e) {
      const error = e instanceof Error ? e.message : 'Explain failed';
      setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, error } : t)));
    } finally {
      setBusy(false);
      requestAnimationFrame(() => {
        listRef.current?.scrollTo({
          top: listRef.current.scrollHeight,
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
      });
    }
  };

  const handleAdd = async (turnId: string, result: ExplainResult): Promise<void> => {
    if (addingKey) return;
    setAddingKey(turnId);
    setBanner(null);
    try {
      const { created, linked, skipped, deId } = await addFromExplain(result);
      setBanner(
        created > 0 || linked > 0
          ? `Added ${created} word${created === 1 ? '' : 's'}, ${linked} link${linked === 1 ? '' : 's'}${skipped ? ` (${skipped} already in vocab)` : ''}${deId ? '.' : '.'}`
          : skipped > 0
            ? 'German headword and links already in vocabulary.'
            : 'Nothing to add.',
      );
      // Refresh existence flags locally after add.
      setTurns((prev) =>
        prev.map((t) => {
          if (t.id !== turnId || !t.result) return t;
          const lemmas = new Set(
            buildExplainTargets(t.result).map((x) => targetKey(x.language, x.lemma)),
          );
          return {
            ...t,
            result: {
              ...t.result,
              proposals: t.result.proposals.map((p) =>
                p.exists || lemmas.has(targetKey(p.language, p.lemma))
                  ? { ...p, exists: true }
                  : p,
              ),
            },
          };
        }),
      );
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Add failed');
    } finally {
      setAddingKey(null);
    }
  };

  return (
    <Box>
      <Typography variant="h6" sx={{ letterSpacing: '-0.02em', mb: 0.5 }}>
        Vocabulary coach
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, letterSpacing: 0 }}>
        Type a Chinese word you know — get a Chinese dictionary-style gloss for the German
        headword, EN/JA alternatives, and one-click save with multiple links.
      </Typography>

      {banner ? (
        <Alert
          severity={banner.toLowerCase().includes('fail') ? 'error' : 'success'}
          sx={{ mb: 1.5 }}
          onClose={() => setBanner(null)}
        >
          {banner}
        </Alert>
      ) : null}

      <Box
        ref={listRef}
        sx={{
          maxHeight: { xs: 360, sm: 420 },
          overflowY: 'auto',
          mb: 1.5,
          pr: 0.5,
        }}
      >
        {turns.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ letterSpacing: 0 }}>
            Example: 犹豫、截止日期、把关…
          </Typography>
        ) : null}

        <Stack spacing={2}>
          {turns.map((turn) => (
            <Box
              key={turn.id}
              component={motion.div}
              layout={!prefersReducedMotion}
              transition={appleSpring.default}
            >
              <Typography
                variant="subtitle2"
                sx={{ letterSpacing: 0, mb: 0.75, color: 'text.primary' }}
              >
                {turn.query}
              </Typography>

              {!turn.result && !turn.error ? (
                <Stack direction="row" spacing={1} alignItems="center">
                  <CircularProgress size={16} />
                  <Typography variant="body2" color="text.secondary">
                    Thinking…
                  </Typography>
                </Stack>
              ) : null}

              {turn.error ? (
                <Alert severity="error">{turn.error}</Alert>
              ) : null}

              {turn.result ? (
                <Stack spacing={1.25}>
                  <Typography
                    variant="body2"
                    sx={{ color: 'text.secondary', lineHeight: 1.6, letterSpacing: 0 }}
                  >
                    {turn.result.explanation_zh}
                  </Typography>

                  {(turn.result.azure_literals.de ||
                    turn.result.azure_literals.en ||
                    turn.result.azure_literals.ja) && (
                    <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 0 }}>
                      Azure:{' '}
                      {[
                        turn.result.azure_literals.de && `DE ${turn.result.azure_literals.de}`,
                        turn.result.azure_literals.en && `EN ${turn.result.azure_literals.en}`,
                        turn.result.azure_literals.ja && `JA ${turn.result.azure_literals.ja}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Typography>
                  )}

                  {(['de', 'en', 'ja'] as const).map((lang) => {
                    const alts = turn.result!.alternatives?.[lang] ?? [];
                    if (alts.length === 0) return null;
                    return (
                      <Box key={lang}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block', mb: 0.5 }}
                        >
                          {langLabel(lang)} alternatives
                        </Typography>
                        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                          {alts.map((a) => (
                            <Chip
                              key={`${lang}-${a.lemma}`}
                              size="small"
                              label={a.note_zh ? `${a.lemma} — ${a.note_zh}` : a.lemma}
                              variant="outlined"
                            />
                          ))}
                        </Stack>
                      </Box>
                    );
                  })}

                  {turn.result.proposals.length > 0 ? (
                    <Box
                      sx={{
                        pt: 1,
                        borderTop: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Stack
                        direction="row"
                        spacing={1}
                        alignItems="center"
                        justifyContent="space-between"
                        sx={{ mb: 1 }}
                      >
                        <Typography variant="subtitle2" sx={{ letterSpacing: 0 }}>
                          Proposed words
                        </Typography>
                        <Button
                          component={motion.button}
                          {...(prefersReducedMotion ? {} : pressScale)}
                          size="small"
                          variant="contained"
                          disabled={addingKey === turn.id}
                          onClick={() => void handleAdd(turn.id, turn.result!)}
                          transition={appleSpring.snappy}
                        >
                          {addingKey === turn.id ? 'Adding…' : 'Add DE + links'}
                        </Button>
                      </Stack>
                      <Stack spacing={0.75}>
                        {turn.result.proposals.map((p) => (
                          <Stack
                            key={`${p.language}-${p.lemma}-${p.pos}`}
                            direction="row"
                            spacing={1}
                            alignItems="center"
                            flexWrap="wrap"
                            useFlexGap
                          >
                            <Chip size="small" label={langLabel(p.language)} />
                            <Chip size="small" label={p.pos} variant="outlined" />
                            <Typography variant="body2" sx={{ letterSpacing: 0, fontWeight: 600 }}>
                              {p.lemma}
                            </Typography>
                            {p.explanations_zh?.length ? (
                              <Typography variant="body2" color="text.secondary">
                                {p.explanations_zh.join(' / ')}
                              </Typography>
                            ) : null}
                            {p.exists && p.existing_id ? (
                              <Chip
                                size="small"
                                color="success"
                                component={RouterLink}
                                to={`/languages/${p.existing_id}`}
                                clickable
                                label="In vocab"
                              />
                            ) : p.exists ? (
                              <Chip size="small" color="success" label="In vocab" />
                            ) : (
                              <Chip size="small" label="Missing" variant="outlined" />
                            )}
                          </Stack>
                        ))}
                      </Stack>
                    </Box>
                  ) : null}
                </Stack>
              ) : null}
            </Box>
          ))}
        </Stack>
      </Box>

      <Stack direction="row" spacing={1} alignItems="flex-end">
        <TextField
          fullWidth
          size="small"
          multiline
          maxRows={3}
          placeholder="中文词或短语…"
          value={input}
          disabled={busy}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <IconButton
          component={motion.button}
          {...(prefersReducedMotion ? {} : pressScale)}
          color="primary"
          disabled={busy || !input.trim()}
          onClick={() => void send()}
          aria-label="Send"
          transition={appleSpring.snappy}
        >
          {busy ? <CircularProgress size={20} /> : <SendIcon />}
        </IconButton>
      </Stack>
    </Box>
  );
};

export default LanguageExplainChat;
