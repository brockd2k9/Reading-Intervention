import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { Boot } from './app/Boot';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boot />
  </StrictMode>,
);

// TEMP (stage 2 verification): exposes the engine self-test for automated checks.
(window as unknown as { __rimSelfTest: unknown }).__rimSelfTest = () => import('./lib/importer/selftest').then((m) => m.runEngineSelfTest());
