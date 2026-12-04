import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MuseShell } from '../shell';
import '../../styles.css';
import '../tokens.css';

function measure() {
  const measurements = Array.from(
    document.querySelectorAll<HTMLElement>('[data-testid^="muse-"]'),
  ).map((element) => {
    const testid = element.dataset.testid;
    if (!testid) throw new Error('Measured element is missing data-testid.');
    const rect = element.getBoundingClientRect();
    return {
      testid,
      rect: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      },
      background: getComputedStyle(element).backgroundColor,
    };
  });
  const output = document.getElementById('muse-measure');
  if (!output) throw new Error('Missing #muse-measure.');
  output.textContent = JSON.stringify(measurements);
  document.body.dataset.museMeasured = '1';
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root.');
const root = createRoot(rootElement);
flushSync(() => {
  root.render(
    <MuseShell
      path="/"
      center={<div>Center fixture</div>}
      panel={<div>Panel fixture</div>}
      drawer={<div>Drawer fixture</div>}
    />,
  );
});
measure();
