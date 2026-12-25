import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Drawer,
  FormControl,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useTheme,
} from '@mui/material';
import { CloudUpload as CloudUploadIcon } from '@mui/icons-material';
import ReactECharts from 'echarts-for-react';
import { motion, useReducedMotion } from 'framer-motion';
import { tryPasskeyAdminLogin } from '../utils/authService';
import {
  bulkPatchFinanceTransactions,
  classifyFinanceTransactions,
  fetchFinanceOverview,
  fetchFinanceTransactions,
  importFinanceStatement,
  patchFinanceTransaction,
  type FinanceOverview,
  type FinanceSubscription,
  type FinanceTransaction,
} from '../utils/financeApi';
import {
  FINANCE_CATEGORIES,
  FINANCE_SPEND_CATEGORIES,
  mergeSubscriptionGroups,
  suggestSubscriptionBackfill,
  type FinanceCategory,
} from '../utils/financeCategorize';
import { parseSparkasseKontoauszug, sha256Hex } from '../utils/financePdfParser';
import { uploadFinancePdf } from '../utils/financeR2';
import { blurActiveElement, restoreFocus } from '../utils/focus';
import { appleSpring, fadeUp, pressScale } from '../utils/motion';

function formatEur(cents: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
  }).format(cents / 100);
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-');
  if (!y || !m) return month;
  return `${m}/${y}`;
}

const FinancePage: React.FC = () => {
  const theme = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [authed, setAuthed] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [selected, setSelected] = useState<FinanceTransaction | null>(null);
  const [selectedSubscription, setSelectedSubscription] = useState<FinanceSubscription | null>(
    null,
  );
  const [notification, setNotification] = useState<{
    message: string;
    severity: 'success' | 'error' | 'info';
  } | null>(null);
  const backfillDone = useRef(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [nextOverview, nextTxns] = await Promise.all([
        fetchFinanceOverview(),
        fetchFinanceTransactions({ limit: 2000 }),
      ]);
      setOverview(nextOverview);
      setTransactions(nextTxns);
      return nextTxns;
    } catch (err) {
      setNotification({
        message: err instanceof Error ? err.message : 'Failed to load finance data',
        severity: 'error',
      });
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const runAiBackfill = useCallback(
    async (txns: FinanceTransaction[]) => {
      if (backfillDone.current) return;
      backfillDone.current = true;
      try {
        const hasOther = txns.some((t) => t.category === 'Other');
        const subUpdates = suggestSubscriptionBackfill(txns);
        let classifiedUpdated = 0;
        const classifyPromise = (async () => {
          if (!hasOther) return;
          // API caps at 300/call; keep going until a pass updates nothing.
          for (let i = 0; i < 10; i += 1) {
            const batch = await classifyFinanceTransactions(300);
            classifiedUpdated += batch.updated;
            if (batch.updated === 0) break;
          }
        })();
        const [ , subUpdated] = await Promise.all([
          classifyPromise,
          subUpdates.length > 0
            ? bulkPatchFinanceTransactions(subUpdates)
            : Promise.resolve(0),
        ]);
        const total = classifiedUpdated + subUpdated;
        if (total > 0) {
          await refresh();
          const parts: string[] = [];
          if (classifiedUpdated > 0) {
            parts.push(`AI categorized ${classifiedUpdated}`);
          }
          if (subUpdated > 0) {
            parts.push(`marked ${subUpdated} subscription(s)`);
          }
          setNotification({
            message: parts.join('; '),
            severity: 'info',
          });
        }
      } catch (err) {
        // Allow a retry on next visit if the API is still rolling out.
        backfillDone.current = false;
        setNotification({
          message: err instanceof Error ? err.message : 'AI classify backfill failed',
          severity: 'error',
        });
      }
    },
    [refresh],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await tryPasskeyAdminLogin({ interactive: false });
      if (cancelled) return;
      setAuthed(!!session);
      setAuthChecking(false);
      if (session) {
        const txns = await refresh();
        if (!cancelled && txns) {
          await runAiBackfill(txns);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh, runAiBackfill]);

  const unlock = async () => {
    const session = await tryPasskeyAdminLogin({ interactive: true });
    setAuthed(!!session);
    if (session) {
      window.dispatchEvent(new Event('zhongli-admin-session'));
      const txns = await refresh();
      if (txns) await runAiBackfill(txns);
    }
  };

  const onUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      let imported = 0;
      let duplicated = 0;
      for (const file of Array.from(files)) {
        if (!file.name.toLowerCase().endsWith('.pdf')) {
          throw new Error(`Not a PDF: ${file.name}`);
        }
        const buffer = await file.arrayBuffer();
        const hash = await sha256Hex(buffer);
        const parsed = await parseSparkasseKontoauszug(new Blob([buffer]), file.name);
        if (parsed.transactions.length === 0) {
          throw new Error(`No transactions found in ${file.name}`);
        }
        const r2Key = await uploadFinancePdf({
          file: new Blob([buffer], { type: 'application/pdf' }),
          filename: file.name,
          contentSha256: hash,
        });
        const result = await importFinanceStatement({
          r2Key,
          contentSha256: hash,
          parsed,
        });
        if (result.duplicated) duplicated += 1;
        else imported += 1;
      }
      setNotification({
        message: `Imported ${imported} statement(s)${duplicated ? `, skipped ${duplicated} duplicate(s)` : ''}`,
        severity: 'success',
      });
      const txns = await refresh();
      if (txns) {
        backfillDone.current = false;
        await runAiBackfill(txns);
      }
    } catch (err) {
      setNotification({
        message: err instanceof Error ? err.message : 'Upload failed',
        severity: 'error',
      });
    } finally {
      setUploading(false);
    }
  };

  const chartText = theme.palette.text.primary;
  const chartMuted = theme.palette.text.secondary;
  const chartSplit = theme.palette.divider;

  const spendOption = useMemo(() => {
    const months = overview?.monthly_spend.map((r) => monthLabel(r.month)) ?? [];
    const spend = overview?.monthly_spend.map((r) => r.spend_cents / 100) ?? [];
    const income = overview?.monthly_spend.map((r) => (r.income_cents ?? 0) / 100) ?? [];
    return {
      backgroundColor: 'transparent',
      textStyle: { color: chartText },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => formatEur(Math.round(v * 100)) },
      legend: { top: 0, textStyle: { color: chartMuted } },
      grid: { left: 48, right: 16, top: 40, bottom: 36 },
      xAxis: { type: 'category', data: months, axisLabel: { color: chartMuted } },
      yAxis: { type: 'value', axisLabel: { color: chartMuted }, splitLine: { lineStyle: { color: chartSplit } } },
      series: [
        {
          name: 'Spend',
          type: 'bar',
          data: spend,
          itemStyle: { color: theme.palette.primary.main, borderRadius: [6, 6, 0, 0] },
        },
        {
          name: 'Income',
          type: 'bar',
          data: income,
          itemStyle: { color: theme.palette.success.main, borderRadius: [6, 6, 0, 0] },
        },
      ],
    };
  }, [overview, chartText, chartMuted, chartSplit, theme.palette.primary.main, theme.palette.success.main]);

  const categoryOption = useMemo(() => {
    const data =
      overview?.category_totals.map((r) => ({
        name: r.category,
        value: r.spend_cents / 100,
      })) ?? [];
    return {
      backgroundColor: 'transparent',
      textStyle: { color: chartText },
      tooltip: { trigger: 'item', valueFormatter: (v: number) => formatEur(Math.round(v * 100)) },
      legend: {
        // Bound width so ECharts wraps legend items onto multiple rows
        // instead of overlapping a single cramped line.
        type: 'plain',
        orient: 'horizontal',
        bottom: 0,
        left: 'center',
        width: '92%',
        itemGap: 10,
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: chartMuted, fontSize: 11 },
      },
      series: [
        {
          type: 'pie',
          radius: ['38%', '58%'],
          center: ['50%', '40%'],
          data,
          // Slice callouts collide on dense mobile pies; legend + tooltip carry names.
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            label: { show: false },
          },
        },
      ],
    };
  }, [overview, chartText, chartMuted]);

  const balanceOption = useMemo(() => {
    const months = overview?.monthly_balances.map((r) => monthLabel(r.month)) ?? [];
    const values = overview?.monthly_balances.map((r) => r.balance_cents / 100) ?? [];
    return {
      backgroundColor: 'transparent',
      textStyle: { color: chartText },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => formatEur(Math.round(v * 100)) },
      grid: { left: 56, right: 16, top: 28, bottom: 36 },
      xAxis: { type: 'category', data: months, axisLabel: { color: chartMuted } },
      yAxis: { type: 'value', axisLabel: { color: chartMuted }, splitLine: { lineStyle: { color: chartSplit } } },
      series: [
        {
          type: 'line',
          smooth: true,
          data: values,
          areaStyle: { opacity: 0.12 },
          itemStyle: { color: theme.palette.success.main },
        },
      ],
    };
  }, [overview, chartText, chartMuted, chartSplit, theme.palette.success.main]);

  const stackedOption = useMemo(() => {
    const months = Array.from(
      new Set(overview?.category_by_month.map((r) => r.month) ?? []),
    ).sort();
    const categories = FINANCE_SPEND_CATEGORIES;
    return {
      backgroundColor: 'transparent',
      textStyle: { color: chartText },
      tooltip: { trigger: 'axis' },
      legend: {
        type: 'scroll',
        top: 0,
        left: 0,
        right: 0,
        itemGap: 12,
        itemWidth: 12,
        itemHeight: 8,
        pageIconSize: 10,
        pageIconColor: chartMuted,
        pageTextStyle: { color: chartMuted },
        textStyle: { color: chartMuted, fontSize: 11 },
      },
      grid: { left: 48, right: 16, top: 40, bottom: 36 },
      xAxis: {
        type: 'category',
        data: months.map(monthLabel),
        axisLabel: { color: chartMuted },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: chartMuted },
        splitLine: { lineStyle: { color: chartSplit } },
      },
      series: categories.map((category) => ({
        name: category,
        type: 'bar',
        stack: 'spend',
        data: months.map((month) => {
          const row = overview?.category_by_month.find(
            (r) => r.month === month && r.category === category,
          );
          return (row?.spend_cents ?? 0) / 100;
        }),
      })),
    };
  }, [overview, chartText, chartMuted, chartSplit]);

  const subscriptions = useMemo(
    () => mergeSubscriptionGroups(overview?.subscriptions ?? []),
    [overview],
  );

  const subscriptionMonthOption = useMemo(() => {
    const months = selectedSubscription?.monthly.map((r) => monthLabel(r.month)) ?? [];
    const values = selectedSubscription?.monthly.map((r) => r.spend_cents / 100) ?? [];
    return {
      backgroundColor: 'transparent',
      textStyle: { color: chartText },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => formatEur(Math.round(v * 100)) },
      grid: { left: 48, right: 12, top: 24, bottom: 36 },
      xAxis: { type: 'category', data: months, axisLabel: { color: chartMuted } },
      yAxis: {
        type: 'value',
        axisLabel: { color: chartMuted },
        splitLine: { lineStyle: { color: chartSplit } },
      },
      series: [
        {
          type: 'bar',
          data: values,
          itemStyle: { color: theme.palette.primary.main, borderRadius: [6, 6, 0, 0] },
        },
      ],
    };
  }, [selectedSubscription, chartText, chartMuted, chartSplit, theme.palette.primary.main]);

  if (authChecking) {
    return (
      <Container maxWidth="lg" sx={{ py: 8, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress size={28} />
      </Container>
    );
  }

  if (!authed) {
    return (
      <Container maxWidth="sm" sx={{ py: { xs: 6, md: 10 } }}>
        <motion.div {...(prefersReducedMotion ? {} : fadeUp())}>
          <Typography variant="h3" sx={{ fontWeight: 700, letterSpacing: '-0.03em', mb: 1.5 }}>
            Finance
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            This tab is locked. Shift+click the site title in the header, or unlock here with your
            passkey.
          </Typography>
          <motion.div {...pressScale}>
            <Button variant="contained" onClick={unlock}>
              Unlock with passkey
            </Button>
          </motion.div>
        </motion.div>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 }, pb: 10, overflowX: 'clip', width: '100%' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          mb: 3,
          justifyContent: 'space-between',
          alignItems: { xs: 'stretch', sm: 'flex-end' },
        }}
      >
        <Box>
          <Typography variant="h3" sx={{ fontWeight: 700, letterSpacing: '-0.03em' }}>
            Finance
          </Typography>
          <Typography color="text.secondary">
            {overview
              ? `${overview.statement_count} statements · ${overview.transaction_count} transactions`
              : 'Sparkasse Kontoauszug PDFs'}
          </Typography>
        </Box>
        <motion.label {...pressScale} style={{ display: 'inline-flex', alignSelf: 'center' }}>
          <Button
            component="span"
            variant="contained"
            startIcon={uploading ? <CircularProgress size={16} color="inherit" /> : <CloudUploadIcon />}
            disabled={uploading}
            sx={{ alignSelf: { xs: 'stretch', sm: 'center' } }}
          >
            Upload PDF
          </Button>
          <input
            hidden
            type="file"
            accept="application/pdf,.pdf"
            multiple
            disabled={uploading}
            onChange={(e) => {
              void onUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </motion.label>
      </Stack>

      {loading && !overview ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress size={28} />
        </Box>
      ) : (
        <Stack spacing={3}>
          <Box
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              minWidth: 0,
            }}
          >
            <ChartCard title="Spend per month">
              <ReactECharts option={spendOption} style={{ height: 280, width: '100%' }} opts={{ renderer: 'svg' }} />
            </ChartCard>
            <ChartCard title="Category breakdown">
              <ReactECharts option={categoryOption} style={{ height: 340, width: '100%' }} opts={{ renderer: 'svg' }} />
            </ChartCard>
            <ChartCard title="Monthly remaining balance">
              <ReactECharts option={balanceOption} style={{ height: 280, width: '100%' }} opts={{ renderer: 'svg' }} />
            </ChartCard>
            <ChartCard title="Spend by category over time">
              <ReactECharts option={stackedOption} style={{ height: 300, width: '100%' }} opts={{ renderer: 'svg' }} />
            </ChartCard>
          </Box>

          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h5" sx={{ fontWeight: 650, letterSpacing: '-0.02em', mb: 1.5 }}>
              Subscriptions
            </Typography>
            {subscriptions.length > 0 ? (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(auto-fill, minmax(220px, 1fr))',
                  },
                  gap: 1,
                  width: '100%',
                  minWidth: 0,
                }}
              >
                {subscriptions.map((sub) => (
                  <motion.div key={sub.group_key || sub.payee} {...pressScale} style={{ minWidth: 0 }}>
                    <Chip
                      clickable
                      onClick={() => {
                        blurActiveElement();
                        setSelectedSubscription(sub);
                      }}
                      label={`${sub.payee} · ${formatEur(sub.typical_amount_cents)} · ${sub.charge_count}×`}
                      variant="outlined"
                      sx={{
                        width: '100%',
                        maxWidth: '100%',
                        justifyContent: 'flex-start',
                        height: 'auto',
                        '& .MuiChip-label': {
                          display: 'block',
                          width: '100%',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          py: 0.75,
                        },
                      }}
                    />
                  </motion.div>
                ))}
              </Box>
            ) : (
              <Typography color="text.secondary">No subscriptions detected yet.</Typography>
            )}
          </Box>

          <Box>
            <Typography variant="h5" sx={{ fontWeight: 650, letterSpacing: '-0.02em', mb: 1.5 }}>
              Transactions
            </Typography>
            <Box sx={{ overflowX: 'auto', borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Payee</TableCell>
                    <TableCell>Category</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell align="center">Sub</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {transactions.map((txn) => (
                    <TableRow
                      key={txn.id}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => {
                        blurActiveElement();
                        setSelected(txn);
                      }}
                    >
                      <TableCell>{txn.booking_date ?? '—'}</TableCell>
                      <TableCell sx={{ maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {txn.payee ?? txn.description ?? '—'}
                      </TableCell>
                      <TableCell>
                        <FormControl size="small" fullWidth onClick={(e) => e.stopPropagation()}>
                          <Select
                            value={
                              FINANCE_CATEGORIES.includes(txn.category as FinanceCategory)
                                ? txn.category
                                : 'Other'
                            }
                            onChange={async (e) => {
                              const category = e.target.value as FinanceCategory;
                              try {
                                const updated = await patchFinanceTransaction(txn.id, { category });
                                setTransactions((prev) =>
                                  prev.map((t) => (t.id === txn.id ? updated : t)),
                                );
                                await refresh();
                              } catch (err) {
                                setNotification({
                                  message: err instanceof Error ? err.message : 'Update failed',
                                  severity: 'error',
                                });
                              }
                            }}
                          >
                            {FINANCE_CATEGORIES.map((c) => (
                              <MenuItem key={c} value={c}>
                                {c}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: txn.amount_cents < 0 ? 'error.main' : 'success.main', fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatEur(txn.amount_cents)}
                      </TableCell>
                      <TableCell align="center" onClick={(e) => e.stopPropagation()}>
                        <Switch
                          size="small"
                          checked={txn.is_subscription}
                          onChange={async (_, checked) => {
                            try {
                              const updated = await patchFinanceTransaction(txn.id, {
                                is_subscription: checked,
                              });
                              setTransactions((prev) =>
                                prev.map((t) => (t.id === txn.id ? updated : t)),
                              );
                              await refresh();
                            } catch (err) {
                              setNotification({
                                message: err instanceof Error ? err.message : 'Update failed',
                                severity: 'error',
                              });
                            }
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </Box>
        </Stack>
      )}

      <Drawer
        anchor="right"
        open={!!selected}
        onClose={() => {
          restoreFocus(null);
          setSelected(null);
        }}
        closeAfterTransition={false}
        slotProps={{
          paper: {
            sx: {
              width: { xs: '100%', sm: 420 },
              p: 2.5,
              pt: 'calc(16px + var(--safe-area-inset-top))',
              pb: 'calc(16px + var(--safe-area-inset-bottom))',
            },
          },
        }}
      >
        {selected && (
          <Stack spacing={1.5} tabIndex={-1} autoFocus>
            <Typography variant="h6" sx={{ fontWeight: 650, letterSpacing: '-0.02em' }}>
              Transaction
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {selected.booking_date ?? '—'} · {formatEur(selected.amount_cents)}
            </Typography>
            <Typography sx={{ whiteSpace: 'pre-wrap' }}>{selected.description}</Typography>
            <Typography variant="subtitle2" sx={{ mt: 1 }}>
              Raw (lossless)
            </Typography>
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 1.5,
                borderRadius: 2,
                bgcolor: 'action.hover',
                overflow: 'auto',
                fontSize: 12,
              }}
            >
              {JSON.stringify(selected.raw, null, 2)}
            </Box>
          </Stack>
        )}
      </Drawer>

      <Drawer
        anchor="right"
        open={!!selectedSubscription}
        onClose={() => {
          restoreFocus(null);
          setSelectedSubscription(null);
        }}
        closeAfterTransition={false}
        slotProps={{
          paper: {
            sx: {
              width: { xs: '100%', sm: 440 },
              p: 2.5,
              pt: 'calc(16px + var(--safe-area-inset-top))',
              pb: 'calc(16px + var(--safe-area-inset-bottom))',
            },
          },
        }}
      >
        {selectedSubscription && (
          <Stack spacing={2} tabIndex={-1} autoFocus>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 650, letterSpacing: '-0.02em' }}>
                {selectedSubscription.payee}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Typical {formatEur(selectedSubscription.typical_amount_cents)} ·{' '}
                {selectedSubscription.charge_count} charges
                {selectedSubscription.last_booking_date
                  ? ` · last ${selectedSubscription.last_booking_date}`
                  : ''}
              </Typography>
            </Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Spend by month
            </Typography>
            <ReactECharts
              option={subscriptionMonthOption}
              style={{ height: 220 }}
              opts={{ renderer: 'svg' }}
            />
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Month</TableCell>
                  <TableCell align="right">Spent</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {[...selectedSubscription.monthly].reverse().map((row) => (
                  <TableRow key={row.month}>
                    <TableCell>{monthLabel(row.month)}</TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {formatEur(row.spend_cents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Stack>
        )}
      </Drawer>

      <Snackbar
        open={!!notification}
        autoHideDuration={5000}
        onClose={() => setNotification(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {notification ? (
          <Alert severity={notification.severity} onClose={() => setNotification(null)} variant="filled">
            {notification.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Container>
  );
};

const ChartCard: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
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
      minWidth: 0,
      overflow: 'hidden',
    }}
  >
    <Typography variant="subtitle1" sx={{ fontWeight: 650, letterSpacing: '-0.015em', mb: 1 }}>
      {title}
    </Typography>
    {children}
  </Box>
);

export default FinancePage;
