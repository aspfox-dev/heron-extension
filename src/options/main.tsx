import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../popup/styles.css';
import { Options } from './Options';

const root = document.getElementById('root');
if (root === null) throw new Error('Root element not found');

createRoot(root).render(
  <StrictMode>
    <Options />
  </StrictMode>,
);
