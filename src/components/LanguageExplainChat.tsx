import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SendIcon from '@mui/icons-material/Send';
import { Link as RouterLink } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  createLink,
  createWord,
  explainWord,
  ExplainModelInfo,
  ExplainResult,
  fetchExplainModels,
  fetchWord,
  patchWord,
} from '../utils/languagesApi';
import { appleSpring, pressScale } from '../utils/motion';

const MODEL_STORAGE_KEY = 'zhongli_explain_model_v1';
const DEFAULT_MODEL_ID = 'gemini-3.5-flash-lite';

interface ChatTurn {
  id: string;
  query: string;
  result?: ExplainResult;
  error?: string;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 1)}s`;
}

function shortModelId(id: string): string {
  const slash = id.lastIndexOf('/');
  return slash >= 0 ? id.slice(slash + 1) : id;
}

function readStoredModel(): string {
  try {
    const raw = localStorage.getItem(MODEL_STORAGE_KEY)?.trim();
    // Migrate away from legacy Workers AI ids.
    if (raw && !raw.startsWith('@cf/') && raw.startsWith('gemini-')) return raw;
  } catch {
    /* ignore */
  }
  return DEFAULT_MODEL_ID;
}

function writeStoredModel(id: string): void {
  try {
    localStorage.setItem(MODEL_STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
}

function langLabel(lang: string): string {
  if (lang === 'zh') return 'Chinese';
  if (lang === 'de') return 'German';
  if (lang === 'en') return 'English';
  if (lang === 'ja') return 'Japanese';
  return lang;
}

interface LanguageExplainChatProps {
  onClose: () => void;
  /** Autofocus the query field when the sheet opens. Prefer false on mobile so the IME stays closed until tap. */
  autoFocus?: boolean;
  /** True while the software keyboard likely covers the layout viewport. */
  keyboardOpen?: boolean;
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

const LanguageExplainChat: React.FC<LanguageExplainChatProps> = ({
  onClose,
  autoFocus = false,
  keyboardOpen = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [models, setModels] = useState<ExplainModelInfo[]>([]);
  const [modelId, setModelId] = useState(readStoredModel);
  const [modelsLoading, setModelsLoading] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const res = await fetchExplainModels(ac.signal);
        if (ac.signal.aborted) return;
        setModels(res.models);
        setModelId((prev) => {
          const stillValid = res.models.some((m) => m.id === prev);
          if (stillValid) return prev;
          const next = res.default || DEFAULT_MODEL_ID;
          writeStoredModel(next);
          return next;
        });
      } catch {
        if (ac.signal.aborted) return;
        setModels([
          {
            id: DEFAULT_MODEL_ID,
            name: shortModelId(DEFAULT_MODEL_ID),
          },
        ]);
      } finally {
        if (!ac.signal.aborted) setModelsLoading(false);
      }
    })();
    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (!autoFocus) return;
    const id = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(id);
  }, [autoFocus]);

  const selectedModel =
    models.find((m) => m.id === modelId) ??
    ({
      id: modelId,
      name: shortModelId(modelId),
    } satisfies ExplainModelInfo);

  const send = async (): Promise<void> => {
    const message = input.trim();
    if (!message || busy) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const id = newId();
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setBusy(true);
    setBanner(null);
    setInput('');
    // Dismiss IME so the sheet + composer settle back to the bottom.
    inputRef.current?.blur();
    setTurns([{ id, query: message }]);
    try {
      const result = await explainWord(message, { model: modelId, signal: ac.signal });
      if (requestId !== requestIdRef.current) return;
      setTurns([{ id, query: message, result }]);
    } catch (e) {
      if (ac.signal.aborted || requestId !== requestIdRef.current) return;
      const error = e instanceof Error ? e.message : 'Explain failed';
      setTurns([{ id, query: message, error }]);
    } finally {
      if (requestId === requestIdRef.current) {
        setBusy(false);
      }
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
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        minWidth: 0,
      }}
    >
      <Box
        sx={{
          flexShrink: 0,
          pt: 'calc(12px + var(--safe-area-inset-top))',
          px: 2,
          pb: 1,
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Typography
            id="languages-search-title"
            variant="h6"
            sx={{ letterSpacing: '-0.02em' }}
          >
            Search
          </Typography>
          <IconButton
            component={motion.button}
            {...(prefersReducedMotion ? {} : pressScale)}
            size="small"
            aria-label="Close search"
            onClick={onClose}
            transition={appleSpring.snappy}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Box>

      {banner ? (
        <Alert
          severity={banner.toLowerCase().includes('fail') ? 'error' : 'success'}
          sx={{ mx: 2, mb: 1, flexShrink: 0 }}
          onClose={() => setBanner(null)}
        >
          {banner}
        </Alert>
      ) : null}

      <Box
        sx={{
          flex: '1 1 auto',
          minHeight: 0,
          overflowX: 'hidden',
          overflowY: 'auto',
          px: 2,
          pb: 1,
          touchAction: 'pan-y',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
        }}
      >
        {turns.length === 0 ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ letterSpacing: 0, py: 1 }}
          >
            Example: 犹豫、截止日期、把关…
          </Typography>
        ) : (
          <Stack spacing={2} sx={{ minWidth: 0, width: '100%', pt: 0.5 }}>
            {turns.map((turn) => (
              <Box
                key={turn.id}
                component={motion.div}
                layout={!prefersReducedMotion}
                transition={appleSpring.default}
                sx={{ minWidth: 0, width: '100%' }}
              >
                <Typography
                  variant="subtitle2"
                  sx={{
                    letterSpacing: 0,
                    mb: 0.75,
                    color: 'text.primary',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {turn.query}
                </Typography>

                {!turn.result && !turn.error ? (
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <CircularProgress size={16} />
                    <Typography variant="body2" color="text.secondary">
                      Thinking…
                    </Typography>
                  </Stack>
                ) : null}

                {turn.error ? <Alert severity="error">{turn.error}</Alert> : null}

                {turn.result ? (
                  <Stack spacing={1.25} sx={{ minWidth: 0, width: '100%' }}>
                    <Stack
                      direction="row"
                      spacing={0.75}
                      useFlexGap
                      sx={{
                        minWidth: 0,
                        width: '100%',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      {turn.result.input_language ? (
                        <Chip
                          size="small"
                          color="secondary"
                          variant="outlined"
                          label={langLabel(turn.result.input_language)}
                          sx={{ fontWeight: 600 }}
                        />
                      ) : null}
                      <Chip
                        size="small"
                        color="primary"
                        variant="outlined"
                        label={shortModelId(turn.result.model || modelId)}
                        title={turn.result.model}
                        sx={{ maxWidth: '100%', fontWeight: 600 }}
                      />
                      <Chip
                        size="small"
                        label={`LLM ${formatMs(turn.result.timings?.llm_ms ?? NaN)}`}
                        sx={{ fontWeight: 600 }}
                      />
                      {turn.result.timings?.azure_ms != null &&
                      turn.result.timings.azure_ms > 0 ? (
                        <Chip
                          size="small"
                          variant="outlined"
                          label={`Azure ${formatMs(turn.result.timings.azure_ms)}`}
                        />
                      ) : null}
                      {turn.result.source ? (
                        <Chip size="small" variant="outlined" label={turn.result.source} />
                      ) : null}
                    </Stack>
                    <Typography
                      variant="body2"
                      sx={{
                        color: 'text.secondary',
                        lineHeight: 1.6,
                        letterSpacing: 0,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {turn.result.explanation_zh}
                    </Typography>

                    {(['de', 'en', 'ja'] as const).map((lang) => {
                      const alts = turn.result!.alternatives?.[lang] ?? [];
                      if (alts.length === 0) return null;
                      return (
                        <Box key={lang} sx={{ minWidth: 0, width: '100%' }}>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', mb: 0.5 }}
                          >
                            {langLabel(lang)} alternatives
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.75}
                            useFlexGap
                            sx={{ minWidth: 0, width: '100%', flexWrap: 'wrap' }}
                          >
                            {alts.map((a) => (
                              <Chip
                                key={`${lang}-${a.lemma}`}
                                size="small"
                                label={a.note_zh ? `${a.lemma} — ${a.note_zh}` : a.lemma}
                                variant="outlined"
                                sx={{
                                  maxWidth: '100%',
                                  height: 'auto',
                                  '& .MuiChip-label': {
                                    display: 'block',
                                    whiteSpace: 'normal',
                                    overflowWrap: 'anywhere',
                                    py: 0.5,
                                    lineHeight: 1.35,
                                  },
                                }}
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
                          minWidth: 0,
                          width: '100%',
                        }}
                      >
                        <Stack
                          direction="row"
                          spacing={1}
                          useFlexGap
                          sx={{
                            mb: 1,
                            minWidth: 0,
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                          }}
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
                            sx={{ flexShrink: 0 }}
                          >
                            {addingKey === turn.id ? 'Adding…' : 'Add words'}
                          </Button>
                        </Stack>
                        <Stack spacing={1} sx={{ minWidth: 0, width: '100%' }}>
                          {turn.result.proposals.map((p) => (
                            <Box
                              key={`${p.language}-${p.lemma}-${p.pos}`}
                              sx={{
                                minWidth: 0,
                                width: '100%',
                                p: 1,
                                borderRadius: 1.5,
                                border: 1,
                                borderColor: 'divider',
                                bgcolor: 'action.hover',
                              }}
                            >
                              <Stack
                                direction="row"
                                spacing={0.75}
                                useFlexGap
                                sx={{
                                  mb: 0.5,
                                  minWidth: 0,
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <Chip size="small" label={langLabel(p.language)} />
                                <Chip size="small" label={p.pos} variant="outlined" />
                                {p.exists && p.existing_id ? (
                                  <Chip
                                    size="small"
                                    color="success"
                                    component={RouterLink}
                                    to={`/languages/${p.existing_id}`}
                                    clickable
                                    label="In vocab"
                                    sx={{ ml: 'auto' }}
                                  />
                                ) : p.exists ? (
                                  <Chip
                                    size="small"
                                    color="success"
                                    label="In vocab"
                                    sx={{ ml: 'auto' }}
                                  />
                                ) : (
                                  <Chip
                                    size="small"
                                    label="Missing"
                                    variant="outlined"
                                    sx={{ ml: 'auto' }}
                                  />
                                )}
                              </Stack>
                              <Typography
                                variant="body2"
                                sx={{
                                  letterSpacing: 0,
                                  fontWeight: 600,
                                  overflowWrap: 'anywhere',
                                }}
                              >
                                {p.lemma}
                              </Typography>
                              {p.explanations_zh?.length ? (
                                <Typography
                                  variant="body2"
                                  color="text.secondary"
                                  sx={{
                                    mt: 0.25,
                                    overflowWrap: 'anywhere',
                                    lineHeight: 1.45,
                                  }}
                                >
                                  {p.explanations_zh.join(' / ')}
                                </Typography>
                              ) : null}
                            </Box>
                          ))}
                        </Stack>
                      </Box>
                    ) : null}
                  </Stack>
                ) : null}
              </Box>
            ))}
          </Stack>
        )}
      </Box>

      <Box
        sx={{
          flexShrink: 0,
          px: 1.5,
          pt: 1,
          pb: keyboardOpen
            ? 1
            : 'calc(12px + var(--safe-area-inset-bottom))',
          bgcolor: 'background.paper',
        }}
      >
        <Stack spacing={0.75} sx={{ minWidth: 0, width: '100%' }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 0.75,
              minWidth: 0,
              width: '100%',
              px: 1.5,
              py: 0.75,
              borderRadius: 999,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: (theme) =>
                theme.palette.mode === 'dark'
                  ? 'rgba(255,255,255,0.08)'
                  : 'action.hover',
            }}
          >
            <TextField
              fullWidth
              multiline
              maxRows={4}
              variant="standard"
              placeholder="中文 / Deutsch / English / 日本語…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              inputRef={inputRef}
              slotProps={{
                input: {
                  disableUnderline: true,
                  sx: {
                    fontSize: '1rem',
                    letterSpacing: 0,
                    lineHeight: 1.4,
                    py: 0.5,
                  },
                },
              }}
              sx={{
                minWidth: 0,
                flex: '1 1 auto',
                '& .MuiInputBase-root': {
                  bgcolor: 'transparent',
                },
              }}
            />
            <IconButton
              component={motion.button}
              {...(prefersReducedMotion ? {} : pressScale)}
              color="primary"
              disabled={!input.trim() || busy}
              onClick={() => void send()}
              aria-label="Send"
              transition={appleSpring.snappy}
              sx={{
                flexShrink: 0,
                width: 36,
                height: 36,
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                '&:hover': { bgcolor: 'primary.dark' },
                '&.Mui-disabled': {
                  bgcolor: 'action.disabledBackground',
                  color: 'action.disabled',
                },
              }}
            >
              {busy ? <CircularProgress size={18} color="inherit" /> : <SendIcon fontSize="small" />}
            </IconButton>
          </Box>

          <Stack
            direction="row"
            spacing={1}
            useFlexGap
            sx={{
              alignItems: 'center',
              justifyContent: 'space-between',
              minWidth: 0,
              width: '100%',
              px: 0.5,
            }}
          >
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ letterSpacing: 0, flex: '1 1 auto', minWidth: 0 }}
            >
              AI detects the language you typed.
            </Typography>
            <TextField
              select
              size="small"
              value={selectedModel.id}
              disabled={busy || modelsLoading}
              onChange={(e) => {
                setModelId(e.target.value);
                writeStoredModel(e.target.value);
              }}
              slotProps={{
                select: {
                  // Div-based select trigger — no editable text, so mobile IME stays closed.
                  renderValue: () => selectedModel.name,
                  displayEmpty: true,
                },
                input: {
                  sx: {
                    typography: 'caption',
                    fontWeight: 600,
                    letterSpacing: 0,
                    py: 0.25,
                    px: 1,
                  },
                },
              }}
              sx={{
                flex: '0 1 auto',
                maxWidth: '46%',
                minWidth: 0,
                '& .MuiOutlinedInput-notchedOutline': {
                  border: 'none',
                },
                '& .MuiOutlinedInput-root': {
                  bgcolor: 'transparent',
                },
              }}
            >
              {(models.length ? models : [selectedModel]).map((option) => (
                <MenuItem key={option.id} value={option.id}>
                  <Box sx={{ minWidth: 0, py: 0.25 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, letterSpacing: 0 }}>
                      {option.name}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'block', overflowWrap: 'anywhere' }}
                    >
                      {option.id}
                      {option.input_price_per_m != null || option.output_price_per_m != null
                        ? ` · ${[
                            option.input_price_per_m != null
                              ? `in $${option.input_price_per_m}/M`
                              : null,
                            option.output_price_per_m != null
                              ? `out $${option.output_price_per_m}/M`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}`
                        : ''}
                    </Typography>
                  </Box>
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
};

export default LanguageExplainChat;
