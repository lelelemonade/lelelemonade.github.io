import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AuditLinkProposed,
  AuditProposal,
  createWord,
  fetchWord,
  fetchWordAudit,
  patchWord,
  WordDetail,
} from '../utils/languagesApi';
import { appleSpring, fadeUp, pressScale } from '../utils/motion';

function formatCurrent(value: unknown): string {
  if (value == null) return '—';
  if (typeof value === 'string') return value || '—';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(String).join(' / ');
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function draftFromProposed(proposal: AuditProposal): string {
  const p = proposal.proposed;
  if (proposal.kind === 'explanations_zh' && Array.isArray(p)) {
    return p.map(String).join(' / ');
  }
  if (proposal.kind === 'link.en' || proposal.kind === 'link.ja') {
    const link = p as AuditLinkProposed;
    if (link && typeof link === 'object') {
      const zh = Array.isArray(link.explanations_zh)
        ? link.explanations_zh.join(' / ')
        : '';
      return zh ? `${link.lemma} | ${zh}` : String(link.lemma ?? '');
    }
  }
  if (typeof p === 'string' || typeof p === 'number' || typeof p === 'boolean') {
    return String(p);
  }
  if (Array.isArray(p)) return p.map(String).join(' / ');
  try {
    return JSON.stringify(p);
  } catch {
    return '';
  }
}

function kindLabel(kind: string): string {
  switch (kind) {
    case 'lemma':
      return 'Lemma';
    case 'pos':
      return 'Part of speech';
    case 'explanations_zh':
      return 'Chinese gloss';
    case 'frequency_rank':
      return 'Frequency rank';
    case 'metadata.gender':
      return 'Gender';
    case 'metadata.plural':
      return 'Plural';
    case 'metadata.dwds_frequency':
      return 'DWDS frequency';
    case 'link.en':
      return 'English link';
    case 'link.ja':
      return 'Japanese link';
    default:
      return kind;
  }
}

type Props = {
  word: WordDetail;
  onWordUpdated: (word: WordDetail) => void;
};

const WordAuditSection: React.FC<Props> = ({ word, onWordUpdated }) => {
  const prefersReducedMotion = useReducedMotion();
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [proposals, setProposals] = useState<AuditProposal[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (word.fixed) {
      setProposals([]);
      setDrafts({});
      setLoaded(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      setLoaded(false);
      try {
        const result = await fetchWordAudit(word.id);
        if (cancelled) return;
        setProposals(result.proposals);
        const nextDrafts: Record<string, string> = {};
        for (const p of result.proposals) {
          nextDrafts[p.id] = draftFromProposed(p);
        }
        setDrafts(nextDrafts);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Audit failed');
          setProposals([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoaded(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [word.id, word.fixed]);

  const remaining = useMemo(() => proposals.length, [proposals.length]);

  const markFixed = async () => {
    setBusyId('mark');
    setError(null);
    try {
      const updated = await patchWord(word.id, { fixed: true });
      onWordUpdated(updated);
      setProposals([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark fixed');
    } finally {
      setBusyId(null);
    }
  };

  const skipProposal = (id: string) => {
    setProposals((prev) => prev.filter((p) => p.id !== id));
  };

  const approveProposal = async (proposal: AuditProposal) => {
    setBusyId(proposal.id);
    setError(null);
    const draft = (drafts[proposal.id] ?? '').trim();
    try {
      let updated = word;

      if (proposal.kind === 'lemma') {
        if (!draft) throw new Error('Lemma cannot be empty');
        updated = await patchWord(word.id, { lemma: draft });
      } else if (proposal.kind === 'pos') {
        if (!draft) throw new Error('POS cannot be empty');
        updated = await patchWord(word.id, { pos: draft });
      } else if (proposal.kind === 'explanations_zh') {
        const explanations_zh = draft
          .split('/')
          .map((s) => s.trim())
          .filter(Boolean);
        updated = await patchWord(word.id, { explanations_zh });
      } else if (proposal.kind === 'frequency_rank') {
        const n = Number(draft);
        if (!Number.isFinite(n)) throw new Error('Frequency rank must be a number');
        updated = await patchWord(word.id, { frequency_rank: Math.round(n) });
      } else if (proposal.kind.startsWith('metadata.')) {
        const key = proposal.kind.slice('metadata.'.length);
        const metadata = { ...(word.metadata ?? {}), [key]: draft };
        updated = await patchWord(word.id, { metadata });
      } else if (proposal.kind === 'link.en' || proposal.kind === 'link.ja') {
        const language = proposal.kind === 'link.ja' ? 'ja' : 'en';
        const original = (proposal.proposed ?? {}) as AuditLinkProposed;
        let lemma = draft;
        let explanations_zh = original.explanations_zh ?? [];
        if (draft.includes('|')) {
          const [left, right] = draft.split('|');
          lemma = (left ?? '').trim();
          explanations_zh = (right ?? '')
            .split('/')
            .map((s) => s.trim())
            .filter(Boolean);
        }
        if (!lemma) throw new Error('Link lemma cannot be empty');
        await createWord({
          language,
          lemma,
          pos: original.pos ?? word.pos,
          explanations_zh,
          link_to: [word.id],
        });
        updated = await fetchWord(word.id);
      } else {
        throw new Error(`Unsupported proposal kind: ${proposal.kind}`);
      }

      onWordUpdated(updated);
      setProposals((prev) => prev.filter((p) => p.id !== proposal.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed');
    } finally {
      setBusyId(null);
    }
  };

  if (word.fixed) {
    return (
      <Box sx={{ mt: 3, pt: 2 }}>
        <Divider sx={{ mb: 2 }} />
        <Typography variant="body2" color="text.secondary" sx={{ letterSpacing: 0 }}>
          Audit complete — this word is marked fixed.
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      component={motion.div}
      {...(prefersReducedMotion ? {} : fadeUp(0.05))}
      sx={{ mt: 3, pt: 2 }}
    >
      <Divider sx={{ mb: 2 }} />
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        alignItems={{ sm: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 1.5 }}
      >
        <Box>
          <Typography
            variant="h6"
            sx={{ letterSpacing: '-0.02em', fontWeight: 600, lineHeight: 1.2 }}
          >
            Proposed fixes
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ letterSpacing: 0 }}>
            Dictionary + Azure checks. Edit a proposal, then approve or skip.
          </Typography>
        </Box>
        <Button
          component={motion.button}
          {...(prefersReducedMotion ? {} : pressScale)}
          variant="outlined"
          size="small"
          disabled={busyId !== null || loading}
          onClick={() => void markFixed()}
          transition={appleSpring.snappy}
        >
          {busyId === 'mark' ? 'Saving…' : 'Mark as fixed'}
        </Button>
      </Stack>

      {error ? (
        <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      {loading ? (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ py: 2 }}>
          <CircularProgress size={18} />
          <Typography variant="body2" color="text.secondary">
            Running audit…
          </Typography>
        </Stack>
      ) : null}

      {!loading && loaded && remaining === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ letterSpacing: 0 }}>
          No issues found. Mark as fixed when you are done reviewing.
        </Typography>
      ) : null}

      <Stack spacing={1.5}>
        {proposals.map((proposal) => (
          <Box
            key={proposal.id}
            component={motion.div}
            layout={!prefersReducedMotion}
            transition={appleSpring.default}
            sx={{
              py: 1.5,
              borderTop: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              flexWrap="wrap"
              useFlexGap
              sx={{ mb: 1 }}
            >
              <Typography variant="subtitle2" sx={{ letterSpacing: 0 }}>
                {kindLabel(proposal.kind)}
              </Typography>
              <Chip size="small" label={proposal.confidence} variant="outlined" />
              <Chip size="small" label={proposal.source} variant="outlined" />
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              {proposal.reason}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75, letterSpacing: 0 }}>
              Current: {formatCurrent(proposal.current)}
            </Typography>
            <TextField
              fullWidth
              size="small"
              label="Proposed"
              value={drafts[proposal.id] ?? ''}
              onChange={(e) =>
                setDrafts((prev) => ({ ...prev, [proposal.id]: e.target.value }))
              }
              helperText={
                proposal.kind === 'link.ja' || proposal.kind === 'link.en'
                  ? 'lemma or lemma | gloss / gloss'
                  : proposal.kind === 'explanations_zh'
                    ? 'Separate senses with /'
                    : undefined
              }
              sx={{ mb: 1 }}
            />
            <Stack direction="row" spacing={1}>
              <Button
                component={motion.button}
                {...(prefersReducedMotion ? {} : pressScale)}
                variant="contained"
                size="small"
                disabled={busyId !== null}
                onClick={() => void approveProposal(proposal)}
              >
                {busyId === proposal.id ? 'Applying…' : 'Approve'}
              </Button>
              <Button
                component={motion.button}
                {...(prefersReducedMotion ? {} : pressScale)}
                variant="text"
                size="small"
                disabled={busyId !== null}
                onClick={() => skipProposal(proposal.id)}
              >
                Skip
              </Button>
            </Stack>
          </Box>
        ))}
      </Stack>
    </Box>
  );
};

export default WordAuditSection;
