import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '../styles/theme.css';
import { OverlayStageApp } from './overlay/OverlayStageApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OverlayStageApp />
  </StrictMode>
);
