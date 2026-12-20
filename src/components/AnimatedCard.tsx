import React from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardMedia, Typography, Box, Chip } from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import { CalendarToday as CalendarIcon } from '@mui/icons-material';
import { appleSpring, cssEase, motionDuration } from '../utils/motion';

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

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ ...appleSpring.default, delay: delay * 0.06 }}
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
      style={{ height: '100%' }}
    >
      <Card 
        component={Link} 
        to={link} 
        sx={{ 
          height: '100%', 
          display: 'flex', 
          flexDirection: 'column',
          textDecoration: 'none',
          color: 'text.primary',
          overflow: 'hidden',
        }}
      >
        {image && (
          <CardMedia
            component="img"
            height="200"
            image={image}
            alt={title}
            sx={{
              objectFit: 'cover',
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
        )}
        <CardContent sx={{ flexGrow: 1, p: 3 }}>
          <Typography 
            variant="h5" 
            component={titleComponent}
            gutterBottom
            sx={{
              fontWeight: 600,
              letterSpacing: '-0.016em',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
            }}
          >
            {title}
          </Typography>
          
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 2, color: 'text.secondary' }}>
            <CalendarIcon fontSize="small" sx={{ mr: 1, opacity: 0.7 }} />
            <Typography variant="body2">
              {date}
            </Typography>
          </Box>
          
          <Typography 
            variant="body2" 
            color="text.secondary"
            sx={{
              mb: 2,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
            }}
          >
            {excerpt}
          </Typography>
          
          {tags.length > 0 && (
            <Box sx={{ mt: 'auto', pt: 2 }}>
              {tags.map((tag, index) => (
                <Chip 
                  key={index} 
                  label={tag} 
                  size="small" 
                  sx={{ mr: 0.5, mb: 0.5 }} 
                />
              ))}
            </Box>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default AnimatedCard;
