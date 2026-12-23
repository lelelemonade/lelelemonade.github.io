import React, { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Outlet, Link, useLocation } from 'react-router-dom';
import {
    AppBar,
    Box,
    Toolbar,
    Typography,
    Button,
    IconButton,
    Drawer,
    List,
    ListItem,
    ListItemText,
    Container,
    Fab,
    Zoom,
    CssBaseline,
    ThemeProvider,
    Theme, ListItemButton
} from '@mui/material';
import { 
  Menu as MenuIcon, 
  Home as HomeIcon, 
  Article as ArticleIcon, 
  Newspaper as NewsIcon, 
  EmojiEmotions as StickerIcon,
  Apps as GalleryIcon,
  AccountBalanceWallet as FinanceIcon,
  Translate as TranslateIcon,
  DarkMode as DarkModeIcon, 
  LightMode as LightModeIcon,
  KeyboardArrowUp as KeyboardArrowUpIcon
} from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import { useTheme } from '../hooks/useTheme';
import { pageTransition } from '../utils/motion';
import { scrollWindowTo } from '../utils/scroll';
import SpeechFailureDialog from '../components/SpeechFailureDialog';
import { tryPasskeyAdminLogin } from '../utils/authService';

const safeBottomFab = {
  position: 'fixed' as const,
  bottom: 'calc(24px + var(--safe-area-inset-bottom))',
  right: 'calc(16px + var(--safe-area-inset-right))',
  zIndex: 1000,
};

interface NavItem {
  name: string;
  path: string;
  icon: React.ReactNode;
  requiresSession?: boolean;
}

const navItems: NavItem[] = [
  { name: 'Home', path: '/', icon: <HomeIcon fontSize="small" /> },
  { name: 'Blog', path: '/blog', icon: <ArticleIcon fontSize="small" /> },
  { name: 'News', path: '/news', icon: <NewsIcon fontSize="small" /> },
  { name: 'Stickers', path: '/stickers', icon: <StickerIcon fontSize="small" /> },
  { name: 'Languages', path: '/languages', icon: <TranslateIcon fontSize="small" /> },
  { name: 'Gallery', path: '/gallery', icon: <GalleryIcon fontSize="small" /> },
  { name: 'Finance', path: '/finance', icon: <FinanceIcon fontSize="small" />, requiresSession: true },
];

const MainLayout: React.FC = () => {
  const { theme, mode, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [scrolled, setScrolled] = useState<boolean>(false);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);
  const [hasAdminSession, setHasAdminSession] = useState<boolean>(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileOpenRef = useRef(false);
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  mobileOpenRef.current = mobileOpen;

  const visibleNavItems = navItems.filter((item) => !item.requiresSession || hasAdminSession);

  useEffect(() => {
    const handleScroll = (): void => {
      setScrolled(window.scrollY > 8);
      setShowScrollTop(window.scrollY > 300);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const probe = async (): Promise<void> => {
      const session = await tryPasskeyAdminLogin({ interactive: false });
      if (!cancelled) setHasAdminSession(!!session);
    };
    void probe();
    const onSession = (): void => {
      void probe();
    };
    window.addEventListener('zhongli-admin-session', onSession);
    window.addEventListener('storage', onSession);
    return () => {
      cancelled = true;
      window.removeEventListener('zhongli-admin-session', onSession);
      window.removeEventListener('storage', onSession);
    };
  }, []);

  const handleBrandClick = async (
    event: React.MouseEvent<HTMLAnchorElement>,
  ): Promise<void> => {
    if (!event.shiftKey || hasAdminSession) return;
    event.preventDefault();
    const session = await tryPasskeyAdminLogin({ interactive: true });
    setHasAdminSession(!!session);
    if (session) {
      window.dispatchEvent(new Event('zhongli-admin-session'));
    }
  };

  /**
   * MUI's FocusTrap will yank focus back into Drawer-paper unless enforce is off.
   * Move focus to the opener synchronously, then close so aria-hidden never wraps
   * a focused descendant.
   */
  const closeMobileDrawer = (): void => {
    flushSync(() => {
      menuButtonRef.current?.focus({ preventScroll: true });
    });
    setMobileOpen(false);
  };

  const openMobileDrawer = (): void => {
    // Opening: blur the hamburger so it is not focused under #root[aria-hidden].
    menuButtonRef.current?.blur();
    setMobileOpen(true);
  };

  const handleDrawerToggle = (): void => {
    if (mobileOpen) {
      closeMobileDrawer();
    } else {
      openMobileDrawer();
    }
  };

  // Close after client navigations (drawer links).
  useEffect(() => {
    if (!mobileOpenRef.current) return;
    closeMobileDrawer();
    // closeMobileDrawer is stable enough for pathname-only closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // With disableAutoFocus, land focus on the first nav link when the drawer opens.
  useEffect(() => {
    if (!mobileOpen) return;
    const firstLink = document.querySelector<HTMLElement>(
      '.MuiDrawer-root a.MuiListItemButton-root',
    );
    firstLink?.focus({ preventScroll: true });
  }, [mobileOpen]);

  const scrollToTop = (): void => {
    if (prefersReducedMotion) {
      scrollWindowTo(0);
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const drawer = (
    <Box sx={{ textAlign: 'left', pt: 1 }}>
      <Typography
        variant="h6"
        component="p"
        sx={{
          px: 2.5,
          py: 2,
          fontWeight: 700,
          letterSpacing: '-0.02em',
        }}
      >
        ZhongLi Shen
      </Typography>
      <List sx={{ px: 1 }}>
        {visibleNavItems.map((item) => (
            <ListItem disablePadding key={item.name} sx={{ mb: 0.5 }}>
                <ListItemButton
                    component={Link}
                    to={item.path}
                    selected={location.pathname === item.path}
                    sx={{
                        color: 'text.primary',
                        borderRadius: 2.5,
                        mx: 0.5,
                        '&.Mui-selected': {
                            backgroundColor: 'action.selected',
                            color: 'primary.main',
                            fontWeight: 600,
                        }
                    }}
                >
                    <Box sx={{ mr: 1.5, display: 'flex', opacity: 0.7 }}>{item.icon}</Box>
                    <ListItemText
                      primary={item.name}
                      slotProps={{
                        primary: {
                          sx: { fontWeight: location.pathname === item.path ? 600 : 500 },
                        },
                      }}
                    />
                </ListItemButton>
            </ListItem>
        ))}
      </List>
    </Box>
  );

  const isDark = mode === 'dark';

  return (
    <ThemeProvider theme={theme as Theme}>
      <CssBaseline />
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100dvh',
          // clip (not hidden): clips sideways overflow without forcing
          // overflow-y to auto, so window/document vertical scroll still works.
          overflowX: 'clip',
          maxWidth: '100%',
        }}
      >
        <AppBar 
          position="sticky" 
          sx={{
            top: 0,
            backgroundColor: scrolled
              ? (isDark ? 'rgba(28, 28, 30, 0.72)' : 'rgba(255, 255, 255, 0.72)')
              : (isDark ? 'rgba(0, 0, 0, 0.4)' : 'rgba(245, 245, 247, 0.65)'),
            boxShadow: 'none',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            borderBottom: scrolled
              ? `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}`
              : '1px solid transparent',
            transition: 'background-color 200ms ease, border-color 200ms ease',
            color: 'text.primary',
            pt: 'var(--safe-area-inset-top)',
            '@media (prefers-reduced-transparency: reduce)': {
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
              backgroundColor: isDark ? '#1c1c1e' : '#ffffff',
            },
          }}
          elevation={0}
        >
          <Toolbar sx={{ minHeight: { xs: 56, md: 64 }, touchAction: 'manipulation' }}>
            <IconButton
              ref={menuButtonRef}
              color="inherit"
              aria-label="open drawer"
              edge="start"
              onClick={handleDrawerToggle}
              sx={{ mr: 1, display: { md: 'none' }, touchAction: 'manipulation' }}
            >
              <MenuIcon />
            </IconButton>
            <Typography
              variant="h6"
              component={Link}
              to="/"
              onClick={handleBrandClick}
              title="Shift+click to unlock admin"
              sx={{
                flexGrow: 1,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: 'text.primary',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                fontSize: { xs: '1.05rem', md: '1.15rem' },
              }}
            >
              ZhongLi Shen
            </Typography>
            
            <Box sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 0.25 }}>
              {visibleNavItems.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <Button
                    key={item.name}
                    component={Link}
                    to={item.path}
                    sx={{ 
                      color: active ? 'primary.main' : 'text.primary',
                      px: 1.75,
                      minWidth: 0,
                      fontWeight: active ? 600 : 500,
                      opacity: active ? 1 : 0.72,
                      position: 'relative',
                      '&:hover': {
                        opacity: 1,
                        backgroundColor: 'transparent',
                      },
                      '&::after': {
                        content: '""',
                        position: 'absolute',
                        width: '40%',
                        height: '2px',
                        bottom: 6,
                        left: '30%',
                        borderRadius: 1,
                        backgroundColor: 'primary.main',
                        transform: active ? 'scaleX(1)' : 'scaleX(0)',
                        transformOrigin: 'center',
                        transition: 'transform 200ms cubic-bezier(0.23, 1, 0.32, 1)',
                      },
                      '@media (hover: hover) and (pointer: fine)': {
                        '&:hover::after': {
                          transform: 'scaleX(1)',
                        },
                      },
                    }}
                  >
                    {item.name}
                  </Button>
                );
              })}
            </Box>
            <IconButton
              color="inherit"
              onClick={toggleTheme}
              aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              sx={{ ml: 0.5, opacity: 0.7, '&:hover': { opacity: 1 } }}
            >
              {mode === 'dark' ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
            </IconButton>
          </Toolbar>
        </AppBar>
        <Box component="nav">
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={closeMobileDrawer}
            closeAfterTransition={false}
            disableAutoFocus
            disableEnforceFocus
            disableRestoreFocus
            transitionDuration={0}
            sx={{
              display: { xs: 'block', md: 'none' },
              '& .MuiDrawer-paper': {
                boxSizing: 'border-box',
                width: 280,
                pt: 'var(--safe-area-inset-top)',
                pb: 'var(--safe-area-inset-bottom)',
                backgroundColor: isDark ? 'rgba(28, 28, 30, 0.92)' : 'rgba(255, 255, 255, 0.92)',
                backdropFilter: 'blur(24px) saturate(180%)',
                WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                '@media (prefers-reduced-transparency: reduce)': {
                  backdropFilter: 'none',
                  WebkitBackdropFilter: 'none',
                  backgroundColor: isDark ? '#1c1c1e' : '#ffffff',
                },
              },
            }}
          >
            {drawer}
          </Drawer>
        </Box>
        <Box 
          component="main" 
          sx={{ 
            flexGrow: 1,
            py: { xs: 2.5, md: 5 },
            px: { xs: 2, md: 4 },
            pb: {
              xs: 'calc(20px + var(--safe-area-inset-bottom))',
              md: 5,
            },
            minWidth: 0,
            overflowX: 'clip',
          }}
        >
          <Container maxWidth="lg" disableGutters sx={{ px: { xs: 0, sm: 0 } }}>
            <motion.div
              key={location.pathname}
              initial={prefersReducedMotion ? false : pageTransition.initial}
              animate={pageTransition.animate}
              exit={prefersReducedMotion ? undefined : pageTransition.exit}
              transition={prefersReducedMotion ? { duration: 0.15 } : pageTransition.transition}
            >
              <Outlet />
            </motion.div>
          </Container>
        </Box>
        <Box
          component="footer"
          sx={{
            py: 4,
            px: 2,
            pb: 'calc(32px + var(--safe-area-inset-bottom))',
            mt: 'auto',
            backgroundColor: 'transparent',
            borderTop: 1,
            borderColor: 'divider',
          }}
        >
          <Container maxWidth="lg">
            <Typography
              variant="body2"
              color="text.secondary"
              align="center"
              sx={{ letterSpacing: '-0.01em' }}
            >
              © {new Date().getFullYear()} ZhongLi Shen. All rights reserved.
            </Typography>
          </Container>
        </Box>
        <SpeechFailureDialog />
        <Zoom in={showScrollTop}>
          <Box role="presentation" sx={safeBottomFab}>
            <Fab
              color="primary"
              size="medium"
              aria-label="scroll back to top"
              onClick={scrollToTop}
              sx={{
                width: 44,
                height: 44,
                touchAction: 'manipulation',
              }}
            >
              <KeyboardArrowUpIcon />
            </Fab>
          </Box>
        </Zoom>
      </Box>
    </ThemeProvider>
  );
};

export default MainLayout;
