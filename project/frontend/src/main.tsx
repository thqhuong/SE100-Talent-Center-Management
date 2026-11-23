import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { getHarmonyTheme } from './theme/harmonyTheme';
import { ThemeProvider, useTheme } from './theme/ThemeContext';
import './styles/app.css';
import './styles/landing.css';

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function HarmonyRoot() {
  const { resolvedTheme } = useTheme();
  return (
    <ConfigProvider locale={viVN} theme={getHarmonyTheme(resolvedTheme)}>
      <AntApp>
        <QueryClientProvider client={client}>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <App />
          </BrowserRouter>
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <HarmonyRoot />
    </ThemeProvider>
  </StrictMode>,
);
