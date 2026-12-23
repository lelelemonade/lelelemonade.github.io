import React from 'react';
import { Link } from 'react-router-dom';
import { Chip } from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import { CalendarToday as CalendarIcon } from '@mui/icons-material';
import { appleSpring } from '../utils/motion';

interface AnimatedCardProps {
  title: string;
  date: string;
  excerpt: string;
  image?: string;
  link: string;
  tags?: string[];
  delay?: number;
  /** Semantic heading level; keep under the parent section (home: h3 under h2, listing pages: h2 under h1). */
  titleComponent?: 'h2' | 'h3';
}

const AnimatedCard: React.FC<AnimatedCardProps> = ({
  title,
  date,
  excerpt,
  image,
  link,
  tags = [],
  delay = 0,
  titleComponent = 'h3',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const TitleTag = titleComponent;

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ ...appleSpring.default, delay: delay * 0.06 }}
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
      className="h-full"
    >
      <Link
        to={link}
        className="app-card flex h-full flex-col overflow-hidden text-app-text no-underline"
      >
        {image ? (
          <img
            src={image}
            alt={title}
            className="h-[200px] w-full object-cover motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out-ui hover-fine:motion-safe:hover:scale-[1.03]"
          />
        ) : null}
        <div className="flex flex-1 flex-col p-6">
          <TitleTag className="mb-2 line-clamp-2 text-xl font-semibold leading-[1.3] tracking-[-0.016em]">
            {title}
          </TitleTag>

          <div className="mb-4 flex items-center text-app-muted">
            <CalendarIcon fontSize="small" className="mr-2 opacity-70" />
            <span className="text-[0.9375rem] leading-[1.47] tracking-[-0.008em]">{date}</span>
          </div>

          <p className="mb-4 line-clamp-3 text-[0.9375rem] leading-[1.47] tracking-[-0.008em] text-app-muted">
            {excerpt}
          </p>

          {tags.length > 0 ? (
            <div className="mt-auto pt-4">
              {tags.map((tag, index) => (
                <Chip
                  key={index}
                  label={tag}
                  size="small"
                  className="mb-1 mr-1"
                />
              ))}
            </div>
          ) : null}
        </div>
      </Link>
    </motion.div>
  );
};

export default AnimatedCard;
