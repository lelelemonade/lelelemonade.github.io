import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  CircularProgress,
  IconButton,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseFullscreenIcon from '@mui/icons-material/CloseFullscreen';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import RefreshIcon from '@mui/icons-material/Refresh';
import { motion, useReducedMotion } from 'framer-motion';
import { appleSpring, pressScale } from '../utils/motion';
import {
  fetchUsageSnapshot,
  GeminiDimMeter,
  GeminiModelUsage,
  UsageMeter,
  UsageSnapshot,
} from '../utils/usageApi';

const COLLAPSED_KEY = 'zhongli_usage_float_collapsed_v1';
const GEMINI_MODEL_KEY = 'zhongli_usage_gemini_model_v1';
const GEMINI_OPEN_KEY = 'zhongli_usage_gemini_open_v1';
/** Full panel width — content always lays out at this size; shell clips via animated width. */
const EXPANDED_WIDTH = 320;
/** Compact chip width when collapsed (Usage label + toggle). */
const COLLAPSED_WIDTH = 128;

function ratio(used: number | null | undefined, limit: number): number | null {
  if (used == null || limit <= 0) return null;
  return Math.min(1, used / limit);
}

function formatPair(used: number | null | undefined, limit: number, unit: string): string {
  if (used == null) return '—';
  if (unit === 'bytes') {
    const gb = used / (1024 * 1024 * 1024);
    const lim = limit / (1024 * 1024 * 1024);
    return `${gb < 0.1 ? gb.toFixed(3) : gb.toFixed(2)} / ${lim.toFixed(0)} GB`;
  }
  const fmt = (n: number) =>
    n >= 1_000_000
      ? `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 2)}M`
      : n >= 1_000
        ? `${(n / 1_000).toFixed(n % 1_000 === 0 ? 0 : 1)}k`
        : String(n);
  return `${fmt(used)} / ${fmt(limit)}`;
}

function formatUsed(meter: UsageMeter): string {
  return formatPair(meter.used, meter.limit, meter.unit);
}

function periodHint(meter: UsageMeter): string {
  if (meter.period === 'day') return 'today UTC';
  if (meter.period === 'month') return meter.period_key;
  return 'now';
}

function geminiPeriodHint(dim: GeminiDimMeter): string {
  if (dim.period === 'day') return 'today PT';
  if (dim.period === 'minute') return 'this minute UTC';
  return dim.period_key;
}

function barColor(pct: number | null): 'primary' | 'warning' | 'error' {
  if (pct == null) return 'primary';
  if (pct >= 0.9) return 'error';
  if (pct >= 0.7) return 'warning';
  return 'primary';
}

const MeterRow: React.FC<{ meter: UsageMeter }> = ({ meter }) => {
  const pct = ratio(meter.used, meter.limit);
  const color = barColor(pct);
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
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

const DimRow: React.FC<{ label: string; dim: GeminiDimMeter }> = ({ label, dim }) => {
  const pct = ratio(dim.used, dim.limit);
  const color = barColor(pct);
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography variant="caption" sx={{ fontWeight: 600, letterSpacing: '-0.01em' }}>
          {label}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          {formatPair(dim.used, dim.limit, dim.unit)}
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
        {pct == null ? 'unavailable' : geminiPeriodHint(dim)}
        {pct != null ? ` · ${dim.unit}` : ''}
      </Typography>
    </Box>
  );
};

const GeminiUsageBlockView: React.FC<{
  models: GeminiModelUsage[];
  defaultModel: string;
  note: string;
  open: boolean;
  onToggle: () => void;
  modelId: string;
  onModelChange: (id: string) => void;
}> = ({ models, defaultModel, note, open, onToggle, modelId, onModelChange }) => {
  const selected =
    models.find((m) => m.id === modelId) ??
    models.find((m) => m.id === defaultModel) ??
    models[0];

  return (
    <Box>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="caption" sx={{ fontWeight: 600, letterSpacing: '-0.01em' }}>
          Google · Gemini
        </Typography>
        <IconButton
          size="small"
          aria-label={open ? 'Collapse Gemini limits' : 'Expand Gemini limits'}
          aria-expanded={open}
          onClick={onToggle}
          sx={{ p: 0.25 }}
        >
          {open ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
        </IconButton>
      </Stack>
      {selected ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25, fontSize: 10 }}>
          {selected.name} · RPD {formatPair(selected.rpd.used, selected.rpd.limit, selected.rpd.unit)}
        </Typography>
      ) : null}
      {open && selected ? (
        <Stack spacing={1} sx={{ mt: 1 }}>
          <TextField
            select
            size="small"
            label="Model"
            value={selected.id}
            onChange={(e) => onModelChange(e.target.value)}
            fullWidth
            slotProps={{
              inputLabel: { shrink: true },
            }}
            sx={{
              '& .MuiInputBase-root': { fontSize: 12 },
              '& .MuiInputLabel-root': { fontSize: 12 },
            }}
          >
            {models.map((m) => (
              <MenuItem key={m.id} value={m.id} sx={{ fontSize: 12 }}>
                {m.name}
              </MenuItem>
            ))}
          </TextField>
          <DimRow label="RPM" dim={selected.rpm} />
          <DimRow label="TPM" dim={selected.tpm} />
          <DimRow label="RPD" dim={selected.rpd} />
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', fontSize: 10, lineHeight: 1.35 }}>
            {note}
          </Typography>
        </Stack>
      ) : null}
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
      // Default collapsed; only expand when the user last chose '0'.
      return localStorage.getItem(COLLAPSED_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [geminiOpen, setGeminiOpen] = useState(() => {
    try {
      return localStorage.getItem(GEMINI_OPEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [geminiModelId, setGeminiModelId] = useState(() => {
    try {
      return localStorage.getItem(GEMINI_MODEL_KEY)?.trim() || '';
    } catch {
      return '';
    }
  });
  const bodyInnerRef = useRef<HTMLDivElement>(null);
  const [bodyHeight, setBodyHeight] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await fetchUsageSnapshot();
      setData(snap);
      setGeminiModelId((prev) => {
        const models = snap.gemini?.models ?? [];
        if (prev && models.some((m) => m.id === prev)) return prev;
        const next = snap.gemini?.default_model || models[0]?.id || '';
        try {
          if (next) localStorage.setItem(GEMINI_MODEL_KEY, next);
        } catch {
          /* ignore */
        }
        return next;
      });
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

  // Measure body at full width so height animates to real pixels (not 'auto' spring jank).
  useLayoutEffect(() => {
    const el = bodyInnerRef.current;
    if (!el) return;
    const measure = () => setBodyHeight(el.scrollHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [data, error, loading, geminiOpen, geminiModelId]);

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

  const toggleGeminiOpen = () => {
    setGeminiOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(GEMINI_OPEN_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const onGeminiModelChange = (id: string) => {
    setGeminiModelId(id);
    try {
      localStorage.setItem(GEMINI_MODEL_KEY, id);
    } catch {
      /* ignore */
    }
  };

  const shellMotion = prefersReducedMotion ? { duration: 0 } : appleSpring.snappy;

  const otherMeters = useMemo(
    () => (data?.meters ?? []).filter((m) => m.id !== 'workers_ai'),
    [data],
  );

  return (
    <Box
      sx={{
        position: 'fixed',
        left: 'calc(16px + var(--safe-area-inset-left))',
        bottom: 'calc(16px + var(--safe-area-inset-bottom))',
        zIndex: (t) => t.zIndex.fab - 1,
        pointerEvents: 'auto',
        touchAction: 'manipulation',
      }}
    >
      {/*
        Clip shell: animate explicit width. Inner content always lays out at EXPANDED_WIDTH
        so meters never reflow while the shell shrinks (that fought height and looked broken).
      */}
      <motion.div
        initial={false}
        animate={{ width: collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH }}
        transition={shellMotion}
        style={{
          borderRadius: 14,
          overflow: 'hidden',
          maxWidth: 'calc(100vw - 32px - var(--safe-area-inset-left) - var(--safe-area-inset-right))',
        }}
      >
        <Box
          sx={{
            // Fixed layout width — never shrink with the shell (that reflowed meters mid-anim).
            width: EXPANDED_WIDTH,
            boxSizing: 'border-box',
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
          <Box sx={{ display: 'flex', alignItems: 'center', width: '100%' }}>
            <Typography
              variant="caption"
              sx={{ fontWeight: 600, letterSpacing: '-0.01em', flexShrink: 0 }}
            >
              Usage
            </Typography>
            {/*
              Spacer collapses with the shell so the toggle stays inside the 128px chip;
              when expanded it pushes actions to the trailing edge.
            */}
            <Box
              component={motion.div}
              initial={false}
              // Content area is 320 - 24 padding; leave room for label + both icon buttons.
              animate={{ width: collapsed ? 0 : 160 }}
              transition={shellMotion}
              sx={{ flexShrink: 0, overflow: 'hidden' }}
              aria-hidden
            />
            <Stack direction="row" spacing={0} sx={{ flexShrink: 0, ml: 0.5, alignItems: 'center' }}>
              <Tooltip title="Refresh">
                <Box
                  component={motion.span}
                  initial={false}
                  animate={{
                    width: collapsed ? 0 : 34,
                    opacity: collapsed ? 0 : 1,
                  }}
                  transition={shellMotion}
                  whileTap={
                    collapsed || prefersReducedMotion ? undefined : { scale: 0.97 }
                  }
                  style={{ display: 'inline-flex', overflow: 'hidden' }}
                >
                  <IconButton
                    size="small"
                    aria-label="Refresh usage"
                    onClick={() => void load()}
                    disabled={loading || collapsed}
                    tabIndex={collapsed ? -1 : 0}
                    sx={{ flexShrink: 0 }}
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
          </Box>

          {/* Pixel height (not 'auto') + no opacity fade — clip only, meters stay visible while shrinking. */}
          <motion.div
            initial={false}
            animate={{ height: collapsed ? 0 : bodyHeight }}
            transition={shellMotion}
            style={{ overflow: 'hidden' }}
            aria-hidden={collapsed}
          >
            <Box ref={bodyInnerRef}>
              {error ? (
                <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
                  {error}
                </Typography>
              ) : (
                <Stack spacing={1.25} sx={{ mt: 1.25 }}>
                  {data?.gemini?.models?.length ? (
                    <GeminiUsageBlockView
                      models={data.gemini.models}
                      defaultModel={data.gemini.default_model}
                      note={data.gemini.note}
                      open={geminiOpen}
                      onToggle={toggleGeminiOpen}
                      modelId={geminiModelId || data.gemini.default_model}
                      onModelChange={onGeminiModelChange}
                    />
                  ) : null}
                  {otherMeters.map((m) => (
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
            </Box>
          </motion.div>
        </Box>
      </motion.div>
    </Box>
  );
};

export default UsageFloat;
