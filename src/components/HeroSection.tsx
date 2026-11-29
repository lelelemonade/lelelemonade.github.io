import React from 'react';
import { Box, Typography, Container, Button, Avatar, Theme } from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowForward as ArrowForwardIcon } from '@mui/icons-material';
import { Link } from 'react-router-dom';
import avatarImage from '../assets/images/me.jpg';
import AudioPlayer from './AudioPlayer';
import { appleSpring, fadeUp, pressScale } from '../utils/motion';

const HeroSection: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        py: { xs: 8, md: 12 },
        mb: 8,
        borderRadius: { xs: 4, md: 5 },
        background: (theme: Theme) =>
          theme.palette.mode === 'dark'
            ? 'radial-gradient(ellipse 80% 60% at 70% 20%, rgba(10, 132, 255, 0.18) 0%, transparent 55%), linear-gradient(180deg, #1c1c1e 0%, #000000 100%)'
            : 'radial-gradient(ellipse 80% 60% at 70% 15%, rgba(0, 113, 227, 0.1) 0%, transparent 55%), linear-gradient(180deg, #ffffff 0%, #f5f5f7 100%)',
        border: (theme: Theme) =>
          `1px solid ${theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'}`,
      }}
    >
      <Container maxWidth="lg" sx={{ position: 'relative', zIndex: 1 }}>
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: { xs: 5, md: 6 },
          }}
        >
          <Box sx={{ maxWidth: { xs: '100%', md: '58%' }, textAlign: { xs: 'center', md: 'left' } }}>
            <motion.div {...(prefersReducedMotion ? { initial: { opacity: 0 }, animate: { opacity: 1 } } : fadeUp(0))}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: { xs: 'center', md: 'flex-start' },
                  flexWrap: 'wrap',
                  gap: 1,
                  mb: 2,
                }}
              >
                <Typography
                  component="h1"
                  variant="h1"
                  sx={{
                    fontWeight: 700,
                    color: 'text.primary',
                  }}
                >
                  ZhongLi Shen
                </Typography>
                <Box component="span" sx={{ display: 'inline-flex', verticalAlign: 'middle' }}>
                  <AudioPlayer
                    audioFile="/assets/audio/myname.wav"
                    tooltipText="Hear how to pronounce my name"
                  />
                </Box>
              </Box>
              <Typography
                variant="h5"
                component="p"
                sx={{
                  mb: 1,
                  fontWeight: 500,
                  color: 'text.secondary',
                  letterSpacing: '-0.015em',
                }}
              >
                沈仲黎
              </Typography>
            </motion.div>
            
            <motion.div {...(prefersReducedMotion ? { initial: { opacity: 0 }, animate: { opacity: 1 } } : fadeUp(0.08))}>
              <Typography
                variant="h5"
                component="p"
                sx={{
                  mb: 4,
                  mt: 2,
                  color: 'text.secondary',
                  fontWeight: 400,
                  maxWidth: 480,
                  mx: { xs: 'auto', md: 0 },
                  lineHeight: 1.4,
                }}
              >
                Welcome to my personal website where I share my journey, thoughts, and experiences.
              </Typography>
            </motion.div>
            
            <motion.div {...(prefersReducedMotion ? { initial: { opacity: 0 }, animate: { opacity: 1 } } : fadeUp(0.16))}>
              <Box
                sx={{
                  display: 'flex',
                  gap: 1.5,
                  flexWrap: 'wrap',
                  justifyContent: { xs: 'center', md: 'flex-start' },
                }}
              >
                <motion.div {...pressScale}>
                  <Button
                    component={Link}
                    to="/blog"
                    variant="contained"
                    size="large"
                    endIcon={<ArrowForwardIcon />}
                  >
                    Read My Blog
                  </Button>
                </motion.div>
                <motion.div {...pressScale}>
                  <Button
                    component={Link}
                    to="/news"
                    variant="outlined"
                    size="large"
                    sx={{
                      borderColor: 'divider',
                      color: 'text.primary',
                      '&:hover': {
                        borderColor: 'text.secondary',
                        backgroundColor: 'action.hover',
                      },
                    }}
                  >
                    Latest News
                  </Button>
                </motion.div>
              </Box>
            </motion.div>
          </Box>
          
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            transition={appleSpring.gentle}
            whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
          >
            <Avatar
              src={avatarImage}
              alt="ZhongLi Shen"
              sx={{
                width: { xs: 180, md: 260 },
                height: { xs: 180, md: 260 },
                border: (theme: Theme) =>
                  `3px solid ${theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.9)'}`,
                boxShadow: (theme: Theme) =>
                  theme.palette.mode === 'dark'
                    ? '0 20px 50px rgba(0,0,0,0.5)'
                    : '0 20px 50px rgba(0,0,0,0.12)',
              }}
            />
          </motion.div>
        </Box>
      </Container>
    </Box>
  );
};

export default HeroSection;
