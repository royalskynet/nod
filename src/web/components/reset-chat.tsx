import { useState } from 'react';
import { RotateCcw } from './icons';
import {
  AlertDialog,
  AlertDialogTrigger,
  Button,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Notice,
} from './ui';
import { Tooltip } from './tooltip';
import { errorMessage } from '../lib/api';

export function ResetChat({ onReset }: { onReset(): Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function reset() {
    setBusy(true);
    setError('');
    try {
      await onReset();
      setOpen(false);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={(value) => !busy && setOpen(value)}>
      <Tooltip content="Reset chat">
        <AlertDialogTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label="重設聊天"
              onClick={() => setError('')}
            />
          }
        >
          <RotateCcw size={16} />
        </AlertDialogTrigger>
      </Tooltip>
      <DialogContent className="delete-plan-dialog">
        <DialogTitle>要重設聊天嗎？</DialogTitle>
        <DialogDescription>
          開始一個空白聊天，並忘記每則記憶筆記和已學會的技能。
          <span>
            正在執行的工作會停止。過去的任務、檔案、已連線帳號、排程和設定會保留。僅限開發模式。
          </span>
        </DialogDescription>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="delete-plan-actions">
          <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button variant="destructive" disabled={busy} onClick={() => void reset()}>
            {busy ? '正在重設…' : '重設聊天'}
          </Button>
        </div>
      </DialogContent>
    </AlertDialog>
  );
}
