import React from 'react';
import { Chip, Theme } from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import { appleSpring } from '../utils/motion';

interface SkillChipProps {
  skill: string;
}

const SkillChip: React.FC<SkillChipProps> = ({ skill }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      whileHover={
        prefersReducedMotion
          ? undefined
          : { y: -2, transition: appleSpring.snappy }
      }
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
    >
      <Chip
        label={skill}
        sx={{
          m: 0.25,
          fontWeight: 500,
          fontSize: '0.875rem',
          height: 36,
          px: 0.5,
          borderRadius: 2.5,
          backgroundColor: (theme: Theme) =>
            theme.palette.mode === 'dark'
              ? 'rgba(255, 255, 255, 0.08)'
              : 'rgba(0, 0, 0, 0.04)',
          color: 'text.primary',
          border: (theme: Theme) =>
            `1px solid ${theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'}`,
          '&:hover': {
            backgroundColor: (theme: Theme) =>
              theme.palette.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.12)'
                : 'rgba(0, 0, 0, 0.06)',
          },
        }}
      />
    </motion.div>
  );
};

export default SkillChip;
