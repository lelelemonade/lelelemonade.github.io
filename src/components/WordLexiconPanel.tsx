import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import { motion, useReducedMotion } from 'framer-motion';
import {
  formatGermanPluralSurface,
  isGermanNoun,
  isGermanPluralFormLabel,
  putWordForms,
  putWordSenses,
  WordDetail,
  WordForm,
  WordSense,
} from '../utils/languagesApi';
import { appleSpring, pressScale } from '../utils/motion';
import SpeakButton from './SpeakButton';

interface SenseDraft {
  glosses: string;
  notes: string;
  examples: Array<{ sentence: string; translation_zh: string }>;
}

interface FormDraft {
  surface: string;
  label: string;
}

function sensesToDrafts(senses: WordSense[] | undefined): SenseDraft[] {
  if (!senses?.length) {
    return [{ glosses: '', notes: '', examples: [{ sentence: '', translation_zh: '' }] }];
  }
  return senses.map((s) => ({
    glosses: s.glosses_zh.join(' / '),
    notes: s.notes ?? '',
    examples: s.examples.length
      ? s.examples.map((e) => ({
          sentence: e.sentence,
          translation_zh: e.translation_zh ?? '',
        }))
      : [{ sentence: '', translation_zh: '' }],
  }));
}

function formsToDrafts(forms: WordForm[] | undefined): FormDraft[] {
  if (!forms?.length) return [{ surface: '', label: '' }];
  return forms.map((f) => ({ surface: f.surface, label: f.label ?? '' }));
}

interface WordLexiconPanelProps {
  word: WordDetail;
  canWrite: boolean;
  onUpdated: (detail: WordDetail) => void;
}

const WordLexiconPanel: React.FC<WordLexiconPanelProps> = ({
  word,
  canWrite,
  onUpdated,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [editing, setEditing] = useState(false);
  const [senseDrafts, setSenseDrafts] = useState<SenseDraft[]>(() =>
    sensesToDrafts(word.senses),
  );
  const [formDrafts, setFormDrafts] = useState<FormDraft[]>(() =>
    formsToDrafts(word.forms),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setSenseDrafts(sensesToDrafts(word.senses));
      setFormDrafts(formsToDrafts(word.forms));
    }
  }, [word.senses, word.forms, editing]);

  const senses = word.senses ?? [];
  const forms = word.forms ?? [];
  const displaySenses: WordSense[] = senses.length
    ? senses
    : word.explanations_zh.length
      ? [
          {
            id: 'legacy',
            glosses_zh: word.explanations_zh,
            notes: '',
            examples: [],
            sort_order: 0,
          },
        ]
      : [];
  const definitions = displaySenses.flatMap((s) =>
    s.glosses_zh.map((g) => g.trim()).filter(Boolean),
  );
  const examples = displaySenses.flatMap((s) => s.examples);
  const langLabel =
    word.language === 'de'
      ? 'German'
      : word.language === 'en'
        ? 'English'
        : word.language === 'ja'
          ? 'Japanese'
          : word.language.toUpperCase();
  const hasStored =
    definitions.length > 0 ||
    examples.length > 0 ||
    forms.length > 0 ||
    word.explanations_zh.length > 0;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const sensesPayload = senseDrafts
        .map((s) => ({
          glosses_zh: s.glosses
            .split(/[/·|；;]+/)
            .map((g) => g.trim())
            .filter(Boolean),
          notes: s.notes.trim() || undefined,
          examples: s.examples
            .map((e) => ({
              sentence: e.sentence.trim(),
              translation_zh: e.translation_zh.trim() || undefined,
            }))
            .filter((e) => e.sentence),
        }))
        .filter(
          (s) =>
            s.glosses_zh.length > 0 ||
            (s.notes && s.notes.length > 0) ||
            (s.examples && s.examples.length > 0),
        );

      const formsPayload = formDrafts
        .map((f) => ({
          surface: f.surface.trim(),
          label: f.label.trim() || undefined,
        }))
        .filter((f) => f.surface);

      const [afterSenses, afterForms] = await Promise.all([
        putWordSenses(word.id, sensesPayload),
        putWordForms(word.id, formsPayload),
      ]);
      onUpdated({
        ...afterForms,
        senses: afterSenses.senses ?? afterForms.senses,
        explanations_zh:
          afterSenses.explanations_zh ?? afterForms.explanations_zh,
      });
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ mt: 3 }}>
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}
      >
        <Typography variant="h6" sx={{ letterSpacing: '-0.02em' }}>
          Meanings
        </Typography>
        {canWrite ? (
          <Button
            size="small"
            disabled={busy}
            onClick={() => {
              if (editing) {
                setSenseDrafts(sensesToDrafts(word.senses));
                setFormDrafts(formsToDrafts(word.forms));
                setError(null);
              }
              setEditing((v) => !v);
            }}
            component={motion.button}
            whileTap={prefersReducedMotion ? undefined : pressScale}
            transition={appleSpring.snappy}
          >
            {editing ? 'Cancel' : 'Edit'}
          </Button>
        ) : null}
      </Stack>

      {error ? (
        <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      {!editing ? (
        !hasStored ? (
          <Typography variant="body2" color="text.secondary">
            No stored definitions or examples yet.
          </Typography>
        ) : (
          <Stack spacing={2.5}>
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}
            >
              <Typography
                variant="overline"
                color="text.secondary"
                sx={{ letterSpacing: '0.06em' }}
              >
                Definitions
              </Typography>
              {definitions.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                  No Chinese definitions yet.
                </Typography>
              ) : (
                <Box
                  component="ol"
                  sx={{ mt: 0.75, mb: 0, pl: 2.5, display: 'grid', gap: 0.75 }}
                >
                  {definitions.map((gloss, i) => (
                    <Typography
                      key={`${i}-${gloss}`}
                      component="li"
                      variant="body1"
                      sx={{ lineHeight: 1.65 }}
                    >
                      {gloss}
                    </Typography>
                  ))}
                </Box>
              )}
              {displaySenses.some((s) => s.notes?.trim()) ? (
                <Stack spacing={0.5} sx={{ mt: 1.25 }}>
                  {displaySenses
                    .filter((s) => s.notes?.trim())
                    .map((s) => (
                      <Typography
                        key={`${s.id}-notes`}
                        variant="body2"
                        color="text.secondary"
                        sx={{ lineHeight: 1.55 }}
                      >
                        {s.notes}
                      </Typography>
                    ))}
                </Stack>
              ) : null}
            </Box>

            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}
            >
              <Typography
                variant="overline"
                color="text.secondary"
                sx={{ letterSpacing: '0.06em' }}
              >
                Examples
              </Typography>
              {examples.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                  No examples yet.
                </Typography>
              ) : (
                <Stack spacing={1.5} sx={{ mt: 0.75 }}>
                  {examples.map((ex) => (
                    <Box key={ex.id}>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ letterSpacing: '0.04em' }}
                      >
                        {langLabel}
                      </Typography>
                      <Typography variant="body1" sx={{ lineHeight: 1.55, mt: 0.25 }}>
                        {ex.sentence}
                      </Typography>
                      {ex.translation_zh ? (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ mt: 0.35, lineHeight: 1.55 }}
                        >
                          {ex.translation_zh}
                        </Typography>
                      ) : null}
                    </Box>
                  ))}
                </Stack>
              )}
            </Box>

            {forms.length > 0 ? (
              <Box>
                <Typography
                  variant="overline"
                  color="text.secondary"
                  sx={{ letterSpacing: '0.06em' }}
                >
                  Forms
                </Typography>
                <Stack spacing={0.75} sx={{ mt: 0.75 }}>
                  {forms.map((f) => {
                    const pluralDe =
                      isGermanNoun(word) && isGermanPluralFormLabel(f.label);
                    const surface = pluralDe
                      ? formatGermanPluralSurface(f.surface)
                      : f.surface;
                    return (
                      <Stack
                        key={f.id}
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'center' }}
                      >
                        <Typography variant="body1" sx={{ fontWeight: 600 }}>
                          {surface}
                        </Typography>
                        {f.label ? (
                          <Typography variant="body2" color="text.secondary">
                            {f.label}
                          </Typography>
                        ) : null}
                        {pluralDe ? (
                          <SpeakButton
                            text={surface}
                            language={word.language}
                            label={`Speak ${surface}`}
                          />
                        ) : null}
                      </Stack>
                    );
                  })}
                </Stack>
              </Box>
            ) : null}
          </Stack>
        )
      ) : (
        <Stack spacing={2.5}>
          {senseDrafts.map((sense, si) => (
            <Box
              key={`sense-${si}`}
              sx={{
                p: 2,
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
              }}
            >
              <Stack
                direction="row"
                sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}
              >
                <Typography variant="subtitle2">Sense {si + 1}</Typography>
                <IconButton
                  size="small"
                  aria-label={`Remove sense ${si + 1}`}
                  disabled={senseDrafts.length <= 1}
                  onClick={() =>
                    setSenseDrafts((prev) => prev.filter((_, i) => i !== si))
                  }
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Stack>
              <TextField
                fullWidth
                size="small"
                label="Chinese glosses"
                helperText="Separate multiple glosses with /"
                value={sense.glosses}
                onChange={(e) =>
                  setSenseDrafts((prev) =>
                    prev.map((s, i) =>
                      i === si ? { ...s, glosses: e.target.value } : s,
                    ),
                  )
                }
                sx={{ mb: 1.25 }}
              />
              <TextField
                fullWidth
                size="small"
                label="Notes"
                multiline
                minRows={2}
                value={sense.notes}
                onChange={(e) =>
                  setSenseDrafts((prev) =>
                    prev.map((s, i) =>
                      i === si ? { ...s, notes: e.target.value } : s,
                    ),
                  )
                }
                sx={{ mb: 1.25 }}
              />
              <Typography variant="caption" color="text.secondary">
                Example sentences
              </Typography>
              <Stack spacing={1} sx={{ mt: 0.75 }}>
                {sense.examples.map((ex, ei) => (
                  <Stack key={`ex-${si}-${ei}`} spacing={0.75}>
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Sentence"
                        value={ex.sentence}
                        onChange={(e) =>
                          setSenseDrafts((prev) =>
                            prev.map((s, i) =>
                              i === si
                                ? {
                                    ...s,
                                    examples: s.examples.map((x, j) =>
                                      j === ei
                                        ? { ...x, sentence: e.target.value }
                                        : x,
                                    ),
                                  }
                                : s,
                            ),
                          )
                        }
                      />
                      <IconButton
                        size="small"
                        aria-label="Remove example"
                        disabled={sense.examples.length <= 1}
                        onClick={() =>
                          setSenseDrafts((prev) =>
                            prev.map((s, i) =>
                              i === si
                                ? {
                                    ...s,
                                    examples: s.examples.filter((_, j) => j !== ei),
                                  }
                                : s,
                            ),
                          )
                        }
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                    <TextField
                      fullWidth
                      size="small"
                      label="Chinese translation"
                      value={ex.translation_zh}
                      onChange={(e) =>
                        setSenseDrafts((prev) =>
                          prev.map((s, i) =>
                            i === si
                              ? {
                                  ...s,
                                  examples: s.examples.map((x, j) =>
                                    j === ei
                                      ? { ...x, translation_zh: e.target.value }
                                      : x,
                                  ),
                                }
                              : s,
                          ),
                        )
                      }
                    />
                  </Stack>
                ))}
                <Button
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={() =>
                    setSenseDrafts((prev) =>
                      prev.map((s, i) =>
                        i === si
                          ? {
                              ...s,
                              examples: [
                                ...s.examples,
                                { sentence: '', translation_zh: '' },
                              ],
                            }
                          : s,
                      ),
                    )
                  }
                >
                  Add example
                </Button>
              </Stack>
            </Box>
          ))}

          <Button
            size="small"
            startIcon={<AddIcon />}
            onClick={() =>
              setSenseDrafts((prev) => [
                ...prev,
                {
                  glosses: '',
                  notes: '',
                  examples: [{ sentence: '', translation_zh: '' }],
                },
              ])
            }
          >
            Add sense
          </Button>

          <Divider />

          <Typography variant="subtitle2">Forms</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ mt: -1.5 }}>
            Inflected or related surfaces (e.g. ging, gegangen). Searching them opens
            this word.
          </Typography>
          <Stack spacing={1}>
            {formDrafts.map((form, fi) => (
              <Stack
                key={`form-${fi}`}
                direction={{ xs: 'column', sm: 'row' }}
                spacing={0.75}
                sx={{ alignItems: { sm: 'flex-start' } }}
              >
                <TextField
                  fullWidth
                  size="small"
                  label="Surface"
                  value={form.surface}
                  onChange={(e) =>
                    setFormDrafts((prev) =>
                      prev.map((f, i) =>
                        i === fi ? { ...f, surface: e.target.value } : f,
                      ),
                    )
                  }
                />
                <TextField
                  fullWidth
                  size="small"
                  label="Label"
                  placeholder="Präteritum 3sg"
                  value={form.label}
                  onChange={(e) =>
                    setFormDrafts((prev) =>
                      prev.map((f, i) =>
                        i === fi ? { ...f, label: e.target.value } : f,
                      ),
                    )
                  }
                />
                <IconButton
                  size="small"
                  aria-label="Remove form"
                  disabled={formDrafts.length <= 1}
                  onClick={() =>
                    setFormDrafts((prev) => prev.filter((_, i) => i !== fi))
                  }
                  sx={{ mt: { sm: 0.5 } }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Stack>
            ))}
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() =>
                setFormDrafts((prev) => [...prev, { surface: '', label: '' }])
              }
            >
              Add form
            </Button>
          </Stack>

          <Button
            variant="contained"
            disabled={busy}
            onClick={() => void save()}
            component={motion.button}
            whileTap={prefersReducedMotion ? undefined : pressScale}
            transition={appleSpring.snappy}
          >
            {busy ? 'Saving…' : 'Save meanings & forms'}
          </Button>
        </Stack>
      )}
    </Box>
  );
};

export default WordLexiconPanel;
