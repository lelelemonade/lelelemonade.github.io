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
} from '@mui/material';
import { importCsv } from '../utils/languagesApi';

interface LanguageImportDialogProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

const LanguageImportDialog: React.FC<LanguageImportDialogProps> = ({
  open,
  onClose,
  onImported,
}) => {
  const [pos, setPos] = useState<'verb' | 'noun' | 'adjective'>('verb');
  const [csv, setCsv] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | null): Promise<void> => {
    if (!file) return;
    const text = await file.text();
    setCsv(text);
    setResult(null);
    setError(null);
  };

  const handleImport = async (): Promise<void> => {
    if (!csv.trim()) {
      setError('Choose a CSV file first.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await importCsv(pos, csv);
      setResult(
        `Imported ${res.imported} German words, linked ${res.linked_en} English entries.` +
          (res.errors.length ? ` ${res.errors.length} row warning(s).` : ''),
      );
      onImported();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Import German CSV</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        <Typography variant="body2" color="text.secondary">
          Export Verbs / Nouns / Adjectives from your sheet as CSV. English cells split on{' '}
          <code>/</code> become linked EN cards; Chinese cells become explanation glosses only.
        </Typography>
        <FormControl fullWidth size="small">
          <InputLabel id="import-pos-label">Part of speech</InputLabel>
          <Select
            labelId="import-pos-label"
            label="Part of speech"
            value={pos}
            onChange={(e) => setPos(e.target.value as typeof pos)}
          >
            <MenuItem value="verb">Verb</MenuItem>
            <MenuItem value="noun">Noun</MenuItem>
            <MenuItem value="adjective">Adjective</MenuItem>
          </Select>
        </FormControl>
        <Button variant="outlined" component="label">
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
            Loaded {csv.split('\n').filter(Boolean).length} lines
          </Typography>
        ) : null}
        {error ? <Alert severity="error">{error}</Alert> : null}
        {result ? <Alert severity="success">{result}</Alert> : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button
          variant="contained"
          onClick={() => void handleImport()}
          disabled={loading || !csv}
          startIcon={loading ? <CircularProgress size={16} /> : undefined}
        >
          Import
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default LanguageImportDialog;
