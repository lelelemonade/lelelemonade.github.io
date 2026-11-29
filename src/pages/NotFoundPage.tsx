import React from 'react';
import { Link } from 'react-router-dom';
import { Box, Typography, Button, Container } from '@mui/material';
import { Home as HomeIcon } from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import { appleSpring, fadeUp, pressScale } from '../utils/motion';

const NotFoundPage: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <Container maxWidth="md">
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          py: 10,
        }}
      >
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
          transition={appleSpring.gentle}
        >
          <Typography
            variant="h1"
            component="h1"
            sx={{
              fontSize: { xs: '5rem', md: '8rem' },
              fontWeight: 700,
              letterSpacing: '-0.04em',
              color: 'text.primary',
              mb: 1,
              lineHeight: 1,
            }}
          >
            404
          </Typography>
        </motion.div>

        <motion.div {...(prefersReducedMotion ? { initial: { opacity: 0 }, animate: { opacity: 1 } } : fadeUp(0.08))}>
          <Typography
            variant="h4"
            component="h2"
            gutterBottom
            sx={{ mb: 2, fontWeight: 600, letterSpacing: '-0.02em' }}
          >
            Page Not Found
          </Typography>
        </motion.div>

        <motion.div {...(prefersReducedMotion ? { initial: { opacity: 0 }, animate: { opacity: 1 } } : fadeUp(0.12))}>
          <Typography variant="body1" color="text.secondary" component="p" sx={{ mb: 4, maxWidth: 420 }}>
            The page you are looking for might have been removed, had its name changed,
            or is temporarily unavailable.
          </Typography>
        </motion.div>

        <motion.div
          {...(prefersReducedMotion ? { initial: { opacity: 0 }, animate: { opacity: 1 } } : fadeUp(0.16))}
          {...pressScale}
        >
          <Button
            component={Link}
            to="/"
            variant="contained"
            size="large"
            startIcon={<HomeIcon />}
          >
            Back to Home
          </Button>
        </motion.div>
      </Box>
    </Container>
  );
};

export default NotFoundPage;
