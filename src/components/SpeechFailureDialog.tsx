import React, { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import { motion, useReducedMotion } from 'framer-motion';
import { pressScale } from '../utils/motion';
import { clearSpeechFailure, subscribeSpeechFailure } from '../utils/speechFailure';

/** One site-wide report when Web Speech playback fails (iOS troubleshooting). */
const SpeechFailureDialog: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const [failure, setFailure] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => subscribeSpeechFailure((message) => {
    setCopied(false);
    setFailure(message);
  }), []);

  const copyFailure = async () => {
    if (!failure) return;
    try {
      await navigator.clipboard.writeText(failure);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog
      open={failure !== null}
      onClose={() => clearSpeechFailure()}
      fullWidth
      maxWidth="sm"
      aria-labelledby="speak-failure-title"
    >
      <DialogTitle id="speak-failure-title" sx={{ letterSpacing: '-0.02em', pb: 1 }}>
        Voice playback failed
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ letterSpacing: 0, mb: 1.5 }}>
          The browser did not play this word. Copy the report below for iOS troubleshooting.
        </Typography>
        <Typography
          component="pre"
          variant="caption"
          sx={{
            m: 0,
            p: 1.5,
            letterSpacing: 0,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            bgcolor: 'action.hover',
            borderRadius: 1,
          }}
        >
          {failure}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button
          onClick={() => void copyFailure()}
          component={motion.button}
          {...(prefersReducedMotion ? {} : pressScale)}
          sx={{ textTransform: 'none' }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button
          onClick={() => clearSpeechFailure()}
          component={motion.button}
          {...(prefersReducedMotion ? {} : pressScale)}
          sx={{ textTransform: 'none' }}
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SpeechFailureDialog;
