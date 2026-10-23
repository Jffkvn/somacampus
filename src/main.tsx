import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles/index.css';
import { finishOpening, OPENING_MAX_MS, startPhoneApp } from '@phone/index';

startPhoneApp();
// Never leave the owl on screen if sign-in is slow to answer.
window.setTimeout(() => finishOpening(), OPENING_MAX_MS);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Failed to find root element');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
