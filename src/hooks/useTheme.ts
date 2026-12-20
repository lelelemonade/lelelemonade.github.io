import { useState, useEffect, useMemo } from 'react';
import { createTheme, Theme } from '@mui/material/styles';

type ThemeMode = 'light' | 'dark';

interface UseThemeReturn {
  theme: Theme;
  mode: ThemeMode;
  toggleTheme: () => void;
}

const SYSTEM_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", system-ui, Helvetica, Arial, sans-serif';

export function useTheme(): UseThemeReturn {
  const getSystemPreference = (): ThemeMode => {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  };

  const [mode, setMode] = useState<ThemeMode>(() => {
    const savedMode = localStorage.getItem('theme-mode') as ThemeMode | null;
    return savedMode || getSystemPreference();
  });

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const handleChange = (e: MediaQueryListEvent): void => {
      if (!localStorage.getItem('theme-mode')) {
        setMode(e.matches ? 'dark' : 'light');
      }
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
    } else {
      mediaQuery.addListener(handleChange);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleChange);
      } else {
        mediaQuery.removeListener(handleChange);
      }
    };
  }, []);

  const toggleTheme = (): void => {
    setMode((prevMode) => {
      const newMode = prevMode === 'light' ? 'dark' : 'light';
      localStorage.setItem('theme-mode', newMode);
      return newMode;
    });
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode);
    const themeColor = mode === 'dark' ? '#000000' : '#f5f5f7';
    // Update every theme-color meta (including media-query variants) so Safari /
    // Chrome bars and installed PWAs stay in sync with the in-app toggle.
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', themeColor);
    });
    document.body.style.backgroundColor = themeColor;
  }, [mode]);

  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode,
          primary: {
            main: mode === 'dark' ? '#0a84ff' : '#0071e3',
            light: mode === 'dark' ? '#409cff' : '#2997ff',
            dark: mode === 'dark' ? '#0066cc' : '#0077ed',
            contrastText: '#ffffff',
          },
          secondary: {
            main: mode === 'dark' ? '#64d2ff' : '#5ac8fa',
          },
          background: {
            default: mode === 'dark' ? '#000000' : '#f5f5f7',
            paper: mode === 'dark' ? '#1c1c1e' : '#ffffff',
          },
          text: {
            primary: mode === 'dark' ? '#f5f5f7' : '#1d1d1f',
            secondary: mode === 'dark' ? '#a1a1a6' : '#6e6e73',
          },
          divider: mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)',
          action: {
            hover: mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
            selected: mode === 'dark' ? 'rgba(10, 132, 255, 0.16)' : 'rgba(0, 113, 227, 0.1)',
          },
        },
        shape: {
          borderRadius: 14,
        },
        typography: {
          fontFamily: SYSTEM_FONT,
          fontWeightLight: 300,
          fontWeightRegular: 400,
          fontWeightMedium: 500,
          fontWeightBold: 600,
          h1: {
            fontSize: 'clamp(2.5rem, 5vw, 3.5rem)',
            fontWeight: 700,
            letterSpacing: '-0.025em',
            lineHeight: 1.05,
            fontOpticalSizing: 'auto',
          },
          h2: {
            fontSize: 'clamp(2rem, 4vw, 2.75rem)',
            fontWeight: 700,
            letterSpacing: '-0.022em',
            lineHeight: 1.1,
            fontOpticalSizing: 'auto',
          },
          h3: {
            fontSize: 'clamp(1.5rem, 3vw, 2rem)',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            lineHeight: 1.15,
          },
          h4: {
            fontSize: '1.5rem',
            fontWeight: 600,
            letterSpacing: '-0.016em',
            lineHeight: 1.2,
          },
          h5: {
            fontSize: '1.25rem',
            fontWeight: 600,
            letterSpacing: '-0.014em',
            lineHeight: 1.3,
          },
          h6: {
            fontSize: '1.0625rem',
            fontWeight: 600,
            letterSpacing: '-0.01em',
            lineHeight: 1.35,
          },
          body1: {
            fontSize: '1.0625rem',
            lineHeight: 1.5,
            letterSpacing: '-0.011em',
          },
          body2: {
            fontSize: '0.9375rem',
            lineHeight: 1.47,
            letterSpacing: '-0.008em',
          },
          button: {
            fontWeight: 500,
            letterSpacing: '-0.01em',
            textTransform: 'none' as const,
          },
          caption: {
            fontSize: '0.75rem',
            letterSpacing: '0.01em',
            lineHeight: 1.35,
          },
        },
        components: {
          MuiCssBaseline: {
            styleOverrides: {
              body: {
                scrollbarColor: mode === 'dark' ? '#636366 transparent' : '#c7c7cc transparent',
                '&::-webkit-scrollbar, & *::-webkit-scrollbar': {
                  width: '8px',
                  height: '8px',
                },
                '&::-webkit-scrollbar-thumb, & *::-webkit-scrollbar-thumb': {
                  borderRadius: 8,
                  backgroundColor: mode === 'dark' ? '#636366' : '#c7c7cc',
                  minHeight: 24,
                },
                '&::-webkit-scrollbar-track, & *::-webkit-scrollbar-track': {
                  backgroundColor: 'transparent',
                },
              },
              '@media (prefers-reduced-motion: reduce)': {
                '*, *::before, *::after': {
                  animationDuration: '0.01ms !important',
                  animationIterationCount: '1 !important',
                  transitionDuration: '0.01ms !important',
                  scrollBehavior: 'auto !important',
                },
              },
            },
          },
          MuiCard: {
            defaultProps: {
              elevation: 0,
            },
            styleOverrides: {
              root: {
                borderRadius: 18,
                border: `1px solid ${mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}`,
                backgroundImage: 'none',
                boxShadow:
                  mode === 'dark'
                    ? '0 2px 16px rgba(0, 0, 0, 0.35)'
                    : '0 2px 16px rgba(0, 0, 0, 0.04)',
                transition: 'transform 0.3s cubic-bezier(0.25, 0.1, 0.25, 1), box-shadow 0.3s cubic-bezier(0.25, 0.1, 0.25, 1)',
                '@media (hover: hover)': {
                  '&:hover': {
                    boxShadow:
                      mode === 'dark'
                        ? '0 8px 28px rgba(0, 0, 0, 0.45)'
                        : '0 8px 28px rgba(0, 0, 0, 0.08)',
                  },
                },
              },
            },
          },
          MuiPaper: {
            defaultProps: {
              elevation: 0,
            },
            styleOverrides: {
              root: {
                backgroundImage: 'none',
              },
              rounded: {
                borderRadius: 18,
              },
            },
          },
          MuiButton: {
            styleOverrides: {
              root: {
                borderRadius: 980,
                textTransform: 'none',
                fontWeight: 500,
                padding: '8px 18px',
                transition: 'transform 100ms ease-out, background-color 0.2s ease, box-shadow 0.2s ease',
                '&:active': {
                  transform: 'scale(0.97)',
                },
              },
              contained: {
                boxShadow: 'none',
                '&:hover': {
                  boxShadow: 'none',
                },
              },
              sizeLarge: {
                padding: '12px 24px',
                fontSize: '1.0625rem',
              },
            },
          },
          MuiIconButton: {
            styleOverrides: {
              root: {
                transition: 'transform 100ms ease-out, background-color 0.2s ease',
                '&:active': {
                  transform: 'scale(0.92)',
                },
              },
            },
          },
          MuiChip: {
            styleOverrides: {
              root: {
                borderRadius: 10,
                fontWeight: 500,
                transition: 'transform 100ms ease-out, background-color 0.2s ease',
                '&:active': {
                  transform: 'scale(0.97)',
                },
              },
            },
          },
          MuiFab: {
            styleOverrides: {
              root: {
                boxShadow:
                  mode === 'dark'
                    ? '0 4px 20px rgba(0, 0, 0, 0.5)'
                    : '0 4px 20px rgba(0, 0, 0, 0.12)',
                transition: 'transform 100ms ease-out, box-shadow 0.25s ease',
                '&:active': {
                  transform: 'scale(0.94)',
                },
              },
            },
          },
          MuiAppBar: {
            defaultProps: {
              color: 'transparent',
              elevation: 0,
            },
          },
          MuiDrawer: {
            styleOverrides: {
              paper: {
                backgroundImage: 'none',
                borderRight: `1px solid ${mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}`,
              },
            },
          },
          MuiTextField: {
            styleOverrides: {
              root: {
                '& .MuiOutlinedInput-root': {
                  borderRadius: 12,
                  backgroundColor:
                    mode === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.02)',
                  transition: 'background-color 0.2s ease',
                  '&:hover': {
                    backgroundColor:
                      mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.03)',
                  },
                  '&.Mui-focused': {
                    backgroundColor: mode === 'dark' ? '#1c1c1e' : '#ffffff',
                  },
                },
              },
            },
          },
          MuiPaginationItem: {
            styleOverrides: {
              root: {
                borderRadius: 10,
                fontWeight: 500,
              },
            },
          },
          MuiDivider: {
            styleOverrides: {
              root: {
                borderColor: mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
              },
            },
          },
        },
      }),
    [mode]
  );

  return { theme, mode, toggleTheme };
}
