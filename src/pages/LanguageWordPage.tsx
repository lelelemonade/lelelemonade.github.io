import React, { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Container,
  Chip,
  Stack,
  Button,
  IconButton,
  CircularProgress,
  Alert,
  Divider,
  TextField,
  List,
  ListItemButton,
  ListItemText,
  Switch,
  FormControlLabel,
  Paper,
} from '@mui/material';
import {
  ArrowBack,
  VolumeUp,
  Link as LinkIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import { tryPasskeyAdminLogin } from '../utils/authService';
import {
  createLink,
  createWord,
  deleteLink,
  fetchWiktionary,
  fetchWord,
  patchWord,
  speakLemma,
  translateTexts,
  WordDetail,
  WiktionaryResult,
} from '../utils/languagesApi';
import { fadeUp, pressScale } from '../utils/motion';
import {
  WikiHtml,
  extractWikiSenses,
  normalizeWikiExamples,
  stripWikiTags,
} from '../utils/wikiHtml';

const LanguageWordPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const prefersReducedMotion = useReducedMotion();
  const [word, setWord] = useState<WordDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [canWrite, setCanWrite] = useState(false);
  const [wiki, setWiki] = useState<WiktionaryResult | null>(null);
  const [wikiLoading, setWikiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkLemma, setLinkLemma] = useState('');
  const [busy, setBusy] = useState(false);
  const [showZh, setShowZh] = useState(false);
  const [zhBusy, setZhBusy] = useState(false);
  const [zhDefs, setZhDefs] = useState<string[] | null>(null);
  const [zhExamples, setZhExamples] = useState<string[] | null>(null);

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
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchWord(id);
      setWord(detail);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load word');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!word) return;
    let cancelled = false;
    (async () => {
      setWikiLoading(true);
      setShowZh(false);
      setZhDefs(null);
      setZhExamples(null);
      try {
        const result = await fetchWiktionary({
          lemma: word.lemma,
          lang: word.language,
          candidates: canWrite && word.language === 'de',
        });
        if (!cancelled) setWiki(result);
      } catch {
        if (!cancelled) setWiki(null);
      } finally {
        if (!cancelled) setWikiLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [word, canWrite]);

  const toggleLearned = async (): Promise<void> => {
    if (!word || !canWrite) return;
    setBusy(true);
    try {
      const updated = await patchWord(word.id, { learned: !word.learned });
      setWord(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const removeLink = async (otherId: string, direction: string): Promise<void> => {
    if (!word || !canWrite) return;
    setBusy(true);
    try {
      if (direction === 'out') {
        await deleteLink({ from_word_id: word.id, to_word_id: otherId });
      } else {
        await deleteLink({ from_word_id: otherId, to_word_id: word.id });
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unlink failed');
    } finally {
      setBusy(false);
    }
  };

  const approveCandidate = async (lemma: string): Promise<void> => {
    if (!word || !canWrite) return;
    setBusy(true);
    try {
      const created = await createWord({
        language: 'en',
        lemma,
        pos: word.pos,
        link_to: [],
      });
      await createLink({ from_word_id: word.id, to_word_id: created.id });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed');
    } finally {
      setBusy(false);
    }
  };

  const addManualLink = async (): Promise<void> => {
    if (!word || !canWrite || !linkLemma.trim()) return;
    setBusy(true);
    try {
      const created = await createWord({
        language: 'en',
        lemma: linkLemma.trim(),
        pos: word.pos,
      });
      await createLink({ from_word_id: word.id, to_word_id: created.id });
      setLinkLemma('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Link failed');
    } finally {
      setBusy(false);
    }
  };

  const loadChineseTranslations = async (): Promise<void> => {
    if (!word || !wiki) return;
    if (showZh) {
      setShowZh(false);
      return;
    }
    if (zhDefs) {
      setShowZh(true);
      return;
    }
    setZhBusy(true);
    setError(null);
    try {
      const senses = [
        ...extractWikiSenses(wiki.en_definitions),
        ...extractWikiSenses(wiki.definitions),
      ].slice(0, 8);
      const examples = normalizeWikiExamples(wiki.examples).slice(0, 6);
      const senseTexts = senses.map((s) => stripWikiTags(s.definitionHtml));
      const exampleTexts = examples.map((ex) => stripWikiTags(ex.text));
      const from =
        word.language === 'de' || word.language === 'en' || word.language === 'ja'
          ? word.language
          : undefined;
      const batch = [...senseTexts, ...exampleTexts].filter((t) => t.length > 0);
      if (batch.length === 0) {
        setZhDefs([]);
        setZhExamples([]);
        setShowZh(true);
        return;
      }
      const { translations } = await translateTexts({ texts: batch, from });
      const byText = new Map(translations.map((t) => [t.text, t.translated]));
      setZhDefs(senseTexts.map((t) => byText.get(t) ?? ''));
      setZhExamples(exampleTexts.map((t) => byText.get(t) ?? ''));
      setShowZh(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Translation failed');
    } finally {
      setZhBusy(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  if (!word) {
    return (
      <Container maxWidth="sm" sx={{ py: 4 }}>
        <Alert severity="error">{error ?? 'Word not found'}</Alert>
        <Button component={RouterLink} to="/languages" sx={{ mt: 2 }} startIcon={<ArrowBack />}>
          Back
        </Button>
      </Container>
    );
  }

  const meta = word.metadata ?? {};
  const enLinks = word.links.filter((l) => l.language === 'en');
  const otherLinks = word.links.filter((l) => l.language !== 'en');
  const wikiSenses = [
    ...extractWikiSenses(wiki?.en_definitions),
    ...extractWikiSenses(wiki?.definitions),
  ].slice(0, 8);
  const wikiExamples = normalizeWikiExamples(wiki?.examples);

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 3, md: 5 } }}>
      <Button
        component={RouterLink}
        to="/languages"
        startIcon={<ArrowBack />}
        sx={{ mb: 2 }}
        {...(prefersReducedMotion ? {} : {})}
      >
        Languages
      </Button>

      <Box component={motion.div} {...(prefersReducedMotion ? {} : fadeUp(0))}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              variant="h3"
              component="h1"
              sx={{ fontWeight: 700, letterSpacing: '-0.03em' }}
            >
              {word.lemma}
            </Typography>
            <Stack direction="row" spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap' }}>
              <Chip size="small" label={word.language.toUpperCase()} />
              <Chip size="small" label={word.pos} variant="outlined" />
              {word.learned ? (
                <Chip size="small" label="Learned" color="success" variant="outlined" />
              ) : null}
            </Stack>
          </Box>
          <IconButton
            aria-label="Speak"
            component={motion.button}
            {...(prefersReducedMotion ? {} : pressScale)}
            onClick={() => speakLemma(word.lemma, word.language)}
            sx={{
              flexShrink: 0,
              alignSelf: 'flex-start',
              mt: 0.5,
              width: 40,
              height: 40,
            }}
          >
            <VolumeUp />
          </IconButton>
        </Stack>

        {canWrite ? (
          <FormControlLabel
            sx={{ mt: 1.5 }}
            control={
              <Switch
                checked={word.learned}
                onChange={() => void toggleLearned()}
                disabled={busy}
              />
            }
            label="Mark as learned"
          />
        ) : null}

        {error ? (
          <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}

        {word.explanations_zh.length > 0 ? (
          <Paper
            elevation={0}
            sx={{ mt: 3, p: 2, borderRadius: 2, border: 1, borderColor: 'divider' }}
          >
            <Typography variant="overline" color="text.secondary">
              Chinese gloss
            </Typography>
            <Typography variant="body1" sx={{ mt: 0.5 }}>
              {word.explanations_zh.join(' · ')}
            </Typography>
          </Paper>
        ) : null}

        <Stack spacing={0.75} sx={{ mt: 2 }}>
          {typeof meta.gender === 'string' ? (
            <MetaLine label="Gender" value={String(meta.gender)} />
          ) : null}
          {typeof meta.plural === 'string' ? (
            <MetaLine label="Plural" value={String(meta.plural)} />
          ) : null}
          {typeof meta.participle_ii === 'string' ? (
            <MetaLine label="Partizip II" value={String(meta.participle_ii)} />
          ) : null}
          {typeof meta.verb_type === 'string' ? (
            <MetaLine label="Verb type" value={String(meta.verb_type)} />
          ) : null}
          {typeof meta.separable_prefix === 'string' ? (
            <MetaLine label="Separable prefix" value={String(meta.separable_prefix)} />
          ) : null}
        </Stack>

        <Divider sx={{ my: 3 }} />

        <Typography variant="h6" sx={{ letterSpacing: '-0.02em', mb: 1 }}>
          Linked English
        </Typography>
        {enLinks.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            No English links yet.
          </Typography>
        ) : (
          <Stack direction="row" spacing={1} useFlexGap sx={{ mb: 1.5, flexWrap: 'wrap' }}>
            {enLinks.map((link) => (
              <Chip
                key={`${link.direction}-${link.id}`}
                component={RouterLink}
                to={`/languages/${link.id}`}
                clickable
                icon={<LinkIcon />}
                label={link.lemma}
                onDelete={
                  canWrite
                    ? (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void removeLink(link.id, link.direction);
                      }
                    : undefined
                }
                deleteIcon={canWrite ? <DeleteIcon /> : undefined}
              />
            ))}
          </Stack>
        )}

        {otherLinks.length > 0 ? (
          <>
            <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>
              Other links
            </Typography>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              {otherLinks.map((link) => (
                <Chip
                  key={`${link.direction}-${link.id}`}
                  component={RouterLink}
                  to={`/languages/${link.id}`}
                  clickable
                  label={`${link.language}: ${link.lemma}`}
                />
              ))}
            </Stack>
          </>
        ) : null}

        {canWrite ? (
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Add English lemma…"
              value={linkLemma}
              onChange={(e) => setLinkLemma(e.target.value)}
            />
            <Button
              variant="outlined"
              disabled={busy || !linkLemma.trim()}
              onClick={() => void addManualLink()}
            >
              Link
            </Button>
          </Stack>
        ) : null}

        <Divider sx={{ my: 3 }} />

        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}
        >
          <Typography variant="h6" sx={{ letterSpacing: '-0.02em' }}>
            Wiktionary
          </Typography>
          {wiki && (wikiSenses.length > 0 || wikiExamples.length > 0) ? (
            <Button
              size="small"
              variant={showZh ? 'contained' : 'outlined'}
              disabled={zhBusy || wikiLoading}
              onClick={() => void loadChineseTranslations()}
              component={motion.button}
              {...(prefersReducedMotion ? {} : pressScale)}
              startIcon={zhBusy ? <CircularProgress size={14} color="inherit" /> : undefined}
            >
              {showZh ? '中文 · on' : '中文'}
            </Button>
          ) : null}
        </Stack>
        {wikiLoading ? (
          <CircularProgress size={22} />
        ) : wiki ? (
          <Box>
            {wikiSenses.length > 0 ? (
              <Box sx={{ mb: 2 }}>
                <Typography variant="overline" color="text.secondary">
                  Definitions
                </Typography>
                <Stack spacing={1.25} sx={{ mt: 0.5 }}>
                  {wikiSenses.map((sense, index) => (
                    <Box key={`${sense.definitionHtml}-${index}`}>
                      {sense.partOfSpeech || sense.language ? (
                        <Typography variant="caption" color="text.secondary">
                          {[sense.language, sense.partOfSpeech].filter(Boolean).join(' · ')}
                        </Typography>
                      ) : null}
                      <WikiHtml
                        html={sense.definitionHtml}
                        component="p"
                        sx={{
                          m: 0,
                          typography: 'body2',
                          color: 'text.primary',
                          '& a': { color: 'primary.main' },
                          '& strong': { fontWeight: 700 },
                          '& em': { fontStyle: 'italic' },
                        }}
                      />
                      {showZh && zhDefs?.[index] ? (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ mt: 0.5, letterSpacing: 0 }}
                        >
                          {zhDefs[index]}
                        </Typography>
                      ) : null}
                    </Box>
                  ))}
                </Stack>
              </Box>
            ) : null}

            {wikiExamples.length > 0 ? (
              <Box sx={{ mb: 2 }}>
                <Typography variant="overline" color="text.secondary">
                  Examples
                </Typography>
                <List dense disablePadding>
                  {wikiExamples.slice(0, 6).map((ex, index) => (
                    <ListItemText
                      key={ex.text}
                      primary={
                        <WikiHtml
                          html={ex.text}
                          component="span"
                          sx={{
                            typography: 'body2',
                            color: 'text.secondary',
                            '& strong': { color: 'text.primary', fontWeight: 700 },
                          }}
                        />
                      }
                      secondary={
                        <>
                          {ex.translation ? (
                            <WikiHtml
                              html={ex.translation}
                              component="span"
                              sx={{
                                display: 'block',
                                typography: 'caption',
                                color: 'text.disabled',
                                '& strong': { fontWeight: 600 },
                              }}
                            />
                          ) : null}
                          {showZh && zhExamples?.[index] ? (
                            <Typography
                              component="span"
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: 'block', mt: 0.25 }}
                            >
                              {zhExamples[index]}
                            </Typography>
                          ) : null}
                        </>
                      }
                      sx={{ my: 0.75, display: 'block' }}
                    />
                  ))}
                </List>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                No examples returned for this lemma.
              </Typography>
            )}
            {wiki.audio.length > 0 ? (
              <Stack spacing={1} sx={{ mb: 2 }}>
                {wiki.audio.slice(0, 2).map((url) => (
                  <audio key={url} controls src={url} style={{ width: '100%' }}>
                    <track kind="captions" />
                  </audio>
                ))}
              </Stack>
            ) : null}
            {canWrite && wiki.candidates.length > 0 && enLinks.length === 0 ? (
              <Box sx={{ mt: 1 }}>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                  Candidate English links
                </Typography>
                <List dense>
                  {wiki.candidates.slice(0, 8).map((c) => (
                    <ListItemButton
                      key={`${c.source}-${c.lemma}`}
                      disabled={busy}
                      onClick={() => void approveCandidate(c.lemma)}
                    >
                      <ListItemText
                        primary={c.lemma}
                        secondary={c.source}
                      />
                      <Typography variant="caption" color="primary">
                        Approve
                      </Typography>
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            ) : null}
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Wiktionary unavailable for this entry.
          </Typography>
        )}
      </Box>
    </Container>
  );
};

const MetaLine: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <Typography variant="body2">
    <Box component="span" sx={{ color: 'text.secondary', mr: 1 }}>
      {label}
    </Box>
    {value}
  </Typography>
);

export default LanguageWordPage;
