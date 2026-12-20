import React, { useMemo } from 'react';
import { Box, Stack, Typography, useTheme } from '@mui/material';
import ReactECharts from 'echarts-for-react';
import { motion, useReducedMotion } from 'framer-motion';
import type { LanguageStats } from '../utils/languagesApi';
import { appleSpring, fadeUp } from '../utils/motion';

const LANG_ORDER = ['de', 'en', 'ja'] as const;
const LANG_LABEL: Record<(typeof LANG_ORDER)[number], string> = {
  de: 'German',
  en: 'English',
  ja: 'Japanese',
};

const POS_ORDER = ['noun', 'verb', 'adjective', 'adverb', 'other'] as const;
const POS_LABEL: Record<(typeof POS_ORDER)[number], string> = {
  noun: 'Noun',
  verb: 'Verb',
  adjective: 'Adjective',
  adverb: 'Adverb',
  other: 'Other',
};

interface LanguageSkillsChartsProps {
  stats: LanguageStats | null;
  skipEntrance?: boolean;
}

const LanguageSkillsCharts: React.FC<LanguageSkillsChartsProps> = ({
  stats,
  skipEntrance = false,
}) => {
  const theme = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const chartText = theme.palette.text.primary;
  const chartMuted = theme.palette.text.secondary;
  const chartSplit = theme.palette.divider;
  const primary = theme.palette.primary.main;
  const remaining = theme.palette.action.disabledBackground;

  const langColors = useMemo(
    () => [primary, theme.palette.success.main, theme.palette.warning.main],
    [primary, theme.palette.success.main, theme.palette.warning.main],
  );

  const progressOption = useMemo(() => {
    const labels = LANG_ORDER.map((code) => LANG_LABEL[code]);
    const learned = LANG_ORDER.map((code) => stats?.languages?.[code]?.learned ?? 0);
    const totals = LANG_ORDER.map((code) => stats?.languages?.[code]?.total ?? 0);
    const unlearned = totals.map((t, i) => Math.max(0, t - learned[i]));
    const motionOpts = prefersReducedMotion
      ? { animation: false as const }
      : { animationDuration: 900, animationEasing: 'cubicOut' as const };

    return {
      backgroundColor: 'transparent',
      textStyle: { color: chartText },
      ...motionOpts,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: Array<{ seriesName: string; value: number; dataIndex: number }>) => {
          const i = params[0]?.dataIndex ?? 0;
          const total = totals[i] ?? 0;
          const done = learned[i] ?? 0;
          const pct = total > 0 ? Math.round((done / total) * 100) : 0;
          return `${labels[i]}<br/>Learned ${done} / ${total} (${pct}%)`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: chartMuted },
      },
      grid: { left: 72, right: 24, top: 16, bottom: 40 },
      xAxis: {
        type: 'value',
        axisLabel: { color: chartMuted },
        splitLine: { lineStyle: { color: chartSplit } },
      },
      yAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: chartMuted },
        axisTick: { show: false },
        axisLine: { show: false },
      },
      series: [
        {
          name: 'Learned',
          type: 'bar',
          stack: 'progress',
          data: learned,
          barWidth: 18,
          itemStyle: { color: primary, borderRadius: [0, 6, 6, 0] },
        },
        {
          name: 'Still learning',
          type: 'bar',
          stack: 'progress',
          data: unlearned,
          barWidth: 18,
          itemStyle: { color: remaining, borderRadius: [0, 6, 6, 0] },
        },
      ],
    };
  }, [
    stats,
    prefersReducedMotion,
    chartText,
    chartMuted,
    chartSplit,
    primary,
    remaining,
  ]);

  const posOption = useMemo(() => {
    const categories = POS_ORDER.map((p) => POS_LABEL[p]);
    const motionOpts = prefersReducedMotion
      ? { animation: false as const }
      : { animationDuration: 900, animationEasing: 'cubicOut' as const };
    return {
      backgroundColor: 'transparent',
      textStyle: { color: chartText },
      ...motionOpts,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: (v: number) => `${v}%`,
      },
      legend: {
        bottom: 0,
        textStyle: { color: chartMuted },
      },
      grid: { left: 48, right: 16, top: 16, bottom: 48 },
      xAxis: {
        type: 'category',
        data: categories,
        axisLabel: { color: chartMuted },
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { color: chartMuted, formatter: '{value}%' },
        splitLine: { lineStyle: { color: chartSplit } },
      },
      series: LANG_ORDER.map((code, i) => {
        const byPos = stats?.languages?.[code]?.by_pos;
        return {
          name: LANG_LABEL[code],
          type: 'bar',
          data: POS_ORDER.map((pos) => {
            const bucket = byPos?.[pos];
            if (!bucket || bucket.total <= 0) return 0;
            return Math.round((bucket.learned / bucket.total) * 100);
          }),
          itemStyle: { color: langColors[i], borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 22,
        };
      }),
    };
  }, [stats, prefersReducedMotion, chartText, chartMuted, chartSplit, langColors]);

  return (
    <Stack
      component={motion.div}
      {...(prefersReducedMotion || skipEntrance ? {} : fadeUp(0.05))}
      spacing={2}
      sx={{ mb: 3 }}
    >
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
        }}
      >
        <ChartCard title="Vocabulary progress">
          <ReactECharts
            option={progressOption}
            style={{ height: 260 }}
            opts={{ renderer: 'svg' }}
            notMerge
          />
        </ChartCard>
        <ChartCard title="Learned by part of speech">
          <ReactECharts
            option={posOption}
            style={{ height: 260 }}
            opts={{ renderer: 'svg' }}
            notMerge
          />
        </ChartCard>
      </Box>
    </Stack>
  );
};

const ChartCard: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <Box
    component={motion.div}
    layout
    transition={appleSpring.default}
    sx={{
      p: 2,
      borderRadius: 3,
      border: '1px solid',
      borderColor: 'divider',
      bgcolor: 'background.paper',
    }}
  >
    <Typography variant="subtitle1" sx={{ fontWeight: 650, letterSpacing: '-0.015em', mb: 1 }}>
      {title}
    </Typography>
    {children}
  </Box>
);

export default LanguageSkillsCharts;
