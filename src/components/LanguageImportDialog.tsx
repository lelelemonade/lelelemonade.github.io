import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Typography,
  Alert,
  CircularProgress,
  LinearProgress,
} from '@mui/material';
import { importCsv } from '../utils/languagesApi';

/** Keep each Worker invocation under D1 subrequest limits. */
const BATCH_SIZE = 25;

interface LanguageImportDialogProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

function splitCsvBatches(csv: string, batchSize: number): string[] {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];
  const header = lines[0];
  const rows = lines.slice(1);
  const batches: string[] = [];
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    batches.push([header, ...chunk].join('\n'));
  }
  return batches;
}

const LanguageImportDialog: React.FC<LanguageImportDialogProps> = ({
  open,
  onClose,
  onImported,
}) => {
  const [pos, setPos] = useState<'verb' | 'noun' | 'adjective' | 'adverb'>('verb');
  const [csv, setCsv] = useState('');
  const [rowCount, setRowCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | null): Promise<void> => {
    if (!file) return;
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    setCsv(text);
    setRowCount(Math.max(0, lines.length - 1));
    setResult(null);
    setError(null);
    setProgress({ done: 0, total: 0 });
  };

  const handleImport = async (): Promise<void> => {
    if (!csv.trim()) {
      setError('Choose a CSV file first.');
      return;
    }
    const batches = splitCsvBatches(csv, BATCH_SIZE);
    if (batches.length === 0) {
      setError('CSV must include a header and at least one row.');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    setProgress({ done: 0, total: batches.length });

    let imported = 0;
    let linkedEn = 0;
    let overwritten = 0;
    let warningCount = 0;
    let truncated = false;

    try {
      for (let i = 0; i < batches.length; i += 1) {
        const res = await importCsv(pos, batches[i]);
        imported += res.imported;
        linkedEn += res.linked_en;
        overwritten += res.overwritten ?? 0;
        warningCount += res.errors?.length ?? 0;
        setProgress({ done: i + 1, total: batches.length });
        if (res.truncated) {
          truncated = true;
          break;
        }
      }

      setResult(
        `Imported ${imported} German words` +
          (overwritten ? ` (${overwritten} overwritten)` : '') +
          `, linked ${linkedEn} English entries` +
          ` across ${batches.length} batch(es).` +
          (warningCount ? ` ${warningCount} row warning(s).` : '') +
          (truncated ? ' Stopped early due to Worker limits — re-run to continue remaining rows.' : ''),
      );
      onImported();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  const pct =
    progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onClose}
      closeAfterTransition={false}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>Import German CSV</DialogTitle>
      <DialogContent className="flex flex-col gap-4 pt-2">
        <Typography variant="body2" color="text.secondary">
          Export Verbs / Nouns / Adjectives / Adverbs from your sheet as CSV. Large files are split
          into batches of {BATCH_SIZE}. Re-importing the same lemma overwrites metadata, glosses,
          and English links.
        </Typography>
        <FormControl fullWidth size="small">
          <InputLabel id="import-pos-label">Part of speech</InputLabel>
          <Select
            labelId="import-pos-label"
            label="Part of speech"
            value={pos}
            disabled={loading}
            onChange={(e) => setPos(e.target.value as typeof pos)}
          >
            <MenuItem value="verb">Verb</MenuItem>
            <MenuItem value="noun">Noun</MenuItem>
            <MenuItem value="adjective">Adjective</MenuItem>
            <MenuItem value="adverb">Adverb</MenuItem>
          </Select>
        </FormControl>
        <Button variant="outlined" component="label" disabled={loading}>
          Choose CSV
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            hidden
            onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
          />
        </Button>
        {csv ? (
          <Typography variant="caption" color="text.secondary">
            Loaded {rowCount} data rows
            {rowCount > BATCH_SIZE
              ? ` → ${Math.ceil(rowCount / BATCH_SIZE)} batches`
              : ''}
          </Typography>
        ) : null}
        {loading ? (
          <div>
            <Typography variant="body2" className="mb-1.5">
              Batch {progress.done} / {progress.total} ({pct}%)
            </Typography>
            <LinearProgress
              variant="determinate"
              value={pct}
              className="h-2 rounded"
            />
          </div>
        ) : null}
        {error ? <Alert severity="error">{error}</Alert> : null}
        {result ? <Alert severity="success">{result}</Alert> : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Close
        </Button>
        <Button
          variant="contained"
          onClick={() => void handleImport()}
          disabled={loading || !csv}
          startIcon={loading ? <CircularProgress size={16} /> : undefined}
        >
          {loading ? 'Importing…' : 'Import'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default LanguageImportDialog;
