import React from 'react';
import { 
  Card,
  CardMedia,
} from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import { Sticker } from '../utils/stickerLoader';
import { S3Sticker } from '../utils/s3Service';
import { appleSpring, cssEase, motionDuration } from '../utils/motion';

interface StickerCardProps {
  sticker: Sticker | S3Sticker;
  delay?: number;
}

const StickerCard: React.FC<StickerCardProps> = ({ sticker, delay = 0 }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ ...appleSpring.default, delay: delay * 0.05 }}
      whileHover={prefersReducedMotion ? undefined : { y: -3, transition: appleSpring.snappy }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
      style={{ contentVisibility: 'auto', containIntrinsicSize: '0 220px' }}
    >
      <Card 
        sx={{ 
          height: '100%', 
          display: 'flex', 
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <CardMedia
          component="img"
          image={sticker.url}
          alt={sticker.name}
          loading="lazy"
          sx={{
            aspectRatio: '1 / 1',
            objectFit: 'contain',
            padding: 2,
            backgroundColor: (theme) => 
              theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.015)',
            transition: prefersReducedMotion
              ? 'none'
              : `transform ${motionDuration.uiMs}ms ${cssEase.out}`,
            '@media (hover: hover) and (pointer: fine)': {
              '&:hover': {
                transform: prefersReducedMotion ? 'none' : 'scale(1.03)',
              },
            },
          }}
        />
      </Card>
    </motion.div>
  );
};

export default StickerCard;
