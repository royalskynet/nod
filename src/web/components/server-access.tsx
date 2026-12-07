import { useState, type FormEvent } from 'react';
import { apiResponse, responseError } from '../lib/api';
import { shorten } from '../../shared/text.ts';
import { NodGlyph } from './motion';
import { Button, Field, Input, Notice } from './ui';

export function ServerAccess({ onConnected }: { onConnected(): Promise<boolean> }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !key.trim()) return;
    setBusy(true);
    setError('');
    try {
      const response = await apiResponse('/api/access', {
        method: 'POST',
        redirect: 'error',
        body: JSON.stringify({ key: key.trim() }),
      });
      if (!response.ok) {
        const { message } = await responseError(response);
        setError(
          response.status === 401
            ? '請檢查權杖並再試一次。'
            : `無法連線（HTTP ${response.status}): ${shorten(message, 200)}`,
        );
        return;
      }
      if (!(await onConnected())) throw new Error('The server session could not be opened.');
      setKey('');
    } catch {
      setError('無法連線。請再試一次。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="server-access-page">
      <form
        className="server-access"
        aria-labelledby="server-access-title"
        onSubmit={(event) => void connect(event)}
      >
        <header className="server-access-header">
          <NodGlyph size={72} mode="still" />
          <h1 id="server-access-title">連線到 Nod</h1>
          <p>
            你的助理在這台伺服器上執行。你連線到它的每個瀏覽器和應用程式，都會共享相同的聊天、檔案和已連線應用程式。
          </p>
        </header>
        <Field
          label="驗證權杖"
          hint="On a self-hosted server, find NOD_AUTH_TOKEN in its .env file. For a local source install, use the access link printed when Nod starts."
        >
          <Input
            type="password"
            autoComplete="current-password"
            name="token"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            required
            disabled={busy}
          />
        </Field>
        {error && <Notice>{error}</Notice>}
        <Button type="submit" disabled={busy || !key.trim()}>
          {busy ? '連線中…' : '連線'}
        </Button>
        <p className="server-access-note">
          請保密此權杖。它可完整存取你的助理。{' '}
          <a
            className="ob-link"
            href="https://nod.n8n.io/docs/deploy/self-host/"
            target="_blank"
            rel="noreferrer"
          >
            閱讀自行架設指南
          </a>
        </p>
      </form>
    </main>
  );
}
