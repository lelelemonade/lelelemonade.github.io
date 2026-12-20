import React, { useMemo, useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Chip,
  Container,
  Grid,
  InputAdornment,
  TextField,
  Typography,
} from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import SoftwareCard from '../components/SoftwareCard';
import { platformIcons } from '../components/platformIcons';
import { CategoryId, PlatformId } from '../content/gallery/types';
import {
  entryMatchesFilters,
  getCategories,
  getGallery,
  getPlatforms,
} from '../utils/galleryLoader';
import { appleSpring } from '../utils/motion';

const GalleryPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategories, setSelectedCategories] = useState<CategoryId[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<PlatformId[]>([]);
  const prefersReducedMotion = useReducedMotion();

  const software = useMemo(() => getGallery(), []);
  const categories = useMemo(() => getCategories(software), [software]);
  const platforms = useMemo(() => getPlatforms(software), [software]);

  const filteredSoftware = useMemo(() => {
    return software
      .map((item) => {
        const { matches, matchedAppIds } = entryMatchesFilters(item, {
          searchTerm,
          categories: selectedCategories,
          platforms: selectedPlatforms,
        });
        return matches ? { item, matchedAppIds } : null;
      })
      .filter((row): row is { item: (typeof software)[number]; matchedAppIds: string[] } =>
        Boolean(row)
      );
  }, [software, searchTerm, selectedCategories, selectedPlatforms]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    setSearchTerm(event.target.value);
  };

  const handleCategoryClick = (category: CategoryId): void => {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
  };

  const handlePlatformClick = (platform: PlatformId): void => {
    setSelectedPlatforms((prev) =>
      prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]
    );
  };

  const filtersActive =
    Boolean(searchTerm.trim()) ||
    selectedCategories.length > 0 ||
    selectedPlatforms.length > 0;

  return (
    <Container maxWidth="lg">
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
        animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? { duration: 0.2, ease: 'easeOut' } : appleSpring.default}
      >
        <Typography
          variant="h2"
          component="h1"
          gutterBottom
          sx={{
            mb: 1,
            fontWeight: 700,
            letterSpacing: '-0.022em',
          }}
        >
          Gallery
        </Typography>
      </motion.div>

      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        Software I actually use and think is really good — with its upstream project, the
        platforms it runs on and whether it is free. Suites expand to show individual apps.
        Head to the official site for the feature list.
      </Typography>

      <Box sx={{ mb: 4 }}>
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Search software and suite apps..."
          value={searchTerm}
          onChange={handleSearchChange}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            },
          }}
          sx={{ mb: 3 }}
        />

        {categories.length > 0 && (
          <Box sx={{ mb: 2 }}>
            <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
              Category
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {categories.map((category) => (
                <Chip
                  key={category.id}
                  label={`${category.label} (${category.count})`}
                  clickable
                  color={selectedCategories.includes(category.id) ? 'primary' : 'default'}
                  onClick={() => handleCategoryClick(category.id)}
                />
              ))}
            </Box>
          </Box>
        )}

        {platforms.length > 0 && (
          <Box>
            <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
              Platform
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {platforms.map((platform) => (
                <Chip
                  key={platform.id}
                  icon={platformIcons[platform.id]}
                  label={`${platform.label} (${platform.count})`}
                  clickable
                  color={selectedPlatforms.includes(platform.id) ? 'primary' : 'default'}
                  onClick={() => handlePlatformClick(platform.id)}
                />
              ))}
            </Box>
          </Box>
        )}
      </Box>

      {filteredSoftware.length > 0 ? (
        <Grid container spacing={3}>
          {filteredSoftware.map(({ item, matchedAppIds }, index) => (
            <Grid
              size={{ xs: 12, md: item.apps?.length ? 12 : 6 }}
              key={item.id}
            >
              <SoftwareCard
                software={item}
                delay={index}
                forceExpand={filtersActive && matchedAppIds.length > 0}
                matchedAppIds={matchedAppIds}
              />
            </Grid>
          ))}
        </Grid>
      ) : (
        <Card sx={{ p: 3, textAlign: 'center' }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              No software found
            </Typography>
            <Typography variant="body1">
              {filtersActive
                ? 'Try adjusting your search or filters.'
                : 'Add entries to src/content/gallery/index.ts to see them here.'}
            </Typography>
          </CardContent>
        </Card>
      )}
    </Container>
  );
};

export default GalleryPage;
