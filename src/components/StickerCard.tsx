import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Sticker } from '../utils/stickerLoader';
import { S3Sticker } from '../utils/s3Service';
import { appleSpring } from '../utils/motion';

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
      className="h-full w-full"
      style={{ contentVisibility: 'auto', containIntrinsicSize: '0 220px' }}
    >
      <article className="app-card h-full">
        <img
          src={sticker.url}
          alt={sticker.name}
          loading="lazy"
          className="aspect-square w-full bg-app-sticker-well object-contain p-4 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out-ui hover-fine:motion-safe:hover:scale-[1.03]"
        />
      </article>
    </motion.div>
  );
};

export default StickerCard;
