import { useRef } from 'react';
import { ChevronRight, LoaderCircle } from './icons';
import type { WorkspaceCommand } from '../../shared/contracts';
import type { TrustStep } from '../../shared/trust';
import { usePageData } from '../hooks/use-page-data';
import { Dialog, DialogContent, DialogDescription, DialogTitle, Loading, Notice } from './ui';

type Command = NonNullable<TrustStep['command']>;

function commandStatus(command: Command) {
  if (command.state === 'running') return 'Running';
  if (command.state === 'interrupted') return 'Interrupted';
  if (command.state === 'failed') return 'Failed';
  return command.exitCode === null ? '已完成' : `結束 ${command.exitCode}`;
}

export function WorkspaceCommandLine({ command, onOpen }: { command: Command; onOpen(): void }) {
  return (
    <button
      type="button"
      className="workspace-command-line"
      onClick={onOpen}
      data-state={command.state}
      data-analytics-private
    >
      <code title={command.command}>{command.command}</code>
      <span className="workspace-command-status">
        {command.state === 'running' && (
          <LoaderCircle size={12} className="spin" aria-hidden="true" />
        )}
        {commandStatus(command)}
      </span>
      <ChevronRight size={12} aria-hidden="true" />
    </button>
  );
}

function CommandOutput({ id }: { id: string }) {
  const data = usePageData<{ command: WorkspaceCommand }>(`/api/trust/commands/${id}`);
  if (data.error) return <Notice>{data.error}</Notice>;
  if (!data.data) return <Loading label="輸出載入中…" />;
  const { command } = data.data;
  return (
    <>
      <p
        className="workspace-command-result"
        data-state={command.state}
        data-exit={command.exitCode ?? ''}
      >
        {commandStatus(command)}
        {command.helper && <span>輔助程式</span>}
      </p>
      <pre className="workspace-command-code" tabIndex={0} aria-label="指令">
        <code>{command.command}</code>
      </pre>
      <h3 className="workspace-command-output-title">已儲存的輸出</h3>
      {command.output ? (
        <pre className="workspace-command-output" tabIndex={0}>
          {command.output}
        </pre>
      ) : (
        <p className="workspace-command-empty">
          {command.state === 'running'
            ? '指令結束時會儲存輸出。'
            : '沒有記錄到輸出。'}
        </p>
      )}
    </>
  );
}

export function WorkspaceCommandDialog({ id, onClose }: { id: string; onClose(): void }) {
  const opener = useRef(document.activeElement);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="workspace-command-dialog"
        data-analytics-private
        onCloseAutoFocus={(event) => {
          if (opener.current instanceof HTMLElement && opener.current.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
      >
        <DialogTitle>工作區指令</DialogTitle>
        <DialogDescription>指令會在 Nod 的隔離工作區中執行。</DialogDescription>
        <CommandOutput id={id} />
      </DialogContent>
    </Dialog>
  );
}
