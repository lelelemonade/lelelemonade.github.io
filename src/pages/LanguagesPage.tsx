import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Container,
  TextField,
  InputAdornment,
  Chip,
  Stack,
  Card,
  CardActionArea,
  CardContent,
  CircularProgress,
  Fab,
  Alert,
  Snackbar,
  ToggleButton,
  ToggleButtonGroup,
  LinearProgress,
  IconButton,
  Button,
  Menu,
  MenuItem,
  ListItemText,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import TranslateIcon from '@mui/icons-material/Translate';
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import CheckCircle from '@mui/icons-material/CheckCircle';
import SortIcon from '@mui/icons-material/Sort';
import { motion, useReducedMotion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { tryPasskeyAdminLogin } from '../utils/authService';
import {
  displayLemmaForWord,
  ensureGermanNounGrammar,
  fetchLanguageStats,
  fetchWords,
  formatGermanPluralSurface,
  germanDefiniteArticle,
  isGermanNoun,
  isGermanPluralFormLabel,
  LanguageStats,
  Word,
  WordsSort,
  patchWord,
} from '../utils/languagesApi';
import { appleSpring, fadeUp, pressScale } from '../utils/motion';
import {
  rememberLanguagesHighlight,
  takeLanguagesHighlight,
} from '../utils/languagesListNav';
import { scrollElementIntoViewInstant, scrollWindowTo } from '../utils/scroll';
import LanguageExplainChat from '../components/LanguageExplainChat';
import ManualAddWordDialog from '../components/ManualAddWordDialog';
import SpeakButton from '../components/SpeakButton';
import UsageFloat from '../components/UsageFloat';
import methodMarkdown from '../content/languages/method.md?raw';

type LearnedFilter = 'unlearned' | 'learned' | 'both';
type ListLang = 'de' | 'en' | 'ja';

const LIST_STATE_KEY = 'languages_list_state_v1';
const LIST_SCROLL_KEY = 'languages_list_scroll_v1';

const SORT_OPTIONS: Array<{ value: WordsSort; label: string }> = [
  { value: 'frequency', label: 'Frequency' },
  { value: 'newest', label: 'Latest' },
  { value: 'oldest', label: 'Oldest' },
];

interface ListState {
  lang: ListLang;
  searchTerm: string;
  learnedFilter: LearnedFilter;
  sort: WordsSort;
}

function parseWordsSort(value: unknown): WordsSort {
  if (value === 'newest' || value === 'oldest' || value === 'frequency') return value;
  return 'frequency';
}

function languageName(lang: ListLang): string {
  if (lang === 'de') return 'German';
  if (lang === 'en') return 'English';
  return 'Japanese';
}

function parseListLang(value: unknown): ListLang {
  if (value === 'en' || value === 'ja') return value;
  return 'de';
}

interface WordsSnapshot {
  key: string;
  words: Word[];
  stats: LanguageStats | null;
}

/** In-memory list so ← Languages does not flash the page top / spinner. */
let wordsSnapshot: WordsSnapshot | null = null;

function listQueryKey(state: ListState): string {
  return [state.lang, state.searchTerm, state.learnedFilter, state.sort].join('\0');
}

function loadListState(): ListState {
  try {
    const raw = sessionStorage.getItem(LIST_STATE_KEY);
    if (!raw) {
      return { lang: 'de', searchTerm: '', learnedFilter: 'unlearned', sort: 'frequency' };
    }
    const parsed = JSON.parse(raw) as Partial<ListState>;
    const learnedFilter: LearnedFilter =
      parsed.learnedFilter === 'learned' ||
      parsed.learnedFilter === 'both' ||
      parsed.learnedFilter === 'unlearned'
        ? parsed.learnedFilter
        : 'unlearned';
    return {
      lang: parseListLang(parsed.lang),
      searchTerm: typeof parsed.searchTerm === 'string' ? parsed.searchTerm : '',
      learnedFilter,
      sort: parseWordsSort(parsed.sort),
    };
  } catch {
    return { lang: 'de', searchTerm: '', learnedFilter: 'unlearned', sort: 'frequency' };
  }
}

function stripFrontmatter(raw: string): string {
  if (!raw.startsWith('---')) return raw;
  const end = raw.indexOf('---', 3);
  if (end === -1) return raw;
  return raw.slice(end + 3).trim();
}

const LanguagesPage: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const navigate = useNavigate();
  const initial = useRef(loadListState()).current;
  const initialKey = listQueryKey(initial);
  const cached =
    wordsSnapshot?.key === initialKey ? wordsSnapshot : null;
  const pendingScroll = useRef<number | null>((() => {
    try {
      const y = sessionStorage.getItem(LIST_SCROLL_KEY);
      if (y != null) {
        sessionStorage.removeItem(LIST_SCROLL_KEY);
        const n = Number(y);
        return Number.isNaN(n) ? null : n;
      }
    } catch {
      /* ignore */
    }
    return null;
  })());
  const pendingHighlight = useRef<string | null>(takeLanguagesHighlight());
  const restoredRef = useRef(false);
  const [skipEntrance] = useState(() => !!cached);
  const [stats, setStats] = useState<LanguageStats | null>(cached?.stats ?? null);
  const [words, setWords] = useState<Word[]>(cached?.words ?? []);
  const [loading, setLoading] = useState(!cached);
  const [searchTerm, setSearchTerm] = useState(initial.searchTerm);
  const [lang, setLang] = useState<ListLang>(initial.lang);
  const [learnedFilter, setLearnedFilter] = useState<LearnedFilter>(initial.learnedFilter);
  const [sort, setSort] = useState<WordsSort>(initial.sort);
  const [sortAnchor, setSortAnchor] = useState<null | HTMLElement>(null);
  const [canWrite, setCanWrite] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    message: string;
    severity: 'success' | 'error';
  } | null>(null);

  useEffect(() => {
    try {
      const state: ListState = { lang, searchTerm, learnedFilter, sort };
      sessionStorage.setItem(LIST_STATE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [lang, searchTerm, learnedFilter, sort]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await tryPasskeyAdminLogin({ interactive: false });
      if (!cancelled) setCanWrite(!!session);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    const soft = opts?.soft === true;
    if (!soft) setLoading(true);
    try {
      const learned =
        learnedFilter === 'unlearned' ? false : learnedFilter === 'learned' ? true : undefined;
      const [s, list] = await Promise.all([
        fetchLanguageStats(),
        fetchWords({
          lang,
          q: searchTerm.trim() || undefined,
          learned,
          sort,
          limit: 200,
        }),
      ]);
      const key = listQueryKey({ lang, searchTerm, learnedFilter, sort });
      wordsSnapshot = { key, words: list.words, stats: s };
      setStats(s);
      setWords(list.words);
    } catch (e) {
      setNotification({
        message: e instanceof Error ? e.message : 'Failed to load languages',
        severity: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [lang, searchTerm, learnedFilter, sort]);

  useEffect(() => {
    const key = listQueryKey({ lang, searchTerm, learnedFilter, sort });
    const soft = wordsSnapshot?.key === key && wordsSnapshot.words.length > 0;
    const t = window.setTimeout(() => {
      void load({ soft });
    }, soft ? 0 : 200);
    return () => window.clearTimeout(t);
  }, [load, lang, searchTerm, learnedFilter, sort]);

  useLayoutEffect(() => {
    if (loading || restoredRef.current) return;
    if (words.length === 0 && pendingHighlight.current == null && pendingScroll.current == null) {
      return;
    }

    const highlight = pendingHighlight.current;
    pendingHighlight.current = null;
    const y = pendingScroll.current;
    pendingScroll.current = null;
    restoredRef.current = true;

    // Prefer the exact saved window scroll (stable on Safari/Chrome). Only fall
    // back to scrolling the card into view when we have no Y — never center, which
    // fights the stored position and reads as "weird scrolling" on back.
    if (y != null && !Number.isNaN(y)) {
      scrollWindowTo(y);
    } else if (highlight) {
      const el = document.querySelector<HTMLElement>(`[data-word-id="${CSS.escape(highlight)}"]`);
      if (el) scrollElementIntoViewInstant(el, 'nearest');
    }
    if (highlight) setHighlightId(highlight);
  }, [loading, words]);

  useEffect(() => {
    if (!highlightId) return;
    const ms = prefersReducedMotion ? 400 : 1100;
    const t = window.setTimeout(() => setHighlightId(null), ms);
    return () => window.clearTimeout(t);
  }, [highlightId, prefersReducedMotion]);

  const openWord = (wordId: string): void => {
    try {
      sessionStorage.setItem(LIST_SCROLL_KEY, String(window.scrollY));
    } catch {
      /* ignore */
    }
    rememberLanguagesHighlight(wordId);
    void navigate(`/languages/${wordId}`);
  };

  const toggleLearnedOnList = async (word: Word): Promise<void> => {
    if (!canWrite || togglingId) return;
    setTogglingId(word.id);
    try {
      const nextLearned = !word.learned;
      await patchWord(word.id, { learned: nextLearned });

      setWords((prev) => {
        let next: Word[];
        if (learnedFilter === 'unlearned' && nextLearned) {
          next = prev.filter((w) => w.id !== word.id);
        } else if (learnedFilter === 'learned' && !nextLearned) {
          next = prev.filter((w) => w.id !== word.id);
        } else {
          next = prev.map((w) =>
            w.id === word.id ? { ...w, learned: nextLearned } : w,
          );
        }
        const key = listQueryKey({ lang, searchTerm, learnedFilter, sort });
        if (wordsSnapshot?.key === key) {
          wordsSnapshot = {
            key,
            words: next,
            stats: wordsSnapshot.stats,
          };
        }
        return next;
      });

      setStats((prev) => {
        if (!prev?.languages?.[lang]) return prev;
        const bucket = prev.languages[lang];
        const delta = nextLearned ? 1 : -1;
        const updated = {
          ...prev,
          languages: {
            ...prev.languages,
            [lang]: {
              ...bucket,
              learned: Math.max(0, (bucket.learned ?? 0) + delta),
            },
          },
        };
        const key = listQueryKey({ lang, searchTerm, learnedFilter, sort });
        if (wordsSnapshot?.key === key) {
          wordsSnapshot = { ...wordsSnapshot, stats: updated };
        }
        return updated;
      });
    } catch (e) {
      setNotification({
        message: e instanceof Error ? e.message : 'Failed to update word',
        severity: 'error',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleTitleClick = async (
    event: React.MouseEvent<HTMLHeadingElement>,
  ): Promise<void> => {
    if (!event.shiftKey || canWrite) return;
    const session = await tryPasskeyAdminLogin({ interactive: true });
    setCanWrite(!!session);
  };

  const deStats = stats?.languages?.de;
  const enStats = stats?.languages?.en;
  const jaStats = stats?.languages?.ja;
  const methodBody = stripFrontmatter(methodMarkdown);

  return (
    <Container maxWidth="md" sx={{ py: { xs: 0, md: 1 }, px: { xs: 0, sm: 0 } }}>
      <Box
        component={motion.div}
        {...(prefersReducedMotion || skipEntrance ? {} : fadeUp(0))}
        sx={{ mb: 3 }}
      >
        <Typography
          variant="h3"
          component="h1"
          onClick={(e) => void handleTitleClick(e)}
          sx={{
            fontWeight: 700,
            letterSpacing: '-0.03em',
            cursor: canWrite ? 'default' : 'text',
          }}
        >
          Languages
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mt: 1, maxWidth: 540 }}>
          German, English, and Japanese vocabulary with Chinese glosses. Viewers can browse
          progress; only I can edit.
        </Typography>
      </Box>

      <Stack
        component={motion.div}
        {...(prefersReducedMotion || skipEntrance ? {} : fadeUp(0.05))}
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <StatCard
          title="German"
          learned={deStats?.learned ?? 0}
          total={deStats?.total ?? 0}
          active={lang === 'de'}
          onClick={() => setLang('de')}
        />
        <StatCard
          title="English"
          learned={enStats?.learned ?? 0}
          total={enStats?.total ?? 0}
          active={lang === 'en'}
          onClick={() => setLang('en')}
        />
        <StatCard
          title="Japanese"
          learned={jaStats?.learned ?? 0}
          total={jaStats?.total ?? 0}
          active={lang === 'ja'}
          onClick={() => setLang('ja')}
        />
      </Stack>

      <Box
        component={motion.div}
        {...(prefersReducedMotion || skipEntrance ? {} : fadeUp(0.08))}
        sx={{
          mb: 4,
          p: { xs: 2, sm: 2.5 },
          borderRadius: 2,
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
        }}
      >
        {canWrite ? (
          <LanguageExplainChat />
        ) : (
          <>
            <Typography variant="h6" sx={{ letterSpacing: '-0.02em', mb: 1 }}>
              How I learn
            </Typography>
            <Box
              sx={{
                '& p': { m: 0, mb: 1.25, color: 'text.secondary', lineHeight: 1.6 },
                '& strong': { color: 'text.primary', fontWeight: 600 },
              }}
            >
              <ReactMarkdown>{methodBody}</ReactMarkdown>
            </Box>
          </>
        )}
      </Box>

      <Stack spacing={1.5} sx={{ mb: 2 }}>
        <TextField
          fullWidth
          size="small"
          placeholder={`Search ${languageName(lang)} words…`}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
        >
          <ToggleButtonGroup
            exclusive
            size="small"
            value={learnedFilter}
            onChange={(_, v: LearnedFilter | null) => {
              if (v) setLearnedFilter(v);
            }}
            aria-label="Learned filter"
          >
            <ToggleButton value="unlearned">Unlearned</ToggleButton>
            <ToggleButton value="learned">Learned</ToggleButton>
            <ToggleButton value="both">Both</ToggleButton>
          </ToggleButtonGroup>
          <Button
            size="small"
            startIcon={<SortIcon />}
            onClick={(e) => setSortAnchor(e.currentTarget)}
            aria-haspopup="menu"
            aria-expanded={Boolean(sortAnchor)}
            component={motion.button}
            whileTap={prefersReducedMotion ? undefined : pressScale}
            transition={appleSpring.snappy}
            sx={{ textTransform: 'none' }}
          >
            Sort by · {SORT_OPTIONS.find((o) => o.value === sort)?.label ?? 'Frequency'}
          </Button>
          <Menu
            anchorEl={sortAnchor}
            open={Boolean(sortAnchor)}
            onClose={() => setSortAnchor(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          >
            {SORT_OPTIONS.map((option) => (
              <MenuItem
                key={option.value}
                selected={sort === option.value}
                onClick={() => {
                  setSort(option.value);
                  setSortAnchor(null);
                }}
              >
                <ListItemText primary={option.label} />
              </MenuItem>
            ))}
          </Menu>
        </Stack>
      </Stack>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress size={28} />
        </Box>
      ) : words.length === 0 ? (
        <Alert severity="info">No words yet.</Alert>
      ) : (
        <Stack
          spacing={1}
          sx={{
            pb: canWrite
              ? 'calc(88px + var(--safe-area-inset-bottom))'
              : 'calc(24px + var(--safe-area-inset-bottom))',
          }}
        >
          {words.map((word, i) => {
            const isHighlighted = highlightId === word.id;
            return (
            <Card
              key={word.id}
              data-word-id={word.id}
              component={motion.div}
              initial={
                prefersReducedMotion || skipEntrance
                  ? false
                  : { opacity: 0, y: 8 }
              }
              animate={
                isHighlighted && !prefersReducedMotion
                  ? {
                      opacity: 1,
                      y: 0,
                      backgroundColor: [
                        'rgba(0,0,0,0)',
                        'rgba(10,132,255,0.18)',
                        'rgba(10,132,255,0.06)',
                        'rgba(0,0,0,0)',
                      ],
                    }
                  : isHighlighted
                    ? {
                        opacity: 1,
                        y: 0,
                        backgroundColor: 'rgba(10,132,255,0.12)',
                      }
                    : { opacity: 1, y: 0, backgroundColor: 'rgba(0,0,0,0)' }
              }
              transition={
                isHighlighted && !prefersReducedMotion
                  ? { duration: 0.95, times: [0, 0.22, 0.55, 1], ease: 'easeInOut' }
                  : { ...appleSpring.snappy, delay: Math.min(i * 0.02, 0.3) }
              }
              elevation={0}
              sx={{
                border: 1,
                borderColor: isHighlighted ? 'primary.main' : 'divider',
                borderRadius: 2,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'stretch',
              }}
            >
              <CardActionArea
                component={RouterLink}
                to={`/languages/${word.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  openWord(word.id);
                }}
                sx={{ flex: 1, minWidth: 0 }}
              >
                <CardContent
                  sx={{
                    py: 1.5,
                    pr: 1,
                    '&:last-child': { pb: 1.5 },
                  }}
                >
                  <Typography
                    variant="subtitle1"
                    sx={{ fontWeight: 600, letterSpacing: '-0.01em' }}
                  >
                    {displayLemmaForWord(word)}
                  </Typography>
                  {word.matched_form ? (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mt: 0.15, lineHeight: 1.35 }}
                      noWrap
                    >
                      {(() => {
                        const surface =
                          isGermanNoun(word) &&
                          isGermanPluralFormLabel(word.matched_form.label)
                            ? formatGermanPluralSurface(word.matched_form.surface)
                            : word.matched_form.surface;
                        return word.matched_form.label
                          ? `${surface} · ${word.matched_form.label}`
                          : surface;
                      })()}
                    </Typography>
                  ) : null}
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {word.explanations_zh.join(' · ') || word.pos}
                  </Typography>
                </CardContent>
              </CardActionArea>
              <Stack
                direction="row"
                spacing={0.25}
                alignItems="center"
                sx={{ pr: 1.25, pl: 0.25, flexShrink: 0 }}
              >
                <SpeakButton
                  text={displayLemmaForWord(word)}
                  language={word.language}
                  label={`Speak ${displayLemmaForWord(word)}`}
                  resolveText={
                    canWrite &&
                    isGermanNoun(word) &&
                    !germanDefiniteArticle(word.metadata?.gender)
                      ? async () => {
                          const fixed = await ensureGermanNounGrammar(word);
                          if (!fixed) return displayLemmaForWord(word);
                          setWords((prev) =>
                            prev.map((w) =>
                              w.id === word.id || w.id === fixed.id
                                ? {
                                    ...w,
                                    id: fixed.id,
                                    lemma: fixed.lemma,
                                    pos: fixed.pos,
                                    metadata: fixed.metadata,
                                    explanations_zh: fixed.explanations_zh,
                                    fixed: fixed.fixed,
                                  }
                                : w,
                            ),
                          );
                          return displayLemmaForWord(fixed);
                        }
                      : undefined
                  }
                />
                {canWrite ? (
                  <IconButton
                    aria-label={word.learned ? 'Mark as unlearned' : 'Mark as learned'}
                    size="small"
                    disabled={togglingId === word.id}
                    component={motion.button}
                    {...(prefersReducedMotion ? {} : pressScale)}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void toggleLearnedOnList(word);
                    }}
                    sx={{
                      width: 32,
                      height: 32,
                      color: word.learned ? 'success.main' : 'action.active',
                    }}
                  >
                    {word.learned ? (
                      <CheckCircle fontSize="small" />
                    ) : (
                      <CheckCircleOutlined fontSize="small" />
                    )}
                  </IconButton>
                ) : word.learned ? (
                  <Chip size="small" label="Learned" color="success" variant="outlined" />
                ) : null}
                <Chip size="small" label={word.pos} variant="outlined" />
              </Stack>
            </Card>
            );
          })}
        </Stack>
      )}

      {canWrite ? (
        <>
          <UsageFloat />
          <Fab
            variant="extended"
            color="primary"
            aria-label="Manually add word"
            onClick={() => setAddOpen(true)}
            sx={{
              position: 'fixed',
              bottom: 'calc(24px + var(--safe-area-inset-bottom))',
              right: 'calc(16px + var(--safe-area-inset-right))',
              textTransform: 'none',
              letterSpacing: 0,
              touchAction: 'manipulation',
              '&:active': { transform: 'scale(0.97)' },
              '@media (prefers-reduced-motion: reduce)': {
                '&:active': { transform: 'none' },
              },
            }}
          >
            <AddIcon sx={{ mr: 1 }} />
            Add word
          </Fab>
        </>
      ) : null}

      <ManualAddWordDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={(language, lemma) => {
          setLang(language);
          setSearchTerm(lemma);
          setLearnedFilter('unlearned');
          setNotification({
            message: `Added ${lemma}`,
            severity: 'success',
          });
        }}
      />

      <Snackbar
        open={!!notification}
        autoHideDuration={5000}
        onClose={() => setNotification(null)}
      >
        <Alert
          severity={notification?.severity ?? 'info'}
          onClose={() => setNotification(null)}
        >
          {notification?.message}
        </Alert>
      </Snackbar>
    </Container>
  );
};

const StatCard: React.FC<{
  title: string;
  learned: number;
  total: number;
  active: boolean;
  onClick: () => void;
}> = ({ title, learned, total, active, onClick }) => {
  const pct = total > 0 ? Math.round((learned / total) * 100) : 0;
  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      sx={{
        flex: 1,
        textAlign: 'left',
        p: 2,
        borderRadius: 2,
        border: 1,
        borderColor: active ? 'primary.main' : 'divider',
        bgcolor: active ? 'action.selected' : 'background.paper',
        cursor: 'pointer',
        font: 'inherit',
        color: 'inherit',
        '&:active': { transform: 'scale(0.97)' },
        transition: 'transform 100ms ease-out',
        '@media (prefers-reduced-motion: reduce)': {
          transition: 'none',
          '&:active': { transform: 'none' },
        },
      }}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <TranslateIcon fontSize="small" color="action" />
        <Typography variant="subtitle2" sx={{ letterSpacing: '-0.01em' }}>
          {title}
        </Typography>
      </Stack>
      <Typography variant="h5" sx={{ fontWeight: 650, letterSpacing: '-0.02em' }}>
        {learned}
        <Typography component="span" variant="body2" color="text.secondary">
          {' '}
          / {total} learned
        </Typography>
      </Typography>
      <LinearProgress
        variant="determinate"
        value={pct}
        sx={{ mt: 1.25, height: 6, borderRadius: 3 }}
      />
    </Box>
  );
};

export default LanguagesPage;
