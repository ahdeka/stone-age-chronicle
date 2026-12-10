import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { devUiCards, devUiFrame, devUiScale } from './dev/stage';
import { UiScaleFrame } from './dev/UiScaleFrame';
import '../assets/fonts/fonts.css';
import './theme/global.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');
// 개발용 ?ui=<배율> (S3-C-2-3): 바깥은 줄인 iframe만, 안쪽(uiframe=1)이 앱. &uicards=1이면 안쪽에서 카드 판만 100%로
const uiScale = devUiScale();
if (uiScale && devUiFrame() && devUiCards()) {
  document.documentElement.dataset.uicards = '';
  document.documentElement.style.setProperty('--uicards', String(1 / uiScale));
}
createRoot(root).render(<StrictMode>{uiScale && !devUiFrame() ? <UiScaleFrame scale={uiScale} /> : <App />}</StrictMode>);
