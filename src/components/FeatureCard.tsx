import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { appleSpring } from '../utils/motion';

interface FeatureCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  delay?: number;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ icon, title, description, delay = 0 }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ ...appleSpring.default, delay }}
      whileHover={prefersReducedMotion ? undefined : { y: -3, transition: appleSpring.snappy }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
    >
      <article className="app-card flex h-full flex-col overflow-hidden p-6">
        <div className="mb-3 flex items-center">
          <div className="mr-3 flex items-center justify-center text-app-primary">
            {icon}
          </div>
          <h3 className="text-[1.0625rem] font-semibold leading-[1.35] tracking-[-0.01em] text-app-text">
            {title}
          </h3>
        </div>

        <p className="flex-1 text-[0.9375rem] leading-[1.47] tracking-[-0.008em] text-app-muted">
          {description}
        </p>
      </article>
    </motion.div>
  );
};

export default FeatureCard;
