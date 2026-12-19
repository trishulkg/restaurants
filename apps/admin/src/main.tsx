import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RestaurantProvider, retry } from '@trishul/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import './index.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RestaurantProvider><BrowserRouter basename={import.meta.env.BASE_URL}><App /></BrowserRouter></RestaurantProvider>
    </QueryClientProvider>
  </StrictMode>,
);
