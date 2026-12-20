import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Divider,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  GitHub as GitHubIcon,
  Language as WebIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CATEGORIES, PLATFORMS, PRICING, PricingId } from '../content/gallery/types';
import { GallerySoftware, GallerySoftwareApp } from '../utils/galleryLoader';
import { appleSpring } from '../utils/motion';
import { platformIcons } from './platformIcons';

// Deliberately not blue: the category chip already owns `primary`, and two blue
// chips side by side read as one control.
const pricingColors: Record<PricingId, 'success' | 'warning' | 'default'> = {
  free: 'success',
  freemium: 'warning',
  paid: 'default',
};

const pricingHints: Record<PricingId, string> = {
  free: 'Free to use',
  freemium: 'Free to use, with paid tiers on top',
  paid: 'Paid, with at most a trial',
};

interface SoftwareCardProps {
  software: GallerySoftware;
  delay?: number;
  /** Force the suite open when a nested app matched search/filters. */
  forceExpand?: boolean;
  matchedAppIds?: string[];
}

const LogoTile: React.FC<{
  name: string;
  logoUrl?: string;
  size?: number;
}> = ({ name, logoUrl, size = 56 }) => (
  <Box
    sx={{
      width: size,
      height: size,
      flexShrink: 0,
      borderRadius: size > 40 ? 2 : 1.5,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      border: 1,
      borderColor: 'divider',
      backgroundColor: 'action.hover',
    }}
  >
    {logoUrl ? (
      <Box
        component="img"
        src={logoUrl}
        alt={`${name} logo`}
        loading="lazy"
        sx={{ width: '100%', height: '100%', objectFit: 'contain', p: 0.5 }}
      />
    ) : (
      <Typography
        variant={size > 40 ? 'h5' : 'body1'}
        sx={{ fontWeight: 700, color: 'primary.main' }}
      >
        {name.charAt(0)}
      </Typography>
    )}
  </Box>
);

const MetaChips: React.FC<{
  category: GallerySoftware['category'];
  platforms: GallerySoftware['platforms'];
  pricing: PricingId;
  dense?: boolean;
}> = ({ category, platforms, pricing, dense }) => (
  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
    <Chip
      label={CATEGORIES[category]}
      size="small"
      color="primary"
      sx={dense ? { height: 22, '& .MuiChip-label': { px: 0.75, fontSize: '0.7rem' } } : undefined}
    />
    {platforms.map((platform) => (
      <Chip
        key={platform}
        icon={platformIcons[platform]}
        label={PLATFORMS[platform]}
        size="small"
        variant="outlined"
        sx={dense ? { height: 22, '& .MuiChip-label': { px: 0.75, fontSize: '0.7rem' } } : undefined}
      />
    ))}
    <Tooltip title={pricingHints[pricing]}>
      <Chip
        label={PRICING[pricing]}
        size="small"
        color={pricingColors[pricing]}
        sx={dense ? { height: 22, '& .MuiChip-label': { px: 0.75, fontSize: '0.7rem' } } : undefined}
      />
    </Tooltip>
  </Box>
);

const LinkButtons: React.FC<{
  upstream: string;
  website?: string;
  size?: 'small' | 'medium';
}> = ({ upstream, website, size = 'small' }) => {
  const isGitHub = upstream.includes('github.com');
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
      <Button
        size={size}
        variant="contained"
        href={upstream}
        target="_blank"
        rel="noopener noreferrer"
        startIcon={isGitHub ? <GitHubIcon /> : <OpenInNewIcon />}
      >
        {isGitHub ? 'GitHub' : 'Upstream'}
      </Button>
      {website ? (
        <Button
          size={size}
          variant="outlined"
          href={website}
          target="_blank"
          rel="noopener noreferrer"
          startIcon={<WebIcon />}
        >
          Website
        </Button>
      ) : null}
    </Box>
  );
};

const SubAppRow: React.FC<{
  app: GallerySoftwareApp;
  highlighted?: boolean;
}> = ({ app, highlighted }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      layout
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={appleSpring.snappy}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
    >
      <Box
        sx={{
          display: 'flex',
          gap: 1.5,
          alignItems: 'flex-start',
          p: 1.5,
          borderRadius: 2,
          backgroundColor: highlighted ? 'action.selected' : 'action.hover',
          border: 1,
          borderColor: highlighted ? 'primary.main' : 'transparent',
          transition: 'background-color 120ms ease-out, border-color 120ms ease-out',
          '&:active': {
            transform: 'scale(0.99)',
          },
        }}
      >
        <LogoTile name={app.name} logoUrl={app.logoUrl} size={40} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, letterSpacing: '-0.01em' }}>
            {app.name}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            {app.tagline}
          </Typography>
          <Box sx={{ mb: 1 }}>
            <MetaChips
              category={app.category}
              platforms={app.platforms}
              pricing={app.pricing}
              dense
            />
          </Box>
          <LinkButtons upstream={app.upstream} website={app.website} />
        </Box>
      </Box>
    </motion.div>
  );
};

const SoftwareCard: React.FC<SoftwareCardProps> = ({
  software,
  delay = 0,
  forceExpand = false,
  matchedAppIds = [],
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isSuite = Boolean(software.apps?.length);
  const [expanded, setExpanded] = useState(forceExpand);

  useEffect(() => {
    if (forceExpand) {
      setExpanded(true);
    }
  }, [forceExpand]);

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ ...appleSpring.default, delay: delay * 0.05 }}
      whileHover={prefersReducedMotion ? undefined : { y: -3, transition: appleSpring.snappy }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
      style={{ height: '100%' }}
    >
      <Card
        sx={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          ...(isSuite
            ? {
                background: (theme) =>
                  theme.palette.mode === 'dark'
                    ? 'rgba(28, 28, 30, 0.72)'
                    : 'rgba(255, 255, 255, 0.72)',
                backdropFilter: 'blur(20px) saturate(180%)',
                WebkitBackdropFilter: 'blur(20px) saturate(180%)',
              }
            : null),
        }}
      >
        <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', p: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
            <LogoTile name={software.name} logoUrl={software.logoUrl} />
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography
                  variant="h6"
                  component="h2"
                  sx={{ fontWeight: 600, letterSpacing: '-0.015em' }}
                >
                  {software.name}
                </Typography>
                {isSuite ? (
                  <Chip
                    label={`${software.apps!.length} apps`}
                    size="small"
                    variant="outlined"
                    sx={{ height: 22 }}
                  />
                ) : null}
              </Box>
              <Typography variant="body2" color="text.secondary">
                {software.tagline}
              </Typography>
            </Box>
            {isSuite ? (
              <IconButton
                aria-label={expanded ? 'Collapse apps' : 'Expand apps'}
                aria-expanded={expanded}
                onClick={() => setExpanded((prev) => !prev)}
                sx={{
                  transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: prefersReducedMotion
                    ? 'none'
                    : 'transform 200ms cubic-bezier(0.23, 1, 0.32, 1)',
                }}
              >
                <ExpandMoreIcon />
              </IconButton>
            ) : null}
          </Box>

          <Box sx={{ mb: 2 }}>
            <MetaChips
              category={software.category}
              platforms={software.platforms}
              pricing={software.pricing}
            />
          </Box>

          <Divider sx={{ mb: 2 }} />

          <Box sx={{ mt: 'auto', display: 'flex', flexWrap: 'wrap', gap: 1, mb: isSuite ? 0 : 0 }}>
            <LinkButtons upstream={software.upstream} website={software.website} />
            {isSuite ? (
              <Button
                size="small"
                variant="text"
                onClick={() => setExpanded((prev) => !prev)}
                endIcon={
                  <ExpandMoreIcon
                    sx={{
                      transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: prefersReducedMotion
                        ? 'none'
                        : 'transform 200ms cubic-bezier(0.23, 1, 0.32, 1)',
                    }}
                  />
                }
              >
                {expanded ? 'Hide apps' : 'Show apps'}
              </Button>
            ) : null}
          </Box>

          {isSuite ? (
            <Collapse in={expanded} timeout={prefersReducedMotion ? 0 : 220} unmountOnExit>
              <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography
                  variant="overline"
                  color="text.secondary"
                  sx={{ letterSpacing: '0.06em' }}
                >
                  Apps in this suite
                </Typography>
                <AnimatePresence initial={false}>
                  {software.apps!.map((app) => (
                    <SubAppRow
                      key={app.id}
                      app={app}
                      highlighted={matchedAppIds.includes(app.id)}
                    />
                  ))}
                </AnimatePresence>
              </Box>
            </Collapse>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default SoftwareCard;
