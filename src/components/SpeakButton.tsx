import React, { useRef } from 'react';
import IconButton from '@mui/material/IconButton';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import { motion, useReducedMotion } from 'framer-motion';
import { prepareSpeechText, shouldSpeakOnPointerDown, speakLemma } from '../utils/languagesApi';
import { pressScale } from '../utils/motion';
import { showSpeechFailure } from '../utils/speechFailure';

interface SpeakButtonProps {
  text: string;
  language: string;
  size?: 'small' | 'medium';
  /** Extra aria label context, e.g. "definition" */
  label?: string;
  /**
   * Optional async resolver run before TTS (e.g. fix missing DE gender).
   * Return value replaces `text` when non-empty.
   */
  resolveText?: () => Promise<string>;
  sx?: React.ComponentProps<typeof IconButton>['sx'];
}

/** Compact TTS control — feedback on pointer-down via pressScale. */
const SpeakButton: React.FC<SpeakButtonProps> = ({
  text,
  language,
  size = 'small',
  label = 'Speak',
  resolveText,
  sx,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const spokeFromPointerRef = useRef(false);
  const lastSpeakAtRef = useRef(0);
  const trimmed = prepareSpeechText(text, language);
  if (!trimmed) return null;

  const triggerSpeak = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    // preventDefault on the activating click can drop iOS user activation for TTS.
    if (shouldSpeakOnPointerDown()) e.preventDefault();
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastSpeakAtRef.current < 400) return;
    lastSpeakAtRef.current = now;

    const run = async () => {
      let toSpeak = trimmed;
      if (resolveText) {
        try {
          const resolved = prepareSpeechText(await resolveText(), language);
          if (resolved) toSpeak = resolved;
        } catch {
          /* keep fallback text */
        }
      }
      await speakLemma(toSpeak, language);
    };

    void run().catch((err: unknown) => {
      showSpeechFailure(err instanceof Error ? err.message : String(err));
    });
  };

  return (
    <IconButton
      aria-label={label}
      size={size}
      component={motion.button}
      {...(prefersReducedMotion ? {} : pressScale)}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        // iOS Web Speech ignores speak() outside click; pressScale still runs.
        if (!shouldSpeakOnPointerDown()) return;
        spokeFromPointerRef.current = true;
        triggerSpeak(e);
      }}
      onClick={(e) => {
        if (spokeFromPointerRef.current) {
          spokeFromPointerRef.current = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        triggerSpeak(e);
      }}
      sx={{
        flexShrink: 0,
        width: size === 'small' ? 32 : 40,
        height: size === 'small' ? 32 : 40,
        ...((sx as object) ?? {}),
      }}
    >
      <VolumeUpIcon fontSize={size === 'small' ? 'small' : 'medium'} />
    </IconButton>
  );
};

export default SpeakButton;
