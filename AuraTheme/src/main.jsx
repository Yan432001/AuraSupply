import '@ant-design/v5-patch-for-react-19';
import './utils/antdPatch.js';
import './utils/telegramPatch.js';
import { Spin } from 'antd';
import { createRoot } from 'react-dom/client';
import { AuraLogoSpinIndicator } from './components/common/AuraSystemLoader';
import './index.css';
import './App.css';
import App from './App.jsx';

// Globally replace default Ant Design 4-dot spinner with Branded Aura System Logo Loader
Spin.setDefaultIndicator(<AuraLogoSpinIndicator />);

// Initialize Telegram WebApp safely if running inside Telegram
if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
  const tg = window.Telegram.WebApp;
  try {
    tg.ready?.();
  } catch {
    // Ignore unsupported Telegram WebApp ready hook
  }
  try {
    tg.expand?.();
  } catch {
    // Ignore unsupported Telegram WebApp expand hook
  }
  try {
    if (typeof tg.isVersionAtLeast === 'function' && tg.isVersionAtLeast('6.2')) {
      tg.enableClosingConfirmation?.();
    }
  } catch {
    // Ignore unsupported closing confirmation API
  }
}

createRoot(document.getElementById('root')).render(
  <App />
)