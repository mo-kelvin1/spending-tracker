import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root';
import { openDb } from './lib/db';
import './styles.css';

openDb();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
