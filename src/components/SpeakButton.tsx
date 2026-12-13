import React from 'react';
import IconButton from '@mui/material/IconButton';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import { motion, useReducedMotion } from 'framer-motion';
import { speakLemma } from '../utils/languagesApi';
import { pressScale } from '../utils/motion';

interface SpeakButtonProps {
  text: string;
  language: string;
  size?: 'small' | 'medium';
  /** Extra aria label context, e.g. "definition" */
  label?: string;
  sx?: React.ComponentProps<typeof IconButton>['sx'];
}

/** Compact TTS control — feedback on pointer-down via pressScale. */
const SpeakButton: React.FC<SpeakButtonProps> = ({
  text,
  language,
  size = 'small',
  label = 'Speak',
  sx,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const trimmed = text.replace(/\//g, '').trim();
  if (!trimmed) return null;

  return (
    <IconButton
      aria-label={label}
      size={size}
      component={motion.button}
      {...(prefersReducedMotion ? {} : pressScale)}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        speakLemma(trimmed, language);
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
