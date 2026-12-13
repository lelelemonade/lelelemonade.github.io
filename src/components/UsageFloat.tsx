import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  CircularProgress,
  IconButton,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseFullscreenIcon from '@mui/icons-material/CloseFullscreen';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import RefreshIcon from '@mui/icons-material/Refresh';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { appleSpring, pressScale } from '../utils/motion';
import { fetchUsageSnapshot, UsageMeter, UsageSnapshot } from '../utils/usageApi';

const COLLAPSED_KEY = 'zhongli_usage_float_collapsed_v1';

function ratio(meter: UsageMeter): number | null {
  if (meter.used == null || meter.limit <= 0) return null;
  return Math.min(1, meter.used / meter.limit);
}

function formatUsed(meter: UsageMeter): string {
  if (meter.used == null) return '—';
  if (meter.unit === 'bytes') {
    const gb = meter.used / (1024 * 1024 * 1024);
    const lim = meter.limit / (1024 * 1024 * 1024);
    return `${gb < 0.1 ? gb.toFixed(3) : gb.toFixed(2)} / ${lim.toFixed(0)} GB`;
  }
  const used =
    meter.used >= 1_000_000
      ? `${(meter.used / 1_000_000).toFixed(2)}M`
      : meter.used >= 1_000
        ? `${(meter.used / 1_000).toFixed(1)}k`
        : String(meter.used);
  const lim =
    meter.limit >= 1_000_000
      ? `${(meter.limit / 1_000_000).toFixed(0)}M`
      : meter.limit >= 1_000
        ? `${(meter.limit / 1_000).toFixed(0)}k`
        : String(meter.limit);
  return `${used} / ${lim}`;
}

function periodHint(meter: UsageMeter): string {
  if (meter.period === 'day') return 'today UTC';
  if (meter.period === 'month') return meter.period_key;
  return 'now';
}

function barColor(pct: number | null): 'primary' | 'warning' | 'error' {
  if (pct == null) return 'primary';
  if (pct >= 0.9) return 'error';
  if (pct >= 0.7) return 'warning';
  return 'primary';
}

const MeterRow: React.FC<{ meter: UsageMeter }> = ({ meter }) => {
  const pct = ratio(meter);
  const color = barColor(pct);
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={1}>
        <Typography variant="caption" sx={{ fontWeight: 600, letterSpacing: '-0.01em' }}>
          {meter.provider} · {meter.label}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          {formatUsed(meter)}
        </Typography>
      </Stack>
      <LinearProgress
        variant="determinate"
        value={pct == null ? 0 : pct * 100}
        color={color}
        sx={{
          mt: 0.5,
          height: 4,
          borderRadius: 2,
          bgcolor: 'action.hover',
          opacity: pct == null ? 0.45 : 1,
        }}
      />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25, fontSize: 10 }}>
        {pct == null ? 'unavailable' : periodHint(meter)}
        {pct != null && meter.unit !== 'bytes' ? ` · ${meter.unit}` : ''}
      </Typography>
    </Box>
  );
};

const UsageFloat: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const [data, setData] = useState<UsageSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await fetchUsageSnapshot();
      setData(snap);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load usage');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 5 * 60_000);
    return () => window.clearInterval(id);
  }, [load]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const hottest =
    data?.meters
      .map((m) => ({ m, pct: ratio(m) ?? 0 }))
      .sort((a, b) => b.pct - a.pct)[0] ?? null;

  return (
    <Box
      sx={{
        position: 'fixed',
        left: 16,
        bottom: 16,
        zIndex: (t) => t.zIndex.fab - 1,
        maxWidth: collapsed ? 200 : 280,
        width: 'calc(100vw - 32px)',
        pointerEvents: 'auto',
      }}
    >
      <motion.div
        layout={!prefersReducedMotion}
        transition={prefersReducedMotion ? { duration: 0 } : appleSpring.snappy}
        style={{ borderRadius: 14, overflow: 'hidden' }}
      >
        <Box
          sx={{
            bgcolor: (t) =>
              t.palette.mode === 'dark' ? 'rgba(28,28,30,0.82)' : 'rgba(255,255,255,0.82)',
            backdropFilter: 'saturate(180%) blur(20px)',
            WebkitBackdropFilter: 'saturate(180%) blur(20px)',
            border: 1,
            borderColor: 'divider',
            boxShadow: (t) =>
              t.palette.mode === 'dark'
                ? '0 8px 28px rgba(0,0,0,0.45)'
                : '0 8px 28px rgba(0,0,0,0.08)',
            px: 1.5,
            py: 1.25,
            '@media (prefers-reduced-transparency: reduce)': {
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
              bgcolor: 'background.paper',
            },
          }}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.5}>
            <Typography
              variant="caption"
              sx={{ fontWeight: 700, letterSpacing: '-0.02em', textTransform: 'uppercase' }}
            >
              Free-tier usage
            </Typography>
            <Stack direction="row" spacing={0}>
              <Tooltip title="Refresh">
                <Box
                  component={motion.span}
                  {...pressScale}
                  sx={{ display: 'inline-flex' }}
                >
                  <IconButton
                    size="small"
                    aria-label="Refresh usage"
                    onClick={() => void load()}
                    disabled={loading}
                  >
                    {loading ? <CircularProgress size={14} /> : <RefreshIcon sx={{ fontSize: 16 }} />}
                  </IconButton>
                </Box>
              </Tooltip>
              <Tooltip title={collapsed ? 'Expand' : 'Collapse'}>
                <Box
                  component={motion.span}
                  {...pressScale}
                  sx={{ display: 'inline-flex' }}
                >
                  <IconButton
                    size="small"
                    aria-label={collapsed ? 'Expand usage panel' : 'Collapse usage panel'}
                    onClick={toggleCollapsed}
                  >
                    {collapsed ? (
                      <OpenInFullIcon sx={{ fontSize: 16 }} />
                    ) : (
                      <CloseFullscreenIcon sx={{ fontSize: 16 }} />
                    )}
                  </IconButton>
                </Box>
              </Tooltip>
            </Stack>
          </Stack>

          <AnimatePresence initial={false} mode="wait">
            {collapsed ? (
              <motion.div
                key="collapsed"
                initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                transition={appleSpring.snappy}
              >
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  {error
                    ? error
                    : hottest
                      ? `${hottest.m.label} ${Math.round(hottest.pct * 100)}%`
                      : loading
                        ? 'Loading…'
                        : 'No data'}
                </Typography>
              </motion.div>
            ) : (
              <motion.div
                key="expanded"
                initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                transition={appleSpring.snappy}
              >
                {error ? (
                  <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
                    {error}
                  </Typography>
                ) : (
                  <Stack spacing={1.25} sx={{ mt: 1.25 }}>
                    {(data?.meters ?? []).map((m) => (
                      <MeterRow key={m.id} meter={m} />
                    ))}
                    {!data && loading ? (
                      <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
                        <CircularProgress size={18} />
                      </Box>
                    ) : null}
                  </Stack>
                )}
                {data?.as_of ? (
                  <Typography
                    variant="caption"
                    color="text.disabled"
                    sx={{ display: 'block', mt: 1, fontSize: 10 }}
                  >
                    as of {new Date(data.as_of).toLocaleString()}
                  </Typography>
                ) : null}
              </motion.div>
            )}
          </AnimatePresence>
        </Box>
      </motion.div>
    </Box>
  );
};

export default UsageFloat;
