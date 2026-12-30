import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Container,
  Chip,
  Stack,
  Button,
  CircularProgress,
  Alert,
  Divider,
  MenuItem,
  TextField,
  List,
  ListItemButton,
  ListItemText,
  Switch,
  FormControlLabel,
} from '@mui/material';
import {
  ArrowBack,
  Link as LinkIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import { restoreAdminSession } from '../utils/authService';
import {
  createLink,
  createWord,
  deleteLink,
  displayLemmaForWord,
  ensureGermanNounGrammar,
  fetchWiktionary,
  fetchWord,
  formatGermanPluralSurface,
  germanDefiniteArticle,
  isGermanNoun,
  isGermanPluralFormLabel,
  patchWord,
  translateTexts,
  WordDetail,
  WiktionaryResult,
} from '../utils/languagesApi';
import { fadeUp } from '../utils/motion';
import { scrollWindowTo } from '../utils/scroll';
import {
  WikiHtml,
  extractWikiSenses,
  normalizeWikiExamples,
  speechLangDisplay,
  stripWikiTags,
} from '../utils/wikiHtml';
import { rememberLanguagesHighlight } from '../utils/languagesListNav';
import SpeakButton from '../components/SpeakButton';
import WordAuditSection from '../components/WordAuditSection';
import LexiconZhBlock, { lexiconFromMetadata } from '../components/LexiconZhBlock';
import WordLexiconPanel from '../components/WordLexiconPanel';
import type { WordLanguage } from '../utils/languagesApi';

const LanguageWordPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const [word, setWord] = useState<WordDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [canWrite, setCanWrite] = useState(false);

  useLayoutEffect(() => {
    scrollWindowTo(0);
  }, [id]);
  const [authReady, setAuthReady] = useState(false);
  const [wiki, setWiki] = useState<WiktionaryResult | null>(null);
  const [wikiLoading, setWikiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkLemma, setLinkLemma] = useState('');
  const [linkLanguage, setLinkLanguage] = useState<WordLanguage>('en');
  const [busy, setBusy] = useState(false);
  const [zhDefs, setZhDefs] = useState<string[] | null>(null);
  const [zhExamples, setZhExamples] = useState<string[] | null>(null);

  useEffect(() => {
    if (id) rememberLanguagesHighlight(id);
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const sync = async (): Promise<void> => {
      const session = await restoreAdminSession();
      if (!cancelled) {
        setCanWrite(!!session);
        setAuthReady(true);
      }
    };
    void sync();
    const onSession = (): void => {
      void sync();
    };
    window.addEventListener('zhongli-admin-session', onSession);
    window.addEventListener('storage', onSession);
    return () => {
      cancelled = true;
      window.removeEventListener('zhongli-admin-session', onSession);
      window.removeEventListener('storage', onSession);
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

  const grammarFixAttempted = useRef<string | null>(null);

  // Admin: fill missing DE noun gender via the same path as the word-fix cron.
  useEffect(() => {
    if (!word || !canWrite || !authReady) return;
    if (!isGermanNoun(word) || germanDefiniteArticle(word.metadata?.gender)) return;
    if (grammarFixAttempted.current === word.id) return;
    grammarFixAttempted.current = word.id;
    let cancelled = false;
    (async () => {
      try {
        const fixed = await ensureGermanNounGrammar(word);
        if (!cancelled && fixed) setWord(fixed);
      } catch {
        /* leave bare lemma until cron / manual audit */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [word, canWrite, authReady]);

  useEffect(() => {
    if (!word || !authReady) return;
    let cancelled = false;
    (async () => {
      setWikiLoading(true);
      setZhDefs(null);
      setZhExamples(null);
      let result: WiktionaryResult | null = null;
      try {
        result = await fetchWiktionary({
          lemma: word.lemma,
          lang: word.language,
          candidates: canWrite && word.language === 'de',
        });
      } catch {
        if (!cancelled) {
          setWiki(null);
          setWikiLoading(false);
        }
        return;
      }
      if (cancelled) return;
      setWiki(result);
      setWikiLoading(false);

      // Azure Translator is billed — only after passkey verification.
      if (!canWrite) return;

      try {
        const senses = [
          ...extractWikiSenses(result.en_definitions, 'English', 'en'),
          ...extractWikiSenses(result.definitions, word.language, word.language),
        ].slice(0, 8);
        const examples = normalizeWikiExamples(result.examples, word.language).slice(0, 6);
        const senseTexts = senses.map((s) => stripWikiTags(s.definitionHtml));
        const exampleTexts = examples.map((ex) => stripWikiTags(ex.text));
        const jobs: Array<{ kind: 'def' | 'ex'; index: number; text: string }> = [];
        senseTexts.forEach((text, index) => {
          if (text) jobs.push({ kind: 'def', index, text });
        });
        exampleTexts.forEach((text, index) => {
          if (text) jobs.push({ kind: 'ex', index, text });
        });

        const nextDefs = senseTexts.map(() => '');
        const nextExamples = exampleTexts.map(() => '');
        if (jobs.length > 0) {
          // Omit `from` so Azure auto-detects (EN glosses of DE lemmas are common).
          const { translations } = await translateTexts({
            texts: jobs.map((j) => j.text),
          });
          if (cancelled) return;
          jobs.forEach((job, i) => {
            const translated = translations[i]?.translated ?? '';
            if (job.kind === 'def') nextDefs[job.index] = translated;
            else nextExamples[job.index] = translated;
          });
        }
        if (!cancelled) {
          setZhDefs(nextDefs);
          setZhExamples(nextExamples);
        }
      } catch {
        // Wiktionary still shows; Chinese lines stay absent.
        if (!cancelled) {
          setZhDefs(null);
          setZhExamples(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [word, canWrite, authReady]);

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
        language: linkLanguage,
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
  const jaLinks = word.links.filter((l) => l.language === 'ja');
  const otherLinks = word.links.filter(
    (l) => l.language !== 'en' && l.language !== 'ja',
  );
  const lexiconZh =
    word.language === 'de' ? lexiconFromMetadata(word.metadata) : null;
  const wikiSenses = [
    ...extractWikiSenses(wiki?.en_definitions, 'English', 'en'),
    ...extractWikiSenses(wiki?.definitions, word.language, word.language),
  ].slice(0, 8);
  const wikiExamples = normalizeWikiExamples(wiki?.examples, word.language);

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 0, md: 1 }, px: { xs: 0, sm: 0 } }}>
      <Button
        startIcon={<ArrowBack />}
        sx={{ mb: 2, touchAction: 'manipulation', ml: -1 }}
        onClick={() => {
          if (id) rememberLanguagesHighlight(id);
          void navigate('/languages');
        }}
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
              {displayLemmaForWord(word)}
            </Typography>
            {(word.forms?.length ?? 0) > 0 ? (
              <Stack spacing={0.35} sx={{ mt: 0.85 }}>
                {word.forms!.slice(0, 6).map((form) => {
                  const surface =
                    isGermanNoun(word) && isGermanPluralFormLabel(form.label)
                      ? formatGermanPluralSurface(form.surface)
                      : form.surface;
                  return (
                    <Typography
                      key={form.id}
                      variant="body2"
                      color="text.secondary"
                      sx={{ lineHeight: 1.4, letterSpacing: 0 }}
                    >
                      {form.label ? `${surface} · ${form.label}` : surface}
                    </Typography>
                  );
                })}
              </Stack>
            ) : null}
            <Stack direction="row" spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap' }}>
              <Chip size="small" label={word.language.toUpperCase()} />
              <Chip size="small" label={word.pos} variant="outlined" />
              {word.learned ? (
                <Chip size="small" label="Learned" color="success" variant="outlined" />
              ) : null}
            </Stack>
          </Box>
          <SpeakButton
            text={displayLemmaForWord(word)}
            language={word.language}
            size="medium"
            label={`Speak ${displayLemmaForWord(word)}`}
            resolveText={
              canWrite &&
              isGermanNoun(word) &&
              !germanDefiniteArticle(word.metadata?.gender)
                ? async () => {
                    const fixed = await ensureGermanNounGrammar(word);
                    if (!fixed) return displayLemmaForWord(word);
                    setWord(fixed);
                    return displayLemmaForWord(fixed);
                  }
                : undefined
            }
            sx={{ alignSelf: 'flex-start', mt: 0.5 }}
          />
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

        {lexiconZh ? <LexiconZhBlock lexicon={lexiconZh} /> : null}

        <WordLexiconPanel
          word={word}
          canWrite={canWrite}
          onUpdated={(detail) => setWord(detail)}
        />

        <Stack spacing={0.75} sx={{ mt: 2 }}>
          {typeof meta.gender === 'string' ? (
            <MetaLine
              label="Gender"
              value={germanDefiniteArticle(meta.gender) ?? String(meta.gender)}
            />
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
          <Stack direction="row" spacing={1} useFlexGap sx={{ mb: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            {enLinks.map((link) => (
              <Stack key={`${link.direction}-${link.id}`} direction="row" spacing={0} sx={{ alignItems: 'center' }}>
                <Chip
                  component={RouterLink}
                  to={`/languages/${link.id}`}
                  clickable
                  icon={<LinkIcon />}
                  label={linkLabel(link)}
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
                <SpeakButton
                  text={link.lemma}
                  language="en"
                  label={`Speak ${link.lemma}`}
                />
              </Stack>
            ))}
          </Stack>
        )}

        <Typography variant="h6" sx={{ letterSpacing: '-0.02em', mt: 3, mb: 1 }}>
          Linked Japanese
        </Typography>
        {jaLinks.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            No Japanese links yet.
          </Typography>
        ) : (
          <Stack direction="row" spacing={1} useFlexGap sx={{ mb: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            {jaLinks.map((link) => (
              <Stack key={`${link.direction}-${link.id}`} direction="row" spacing={0} sx={{ alignItems: 'center' }}>
                <Chip
                  component={RouterLink}
                  to={`/languages/${link.id}`}
                  clickable
                  icon={<LinkIcon />}
                  label={linkLabel(link)}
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
                <SpeakButton
                  text={link.lemma}
                  language="ja"
                  label={`Speak ${link.lemma}`}
                />
              </Stack>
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
              select
              size="small"
              label="Lang"
              value={linkLanguage}
              onChange={(e) => setLinkLanguage(e.target.value as WordLanguage)}
              sx={{ width: 96, flexShrink: 0 }}
            >
              <MenuItem value="en">EN</MenuItem>
              <MenuItem value="ja">JA</MenuItem>
            </TextField>
            <TextField
              size="small"
              fullWidth
              placeholder="Lemma to link…"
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

        <Typography variant="h6" sx={{ letterSpacing: '-0.02em', mb: 1 }}>
          Wiktionary
        </Typography>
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
                  {wikiSenses.map((sense, index) => {
                    const plain = stripWikiTags(sense.definitionHtml);
                    const langLabel = speechLangDisplay(sense.speechLang);
                    return (
                    <Box key={`${sense.definitionHtml}-${index}`}>
                      {sense.partOfSpeech || sense.speechLang ? (
                        <Typography variant="caption" color="text.secondary">
                          {[langLabel, sense.partOfSpeech].filter(Boolean).join(' · ')}
                        </Typography>
                      ) : null}
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                        <WikiHtml
                          html={sense.definitionHtml}
                          component="p"
                          sx={{
                            m: 0,
                            flex: 1,
                            minWidth: 0,
                            typography: 'body2',
                            color: 'text.primary',
                            '& a': { color: 'primary.main' },
                            '& strong': { fontWeight: 700 },
                            '& em': { fontStyle: 'italic' },
                          }}
                        />
                        <SpeakButton
                          text={plain}
                          language={sense.speechLang}
                          label={`Speak definition in ${langLabel}`}
                        />
                      </Stack>
                      {zhDefs?.[index] ? (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ mt: 0.5, letterSpacing: 0 }}
                        >
                          {zhDefs[index]}
                        </Typography>
                      ) : null}
                    </Box>
                    );
                  })}
                </Stack>
              </Box>
            ) : null}

            {wikiExamples.length > 0 ? (
              <Box sx={{ mb: 2 }}>
                <Typography variant="overline" color="text.secondary">
                  Examples
                </Typography>
                <List dense disablePadding>
                  {wikiExamples.slice(0, 6).map((ex, index) => {
                    const plain = stripWikiTags(ex.text);
                    const exampleLang = ex.speechLang ?? word.language;
                    const langLabel = speechLangDisplay(exampleLang);
                    return (
                    <ListItemText
                      key={ex.text}
                      primary={
                        <Stack spacing={0.25}>
                          <Typography variant="caption" color="text.secondary">
                            {langLabel}
                          </Typography>
                          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                          <WikiHtml
                            html={ex.text}
                            component="span"
                            sx={{
                              flex: 1,
                              minWidth: 0,
                              typography: 'body2',
                              color: 'text.secondary',
                              '& strong': { color: 'text.primary', fontWeight: 700 },
                            }}
                          />
                          <SpeakButton
                            text={plain}
                            language={exampleLang}
                            label={`Speak example in ${langLabel}`}
                          />
                          </Stack>
                        </Stack>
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
                          {zhExamples?.[index] ? (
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
                    );
                  })}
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

        {canWrite ? (
          <WordAuditSection word={word} onWordUpdated={setWord} />
        ) : null}
      </Box>
    </Container>
  );
};

function linkNoteZh(link: WordDetail['links'][number]): string | undefined {
  const meta = link.link_metadata;
  if (!meta || typeof meta !== 'object') return undefined;
  const note = (meta as { note_zh?: unknown }).note_zh;
  return typeof note === 'string' && note.trim() ? note.trim() : undefined;
}

function linkLabel(link: WordDetail['links'][number]): string {
  const note = linkNoteZh(link);
  return note ? `${link.lemma} — ${note}` : link.lemma;
}

const MetaLine: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <Typography variant="body2">
    <Box component="span" sx={{ color: 'text.secondary', mr: 1 }}>
      {label}
    </Box>
    {value}
  </Typography>
);

export default LanguageWordPage;
