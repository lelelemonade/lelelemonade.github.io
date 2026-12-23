import React, { useEffect, useState } from 'react';
import {
  Button,
  Chip,
  Collapse,
  IconButton,
  Tooltip,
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
  <div
    className={`flex shrink-0 items-center justify-center overflow-hidden border border-app-divider bg-app-hover ${
      size > 40 ? 'rounded-lg' : 'rounded-md'
    }`}
    style={{ width: size, height: size, minWidth: size, minHeight: size }}
  >
    {logoUrl ? (
      <img
        src={logoUrl}
        alt={`${name} logo`}
        loading="lazy"
        width={size}
        height={size}
        className="max-h-full max-w-full object-contain p-0.5"
      />
    ) : (
      <span
        className={`font-bold text-app-primary ${size > 40 ? 'text-xl' : 'text-base'}`}
      >
        {name.charAt(0)}
      </span>
    )}
  </div>
);

const MetaChips: React.FC<{
  category: GallerySoftware['category'];
  platforms: GallerySoftware['platforms'];
  pricing: PricingId;
  dense?: boolean;
}> = ({ category, platforms, pricing, dense }) => (
  <div className="flex flex-wrap gap-1">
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
  </div>
);

const LinkButtons: React.FC<{
  upstream: string;
  website?: string;
  size?: 'small' | 'medium';
}> = ({ upstream, website, size = 'small' }) => {
  const isGitHub = upstream.includes('github.com');
  return (
    <div className="flex flex-wrap gap-2">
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
    </div>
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
      <div
        className={`flex items-start gap-3 rounded-lg border p-3 transition-[background-color,border-color] duration-[120ms] ease-out active:scale-[0.99] ${
          highlighted
            ? 'border-app-primary bg-app-selected'
            : 'border-transparent bg-app-hover'
        }`}
      >
        <LogoTile name={app.name} logoUrl={app.logoUrl} size={40} />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-app-text">
            {app.name}
          </h3>
          <p className="mb-2 block text-xs leading-[1.35] tracking-[0.01em] text-app-muted">
            {app.tagline}
          </p>
          <div className="mb-2">
            <MetaChips
              category={app.category}
              platforms={app.platforms}
              pricing={app.pricing}
              dense
            />
          </div>
          <LinkButtons upstream={app.upstream} website={app.website} />
        </div>
      </div>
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
      className="h-full w-full"
    >
      <article
        className={`app-card h-full ${isSuite ? 'app-card-frosted' : ''}`}
        data-frosted={isSuite ? '' : undefined}
      >
        <div className="flex flex-1 flex-col p-6">
          <div className="mb-4 flex items-center gap-4">
            <LogoTile name={software.name} logoUrl={software.logoUrl} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-[1.0625rem] font-semibold leading-[1.35] tracking-[-0.015em] text-app-text">
                  {software.name}
                </h2>
                {isSuite ? (
                  <Chip
                    label={`${software.apps!.length} apps`}
                    size="small"
                    variant="outlined"
                    sx={{ height: 22 }}
                  />
                ) : null}
              </div>
              <p className="text-[0.9375rem] leading-[1.47] tracking-[-0.008em] text-app-muted">
                {software.tagline}
              </p>
            </div>
            {isSuite ? (
              <IconButton
                aria-label={expanded ? 'Collapse apps' : 'Expand apps'}
                aria-expanded={expanded}
                onClick={() => setExpanded((prev) => !prev)}
                className={
                  prefersReducedMotion
                    ? undefined
                    : 'transition-transform duration-200 ease-out-ui'
                }
                style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
              >
                <ExpandMoreIcon />
              </IconButton>
            ) : null}
          </div>

          <div className="mb-4">
            <MetaChips
              category={software.category}
              platforms={software.platforms}
              pricing={software.pricing}
            />
          </div>

          <hr className="mb-4 border-0 border-t border-app-divider" />

          <div className="mt-auto flex flex-wrap gap-2">
            <LinkButtons upstream={software.upstream} website={software.website} />
            {isSuite ? (
              <Button
                size="small"
                variant="text"
                onClick={() => setExpanded((prev) => !prev)}
                endIcon={
                  <ExpandMoreIcon
                    className={
                      prefersReducedMotion
                        ? undefined
                        : 'transition-transform duration-200 ease-out-ui'
                    }
                    style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
                  />
                }
              >
                {expanded ? 'Hide apps' : 'Show apps'}
              </Button>
            ) : null}
          </div>

          {isSuite ? (
            <Collapse in={expanded} timeout={prefersReducedMotion ? 0 : 220} unmountOnExit>
              <div className="mt-4 flex flex-col gap-2">
                <p className="text-[0.75rem] font-medium uppercase tracking-[0.06em] text-app-muted">
                  Apps in this suite
                </p>
                <AnimatePresence initial={false}>
                  {software.apps!.map((app) => (
                    <SubAppRow
                      key={app.id}
                      app={app}
                      highlighted={matchedAppIds.includes(app.id)}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </Collapse>
          ) : null}
        </div>
      </article>
    </motion.div>
  );
};

export default SoftwareCard;
