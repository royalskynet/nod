import { useRef, useState } from 'react';
import type { VaultImportResult } from '../../shared/contracts';
import { parsePasswordCsv, type ImportedLogin } from '../../shared/password-import';
import { api, errorMessage } from '../lib/api';
import { formatNumber } from '../lib/date-format';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Notice } from './ui';

function logins(count: number) {
  return count === 1 ? '1 login' : `${formatNumber(count)} logins`;
}

export function VaultImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  onImported(): void;
}) {
  const [file, setFile] = useState<{
    name: string;
    logins: ImportedLogin[];
    unreadable: number;
    unusableKeys: number;
  } | null>(null);
  const [unreadable, setUnreadable] = useState(0);
  const [result, setResult] = useState<VaultImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reading = useRef(0);

  function close(next: boolean) {
    if (busy) return;
    if (!next) {
      reading.current++;
      setFile(null);
      setResult(null);
      setUnreadable(0);
      setError('');
    }
    onOpenChange(next);
  }

  async function choose(chosen: File | undefined) {
    const generation = ++reading.current;
    setFile(null);
    setError('');
    if (!chosen) return;
    try {
      const text = await chosen.text();
      if (generation !== reading.current) return;
      setFile({ name: chosen.name, ...parsePasswordCsv(text) });
    } catch (cause) {
      if (generation === reading.current) setError(errorMessage(cause));
    }
  }

  async function submit() {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      setResult(
        await api<VaultImportResult>('/api/vault/import', {
          method: 'POST',
          body: JSON.stringify({ logins: file.logins }),
        }),
      );
      setUnreadable(file.unreadable);
      setFile(null);
      onImported();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="vault-dialog">
        <DialogTitle>匯入密碼</DialogTitle>
        {result ? (
          <>
            <DialogDescription>
              {[
                `已匯入 ${logins(result.imported)}`,
                result.existing ? `${formatNumber(result.existing)} already saved` : '',
                result.skipped + unreadable
                  ? `${formatNumber(result.skipped + unreadable)} skipped`
                  : '',
                result.authenticatorKeys
                  ? `${formatNumber(result.authenticatorKeys)} with authenticator codes`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              . Now delete the exported file. It isn’t encrypted.
            </DialogDescription>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                close(false);
              }}
            >
              <Button type="submit" autoFocus>
                完成
              </Button>
            </form>
          </>
        ) : (
          <>
            <DialogDescription>
              從 Chrome、1Password 或其他密碼管理工具匯出 CSV，並在這裡選擇該檔案。
            </DialogDescription>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <Button asChild variant="outline">
                <label className="vault-import-file">
                  {file ? file.name : '選擇檔案'}
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(event) => void choose(event.target.files?.[0])}
                  />
                </label>
              </Button>
              {file && (
                <p>
                  {[
                    file.logins.length ? logins(file.logins.length) : '此檔案沒有登入資料',
                    file.unreadable ? `${formatNumber(file.unreadable)} can’t be read` : '',
                    file.unusableKeys
                      ? `${formatNumber(file.unusableKeys)} authenticator ${file.unusableKeys === 1 ? 'key' : 'keys'} Nod can’t use`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {error && <Notice>{error}</Notice>}
              <Button type="submit" disabled={!file?.logins.length || busy}>
                匯入
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
