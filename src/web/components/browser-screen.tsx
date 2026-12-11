import { useEffect, useRef, useState } from 'react';
import { Maximize2, Monitor } from './icons';
import { Button, Dialog, DialogContent, DialogTitle, Notice } from './ui';
import { post, errorMessage, apiResponse } from '../lib/api';
import { formatTime } from '../lib/date-format';
import type { CurrentBrowser } from '../../shared/contracts';
import { browserErrorMessage } from '../../shared/browser-errors';

export function BrowserScreen({
  data,
  onStopped,
}: {
  data: { currentBrowser?: CurrentBrowser | null } | null;
  onStopped(browserId: string): void;
}) {
  const browserId = data?.currentBrowser?.browserId;
  const activity = useRef(data?.currentBrowser?.lastActivityAt);
  activity.current = data?.currentBrowser?.lastActivityAt;
  const [error, setError] = useState('');
  const [stoppingBrowser, setStoppingBrowser] = useState<string>();
  const [screen, setScreen] = useState('');
  const [screenThread, setScreenThread] = useState<string>();
  const currentScreen = screenThread === browserId ? screen : '';
  const [screenState, setScreenState] = useState('正在等待瀏覽器工作階段。');
  const [updated, setUpdated] = useState<Date | null>(null);
  const [enlarged, setEnlarged] = useState(false);
  const [captureAttempt, setCaptureAttempt] = useState(0);
  const [capturePaused, setCapturePaused] = useState(false);
  const imageUrl = useRef('');
  useEffect(() => {
    if (!currentScreen) setEnlarged(false);
  }, [currentScreen]);
  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    let blockedActivity: string | null = null;
    const controller = new AbortController();
    setScreen('');
    setUpdated(null);
    setCapturePaused(false);
    if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
    imageUrl.current = '';
    setScreenState(browserId ? '正在開啟瀏覽器畫面…' : 'Nod 使用瀏覽器時，瀏覽器會出現。');
    async function frame() {
      if (
        !browserId ||
        document.hidden ||
        (blockedActivity !== null && blockedActivity === (activity.current ?? ''))
      ) {
        if (!stopped) timer = setTimeout(() => void frame(), 1000);
        return;
      }
      blockedActivity = null;
      setCapturePaused(false);
      const requestedActivity = activity.current ?? '';
      try {
        const response = await apiResponse('/api/browser/screen', {
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal,
        });
        if (stopped) return;
        if (!response.ok) {
          setScreen('');
          setUpdated(null);
          if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
          imageUrl.current = '';
          const payload = response.status === 409 ? await response.json().catch(() => null) : null;
          if (stopped) return;
          const message = browserErrorMessage(payload?.code);
          if (message || response.status === 423) {
            blockedActivity = requestedActivity;
            setCapturePaused(Boolean(message));
          }
          setScreenState(
            message
              ? message
              : response.status === 423
                ? ''
                : response.status === 404
                  ? '尚無可用的瀏覽器畫面。'
                  : '瀏覽器畫面暫時無法使用。',
          );
        } else {
          const bytes = await response.blob();
          if (stopped) return;
          const next = URL.createObjectURL(bytes),
            previous = imageUrl.current;
          imageUrl.current = next;
          setScreenThread(browserId);
          setScreen(next);
          setUpdated(new Date(response.headers.get('X-Screen-Captured-At') ?? Date.now()));
          setScreenState('');
          if (previous) URL.revokeObjectURL(previous);
        }
      } catch {
        if (!stopped) {
          setScreen('');
          setUpdated(null);
          if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
          imageUrl.current = '';
          setScreenState('正在重新連線到瀏覽器…');
        }
      } finally {
        if (!stopped) timer = setTimeout(() => void frame(), 1000);
      }
    }
    void frame();
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
      if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
      imageUrl.current = '';
    };
  }, [browserId, captureAttempt]);
  return (
    <>
      {error && <Notice>{error}</Notice>}
      <section className="live-screen">
        <div className="browser-control">
          <div className="browser-control-heading" role="group" aria-label="瀏覽器檢視">
            {screen && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="放大瀏覽器畫面"
                title="放大瀏覽器畫面"
                onClick={() => setEnlarged(true)}
              >
                <Maximize2 size={16} />
              </Button>
            )}
            {capturePaused && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCaptureAttempt((value) => value + 1)}
              >
                重新載入畫面
              </Button>
            )}
            {browserId &&
              data?.currentBrowser?.browserId === browserId &&
              data.currentBrowser.status === 'running' && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={stoppingBrowser === browserId}
                  aria-label="停止 Nod"
                  onClick={() => {
                    const id = browserId;
                    setStoppingBrowser(id);
                    void post('/api/thread/stop', { all: true })
                      .then(() => {
                        setError('');
                        onStopped(id);
                      })
                      .catch((cause) => setError(errorMessage(cause)))
                      .finally(() => setStoppingBrowser(undefined));
                  }}
                >
                  停止
                </Button>
              )}
          </div>
          {currentScreen ? (
            <button
              className="screen-preview"
              aria-label="放大瀏覽器畫面"
              onClick={() => setEnlarged(true)}
            >
              <img src={currentScreen} alt="瀏覽器畫面" draggable={false} />
            </button>
          ) : (
            <div className="screen-empty">
              <Monitor size={24} />
              <p>{screenState}</p>
            </div>
          )}
        </div>
        {updated && (
          <div className="screen-caption">
            已更新 {formatTime(updated, undefined, { seconds: true })}
          </div>
        )}
      </section>

      <Dialog open={enlarged && Boolean(currentScreen)} onOpenChange={setEnlarged}>
        <DialogContent className="screen-dialog">
          <DialogTitle>瀏覽器畫面</DialogTitle>
          <img src={currentScreen} alt="已放大的瀏覽器畫面" />
          <p className="field-hint">
            {updated && `已擷取 ${formatTime(updated, undefined, { seconds: true })}`}
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
