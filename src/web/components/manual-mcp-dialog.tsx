import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link2 } from './icons';
import { api, errorMessage } from '../lib/api';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  Input,
  Notice,
} from './ui';

export function ManualMcpDialog({
  onClose,
  onCreated,
  returnFocus,
}: {
  onClose(): void;
  onCreated(id: string): void;
  returnFocus(): HTMLElement | null;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [auth, setAuth] = useState('oauth');
  const [clientIdRequired, setClientIdRequired] = useState(false);
  const request = useRef<AbortController | null>(null);
  const continuing = useRef(false);
  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const values = new FormData(event.currentTarget);
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError('');
    try {
      const result = await api<{ id: string }>('/api/apps/mcp', {
        method: 'POST',
        body: JSON.stringify({
          ...Object.fromEntries(values),
          ...(auth === 'oauth' && clientIdRequired ? { clientIdRequired: true } : {}),
        }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      continuing.current = true;
      onCreated(result.id);
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent
        className="app-discovery-dialog"
        aria-busy={saving}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!continuing.current) returnFocus()?.focus({ preventScroll: true });
        }}
      >
        <div className="app-discovery-heading">
          <span className="app-discovery-logo">
            <Link2 size={24} aria-hidden="true" />
          </span>
          <div>
            <DialogTitle>連線到 MCP 伺服器</DialogTitle>
            <DialogDescription>新增伺服器即可在 Nod 使用其工具。</DialogDescription>
          </div>
        </div>
        <form onSubmit={(event) => void submit(event)} autoComplete="off">
          <Field label="名稱">
            <Input
              name="name"
              placeholder="我的工作區"
              required
              maxLength={80}
              disabled={saving}
            />
          </Field>
          <Field label="伺服器 URL">
            <Input
              name="endpoint"
              placeholder="https://example.com/mcp"
              required
              maxLength={2048}
              spellCheck={false}
              disabled={saving}
            />
          </Field>
          <Field label="身分驗證">
            <select
              className="input"
              name="auth"
              value={auth}
              onChange={(event) => setAuth(event.target.value)}
              disabled={saving}
            >
              <option value="oauth">透過你的瀏覽器登入</option>
              <option value="bearer">存取權杖</option>
              <option value="x-api-key">API 金鑰</option>
            </select>
          </Field>
          {auth === 'oauth' && (
            <label className="app-discovery-client">
              <Checkbox
                checked={clientIdRequired}
                onChange={(event) => setClientIdRequired(event.target.checked)}
                disabled={saving}
              />
              <span>此伺服器需要客戶端 ID</span>
            </label>
          )}
          {error && <Notice>{error}</Notice>}
          <Button type="submit" disabled={saving}>
            {saving ? '正在檢查伺服器…' : '繼續'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
