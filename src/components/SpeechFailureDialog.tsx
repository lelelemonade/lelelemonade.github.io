import React, { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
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
      closeAfterTransition={false}
      fullWidth
      maxWidth="sm"
      aria-labelledby="speak-failure-title"
    >
      <DialogTitle id="speak-failure-title" className="pb-2 tracking-[-0.02em]">
        Voice playback failed
      </DialogTitle>
      <DialogContent>
        <p className="mb-3 text-[0.9375rem] leading-[1.47] tracking-normal text-app-muted">
          The browser did not play this word. Copy the report below for iOS troubleshooting.
        </p>
        <pre className="m-0 rounded-md bg-app-hover p-3 font-mono text-xs leading-[1.35] tracking-normal break-words whitespace-pre-wrap text-app-text">
          {failure}
        </pre>
      </DialogContent>
      <DialogActions className="px-6 pb-4">
        <Button
          onClick={() => void copyFailure()}
          component={motion.button}
          {...(prefersReducedMotion ? {} : pressScale)}
          className="!normal-case"
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button
          onClick={() => clearSpeechFailure()}
          component={motion.button}
          {...(prefersReducedMotion ? {} : pressScale)}
          className="!normal-case"
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SpeechFailureDialog;
