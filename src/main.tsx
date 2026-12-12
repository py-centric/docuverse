import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { DocuversePublicLanding } from './components/PublicLanding.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AuthGate publicPage={<DocuversePublicLanding />}>
    <App />
  </AuthGate>
);
