import React from 'react';
import GlobalStyles from '@mui/material/GlobalStyles';
import { StyledEngineProvider } from '@mui/material/styles';

/**
 * Official MUI + Tailwind v4 Vite SPA setup:
 * https://mui.com/material-ui/integrations/tailwindcss/tailwindcss-v4/
 * Emotion styles emit into @layer mui (before utilities).
 */
const MuiCssLayerRoot: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <StyledEngineProvider enableCssLayer>
    <GlobalStyles styles="@layer theme, base, mui, components, utilities;" />
    {children}
  </StyledEngineProvider>
);

export default MuiCssLayerRoot;
