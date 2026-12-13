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
} from '@mui/material';
import {
  Search as SearchIcon,
  Upload as UploadIcon,
  Translate as TranslateIcon,
} from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { tryPasskeyAdminLogin } from '../utils/authService';
import {
  fetchLanguageStats,
  fetchWords,
  LanguageStats,
  Word,
} from '../utils/languagesApi';
import { appleSpring, fadeUp } from '../utils/motion';
import LanguageImportDialog from '../components/LanguageImportDialog';
import methodMarkdown from '../content/languages/method.md?raw';

type LearnedFilter = 'unlearned' | 'learned' | 'both';

const LIST_STATE_KEY = 'languages_list_state_v1';
const LIST_SCROLL_KEY = 'languages_list_scroll_v1';

interface ListState {
  lang: 'de' | 'en';
  searchTerm: string;
  pos: string | null;
  learnedFilter: LearnedFilter;
}

function loadListState(): ListState {
  try {
    const raw = sessionStorage.getItem(LIST_STATE_KEY);
    if (!raw) {
      return { lang: 'de', searchTerm: '', pos: null, learnedFilter: 'unlearned' };
    }
    const parsed = JSON.parse(raw) as Partial<ListState>;
    const learnedFilter: LearnedFilter =
      parsed.learnedFilter === 'learned' ||
      parsed.learnedFilter === 'both' ||
      parsed.learnedFilter === 'unlearned'
        ? parsed.learnedFilter
        : 'unlearned';
    return {
      lang: parsed.lang === 'en' ? 'en' : 'de',
      searchTerm: typeof parsed.searchTerm === 'string' ? parsed.searchTerm : '',
      pos: typeof parsed.pos === 'string' ? parsed.pos : null,
      learnedFilter,
    };
  } catch {
    return { lang: 'de', searchTerm: '', pos: null, learnedFilter: 'unlearned' };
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
  const pendingScroll = useRef<number | null>(null);
  const [stats, setStats] = useState<LanguageStats | null>(null);
  const [words, setWords] = useState<Word[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(initial.searchTerm);
  const [pos, setPos] = useState<string | null>(initial.pos);
  const [lang, setLang] = useState<'de' | 'en'>(initial.lang);
  const [learnedFilter, setLearnedFilter] = useState<LearnedFilter>(initial.learnedFilter);
  const [canWrite, setCanWrite] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [notification, setNotification] = useState<{
    message: string;
    severity: 'success' | 'error';
  } | null>(null);

  useEffect(() => {
    try {
      const y = sessionStorage.getItem(LIST_SCROLL_KEY);
      if (y != null) {
        pendingScroll.current = Number(y);
        sessionStorage.removeItem(LIST_SCROLL_KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      const state: ListState = { lang, searchTerm, pos, learnedFilter };
      sessionStorage.setItem(LIST_STATE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [lang, searchTerm, pos, learnedFilter]);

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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const learned =
        learnedFilter === 'unlearned' ? false : learnedFilter === 'learned' ? true : undefined;
      const [s, list] = await Promise.all([
        fetchLanguageStats(),
        fetchWords({
          lang,
          q: searchTerm.trim() || undefined,
          pos: pos || undefined,
          learned,
          limit: 200,
        }),
      ]);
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
  }, [lang, pos, searchTerm, learnedFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 200);
    return () => window.clearTimeout(t);
  }, [load]);

  useLayoutEffect(() => {
    if (loading || pendingScroll.current == null) return;
    const y = pendingScroll.current;
    pendingScroll.current = null;
    window.scrollTo({ top: y, behavior: 'auto' });
  }, [loading, words]);

  const openWord = (wordId: string): void => {
    try {
      sessionStorage.setItem(LIST_SCROLL_KEY, String(window.scrollY));
    } catch {
      /* ignore */
    }
    void navigate(`/languages/${wordId}`);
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
  const methodBody = stripFrontmatter(methodMarkdown);

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 } }}>
      <Box
        component={motion.div}
        {...(prefersReducedMotion ? {} : fadeUp(0))}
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
          German-first vocabulary with English links and Chinese glosses. Viewers can browse
          progress; only I can edit.
        </Typography>
      </Box>

      <Stack
        component={motion.div}
        {...(prefersReducedMotion ? {} : fadeUp(0.05))}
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
        <Box
          sx={{
            flex: 1,
            p: 2,
            borderRadius: 2,
            bgcolor: 'action.hover',
            opacity: 0.85,
          }}
        >
          <Typography variant="subtitle2" sx={{ letterSpacing: '-0.01em' }}>
            Japanese
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Side learning — coming soon
          </Typography>
        </Box>
      </Stack>

      <Box
        component={motion.div}
        {...(prefersReducedMotion ? {} : fadeUp(0.08))}
        sx={{
          mb: 4,
          p: { xs: 2, sm: 2.5 },
          borderRadius: 2,
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
        }}
      >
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
      </Box>

      <Stack spacing={1.5} sx={{ mb: 2 }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          alignItems={{ sm: 'center' }}
        >
          <TextField
            fullWidth
            size="small"
            placeholder={`Search ${lang === 'de' ? 'German' : 'English'} words…`}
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
          <ToggleButtonGroup
            exclusive
            size="small"
            value={pos}
            onChange={(_, v) => setPos(v)}
          >
            <ToggleButton value="verb">Verb</ToggleButton>
            <ToggleButton value="noun">Noun</ToggleButton>
            <ToggleButton value="adjective">Adj</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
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
      </Stack>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress size={28} />
        </Box>
      ) : words.length === 0 ? (
        <Alert severity="info">No words yet{canWrite ? ' — import a CSV to start.' : '.'}</Alert>
      ) : (
        <Stack spacing={1}>
          {words.map((word, i) => (
            <Card
              key={word.id}
              component={motion.div}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...appleSpring.snappy, delay: Math.min(i * 0.02, 0.3) }}
              elevation={0}
              sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}
            >
              <CardActionArea
                component={RouterLink}
                to={`/languages/${word.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  openWord(word.id);
                }}
              >
                <CardContent
                  sx={{
                    py: 1.5,
                    '&:last-child': { pb: 1.5 },
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                      variant="subtitle1"
                      sx={{ fontWeight: 600, letterSpacing: '-0.01em' }}
                    >
                      {word.lemma}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {word.explanations_zh.join(' · ') || word.pos}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    {word.learned ? (
                      <Chip size="small" label="Learned" color="success" variant="outlined" />
                    ) : null}
                    <Chip size="small" label={word.pos} variant="outlined" />
                  </Stack>
                </CardContent>
              </CardActionArea>
            </Card>
          ))}
        </Stack>
      )}

      {canWrite ? (
          <Fab
          color="primary"
          aria-label="Import CSV"
          onClick={() => setImportOpen(true)}
          sx={{ position: 'fixed', bottom: 24, right: 24 }}
        >
          <UploadIcon />
        </Fab>
      ) : null}

      <LanguageImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => void load()}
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
