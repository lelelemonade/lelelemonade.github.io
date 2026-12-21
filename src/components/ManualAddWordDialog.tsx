import React, { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import {
  createWord,
  ProposalSensePreview,
  proposeWord,
  WordLanguage,
  WordProposal,
} from '../utils/languagesApi';
import { appleSpring, pressScale } from '../utils/motion';

type AskLanguage = 'auto' | WordLanguage;

const POS_OPTIONS = [
  { value: 'verb', label: 'Verb' },
  { value: 'noun', label: 'Noun' },
  { value: 'adjective', label: 'Adjective' },
  { value: 'adverb', label: 'Adverb' },
  { value: 'other', label: 'Other' },
] as const;

const LINK_LANGS: WordLanguage[] = ['de', 'en', 'ja'];

function langLabel(lang: string): string {
  if (lang === 'de') return 'German';
  if (lang === 'en') return 'English';
  if (lang === 'ja') return 'Japanese';
  return lang;
}

function sameLemma(a: string, b: string): boolean {
  return a.trim().toLowerCase().replace(/\//g, '') === b.trim().toLowerCase().replace(/\//g, '');
}

function asLanguage(value: string): WordLanguage {
  if (value === 'en' || value === 'ja') return value;
  return 'de';
}

function metaString(metadata: Record<string, unknown>, key: string): string {
  const value = metadata[key];
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
}

interface ReviewDraft {
  language: WordLanguage;
  lemma: string;
  pos: string;
  explanations: string;
  frequencyRank: string;
  dwdsFrequency: string;
  gender: string;
  plural: string;
  links: Record<WordLanguage, string>;
  existing: WordProposal['existing'];
  sensesPreview: ProposalSensePreview[];
}

function reviewFromProposal(proposal: WordProposal): ReviewDraft {
  const links: Record<WordLanguage, string> = { de: '', en: '', ja: '' };
  for (const link of proposal.links) {
    if (link.language === 'de' || link.language === 'en' || link.language === 'ja') {
      links[link.language] = link.lemma;
    }
  }
  return {
    language: asLanguage(proposal.language),
    lemma: proposal.lemma,
    pos: POS_OPTIONS.some((option) => option.value === proposal.pos)
      ? proposal.pos
      : 'other',
    explanations: proposal.explanations_zh.join(' / '),
    frequencyRank:
      proposal.frequency_rank != null && proposal.frequency_rank >= 1
        ? String(proposal.frequency_rank)
        : '',
    dwdsFrequency: metaString(proposal.metadata ?? {}, 'dwds_frequency'),
    gender: metaString(proposal.metadata ?? {}, 'gender'),
    plural: metaString(proposal.metadata ?? {}, 'plural'),
    links,
    existing: proposal.existing ?? [],
    sensesPreview: proposal.senses_preview ?? [],
  };
}

interface ManualAddWordDialogProps {
  open: boolean;
  onClose: () => void;
  onAdded: (language: WordLanguage, lemma: string) => void;
}

const ManualAddWordDialog: React.FC<ManualAddWordDialogProps> = ({
  open,
  onClose,
  onAdded,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<'ask' | 'review'>('ask');
  const [text, setText] = useState('');
  const [askLanguage, setAskLanguage] = useState<AskLanguage>('auto');
  const [draft, setDraft] = useState<ReviewDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPhase('ask');
    setText('');
    setAskLanguage('auto');
    setDraft(null);
    setBusy(false);
    setError(null);
  }, [open]);

  const propose = async (): Promise<void> => {
    const query = text.trim();
    if (!query || busy) return;
    setBusy(true);
    setError(null);
    try {
      const proposal = await proposeWord({
        text: query,
        language: askLanguage === 'auto' ? undefined : askLanguage,
      });
      setDraft(reviewFromProposal(proposal));
      setPhase('review');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not suggest word details');
    } finally {
      setBusy(false);
    }
  };

  const approve = async (): Promise<void> => {
    if (!draft || busy) return;
    const lemma = draft.lemma.trim();
    if (!lemma) {
      setError('Lemma is required');
      return;
    }
    const explanations_zh = draft.explanations
      .split(/[/、\n]/)
      .map((part) => part.trim())
      .filter(Boolean);
    const rankRaw = draft.frequencyRank.trim();
    let frequency_rank: number | undefined;
    if (rankRaw) {
      const rank = Number(rankRaw);
      if (!Number.isFinite(rank) || rank < 1) {
        setError('Frequency rank must be a number from 1 (most common) upward');
        return;
      }
      frequency_rank = Math.round(rank);
    }

    const metadata: Record<string, unknown> = {};
    if (draft.language === 'de' && draft.dwdsFrequency.trim()) {
      metadata.dwds_frequency = draft.dwdsFrequency.trim();
    }
    if (draft.language === 'de' && draft.pos === 'noun') {
      if (draft.gender.trim()) metadata.gender = draft.gender.trim();
      if (draft.plural.trim()) metadata.plural = draft.plural.trim();
    }

    setBusy(true);
    setError(null);
    try {
      const created = await createWord({
        language: draft.language,
        lemma,
        pos: draft.pos,
        explanations_zh,
        metadata,
        frequency_rank,
        learned: false,
      });
      for (const lang of LINK_LANGS) {
        if (lang === draft.language) continue;
        const linkLemma = draft.links[lang].trim();
        if (!linkLemma) continue;
        await createWord({
          language: lang,
          lemma: linkLemma,
          pos: draft.pos,
          explanations_zh,
          learned: false,
          link_to: [created.id],
        });
      }
      onAdded(draft.language, lemma);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add word');
    } finally {
      setBusy(false);
    }
  };

  const existingHit = draft?.existing.find((hit) => sameLemma(hit.lemma, draft.lemma));

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ letterSpacing: '-0.02em', pb: 1 }}>Add word</DialogTitle>
      <DialogContent>
        {phase === 'ask' ? (
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <Typography variant="body2" color="text.secondary" sx={{ letterSpacing: 0 }}>
              Type a German, English, or Japanese word. Suggested meaning, frequency, and
              related words stay here until you approve them.
            </Typography>
            <TextField
              autoFocus
              fullWidth
              size="small"
              label="Word"
              placeholder="Haus, house, 家"
              value={text}
              disabled={busy}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void propose();
                }
              }}
            />
            <ToggleButtonGroup
              exclusive
              size="small"
              value={askLanguage}
              onChange={(_, value: AskLanguage | null) => {
                if (value) setAskLanguage(value);
              }}
              aria-label="Language"
            >
              <ToggleButton value="auto">Auto</ToggleButton>
              <ToggleButton value="de">German</ToggleButton>
              <ToggleButton value="en">English</ToggleButton>
              <ToggleButton value="ja">Japanese</ToggleButton>
            </ToggleButtonGroup>
          </Stack>
        ) : draft ? (
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <Typography variant="body2" color="text.secondary" sx={{ letterSpacing: 0 }}>
              {langLabel(draft.language)} suggestions. Edit anything, then approve to save.
            </Typography>
            {existingHit ? (
              <Alert severity="warning">
                {draft.lemma} is already saved ({existingHit.pos}). New duplicates are
                blocked — open the existing entry instead.{' '}
                <RouterLink to={`/languages/${existingHit.id}`}>Open it</RouterLink>
              </Alert>
            ) : null}
            <TextField
              fullWidth
              size="small"
              label="Lemma"
              value={draft.lemma}
              disabled={busy}
              onChange={(e) => setDraft({ ...draft, lemma: e.target.value })}
            />
            <TextField
              select
              fullWidth
              size="small"
              label="Part of speech"
              value={draft.pos}
              disabled={busy}
              onChange={(e) => setDraft({ ...draft, pos: e.target.value })}
            >
              {POS_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              fullWidth
              size="small"
              label="Chinese meaning"
              placeholder="房子 / 房屋"
              helperText="Separate several meanings with /"
              value={draft.explanations}
              disabled={busy}
              onChange={(e) => setDraft({ ...draft, explanations: e.target.value })}
            />
            <TextField
              fullWidth
              size="small"
              label="Frequency rank"
              placeholder="1 = most common"
              value={draft.frequencyRank}
              disabled={busy}
              onChange={(e) => setDraft({ ...draft, frequencyRank: e.target.value })}
            />
            {draft.language === 'de' ? (
              <TextField
                fullWidth
                size="small"
                label="DWDS frequency"
                value={draft.dwdsFrequency}
                disabled={busy}
                onChange={(e) => setDraft({ ...draft, dwdsFrequency: e.target.value })}
              />
            ) : null}
            {draft.language === 'de' && draft.pos === 'noun' ? (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Gender"
                  value={draft.gender}
                  disabled={busy}
                  onChange={(e) => setDraft({ ...draft, gender: e.target.value })}
                >
                  <MenuItem value="">Unknown</MenuItem>
                  <MenuItem value="m">Masculine</MenuItem>
                  <MenuItem value="f">Feminine</MenuItem>
                  <MenuItem value="n">Neuter</MenuItem>
                </TextField>
                <TextField
                  fullWidth
                  size="small"
                  label="Plural"
                  value={draft.plural}
                  disabled={busy}
                  onChange={(e) => setDraft({ ...draft, plural: e.target.value })}
                />
              </Stack>
            ) : null}
            <Typography variant="subtitle2" sx={{ letterSpacing: '-0.01em' }}>
              Related words
            </Typography>
            {LINK_LANGS.filter((lang) => lang !== draft.language).map((lang) => (
              <TextField
                key={lang}
                fullWidth
                size="small"
                label={langLabel(lang)}
                value={draft.links[lang]}
                disabled={busy}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    links: { ...draft.links, [lang]: e.target.value },
                  })
                }
              />
            ))}
            {draft.sensesPreview.length > 0 ? (
              <Box>
                <Typography variant="subtitle2" sx={{ letterSpacing: '-0.01em', mb: 1 }}>
                  Wiktionary preview
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ letterSpacing: 0, mb: 1.5 }}
                >
                  Saved on approve via the same enrichment as the word-fix cron.
                </Typography>
                <Stack spacing={1.5}>
                  {draft.sensesPreview.map((sense, senseIndex) => {
                    const gloss = sense.glosses_zh.filter(Boolean).join(' / ');
                    const examples = sense.examples ?? [];
                    if (!gloss && examples.length === 0) return null;
                    return (
                      <Box
                        key={`sense-${senseIndex}`}
                        sx={{
                          py: 1,
                          borderTop: senseIndex === 0 ? 0 : '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        {gloss ? (
                          <Typography variant="body2" sx={{ letterSpacing: 0, mb: 0.5 }}>
                            {gloss}
                          </Typography>
                        ) : null}
                        {examples.map((example, exampleIndex) => (
                          <Box key={`ex-${senseIndex}-${exampleIndex}`} sx={{ mt: 0.75 }}>
                            <Typography variant="body2" sx={{ letterSpacing: 0 }}>
                              {example.sentence}
                            </Typography>
                            {example.translation_zh ? (
                              <Typography
                                variant="body2"
                                color="text.secondary"
                                sx={{ letterSpacing: 0 }}
                              >
                                {example.translation_zh}
                              </Typography>
                            ) : null}
                          </Box>
                        ))}
                      </Box>
                    );
                  })}
                </Stack>
              </Box>
            ) : null}
          </Stack>
        ) : null}
        {error ? (
          <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {phase === 'review' ? (
          <Button
            component={motion.button}
            {...(prefersReducedMotion ? {} : pressScale)}
            onClick={() => setPhase('ask')}
            disabled={busy}
            transition={appleSpring.snappy}
          >
            Back
          </Button>
        ) : (
          <Button
            component={motion.button}
            {...(prefersReducedMotion ? {} : pressScale)}
            onClick={onClose}
            disabled={busy}
            transition={appleSpring.snappy}
          >
            Cancel
          </Button>
        )}
        {phase === 'ask' ? (
          <Button
            component={motion.button}
            {...(prefersReducedMotion ? {} : pressScale)}
            variant="contained"
            onClick={() => void propose()}
            disabled={busy || !text.trim()}
            transition={appleSpring.snappy}
          >
            {busy ? 'Suggesting…' : 'Suggest details'}
          </Button>
        ) : (
          <Button
            component={motion.button}
            {...(prefersReducedMotion ? {} : pressScale)}
            variant="contained"
            onClick={() => void approve()}
            disabled={busy || !draft?.lemma.trim() || !!existingHit}
            transition={appleSpring.snappy}
          >
            {busy ? 'Enriching…' : 'Approve'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default ManualAddWordDialog;
