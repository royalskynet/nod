import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { ChannelLinkStatus, ChannelSetupSummary } from '../../shared/contracts';
import { api, errorMessage } from '../lib/api';
import { Check, LoaderCircle } from './icons';
import { Button, Checkbox, Notice } from './ui';

export type WhatsAppSetupStep = 'start' | 'link' | 'linked' | 'hello' | 'done' | 'reconnect';

const linking = { title: '連結 WhatsApp', description: 'Step 1 of 2 · Link your WhatsApp' };
const linked = {
  title: 'WhatsApp is linked',
  description: '保持 Nod 執行以接收訊息。',
};
export const whatsappSetupHeading: Record<
  WhatsAppSetupStep,
  { title: string; description: string }
> = {
  start: linking,
  link: linking,
  linked: linking,
  hello: { title: 'WhatsApp is linked', description: 'Step 2 of 2 · Say hi to Nod' },
  done: linked,
  reconnect: { title: 'WhatsApp', description: '保持 Nod 執行以接收訊息。' },
};

function Viewfinder({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <div className="whatsapp-viewfinder" data-done={done || undefined}>
      <i data-corner="top-left" aria-hidden="true" />
      <i data-corner="top-right" aria-hidden="true" />
      <i data-corner="bottom-left" aria-hidden="true" />
      <i data-corner="bottom-right" aria-hidden="true" />
      <div className="whatsapp-viewfinder-code">
        {done ? (
          <span className="whatsapp-viewfinder-check">
            <Check size={40} aria-hidden="true" />
          </span>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function Waiting({ children }: { children: ReactNode }) {
  return (
    <p className="whatsapp-pill" role="status">
      <LoaderCircle className="whatsapp-spinner" size={16} aria-hidden="true" />
      {children}
    </p>
  );
}

export function WhatsAppSetup({
  setup,
  busy,
  ready,
  error,
  onSave,
  onRefresh,
  onCloud,
  onDone,
  onDisconnect,
  onPhone,
  onStep,
  lastMessageAt,
}: {
  setup?: ChannelSetupSummary;
  busy: boolean;
  ready: boolean;
  error: string;
  onSave(input: { mode: 'linked'; policyConfirmed: true }): Promise<boolean>;
  onRefresh(): Promise<unknown>;
  onCloud?(): void;
  onDone(): void;
  onDisconnect?(): void;
  onPhone?(): Promise<string | null>;
  onStep?(step: WhatsAppSetupStep): void;
  lastMessageAt?: string | null;
}) {
  const [policy, setPolicy] = useState(false);
  const [phoneUrl, setPhoneUrl] = useState<string | null>(null);
  const [link, setLink] = useState<ChannelLinkStatus>();
  const [failure, setFailure] = useState('');
  const [restarting, setRestarting] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [justLinked, setJustLinked] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [sawPairing, setSawPairing] = useState(false);
  const currentLink = useRef<ChannelLinkStatus | undefined>(undefined);
  const visible = useRef(false);
  const restartPending = useRef(false);
  const revision = useRef(0);
  const sawCode = useRef(false);
  const saved = Boolean(setup?.enabled && setup.mode === 'linked');
  async function cancel(link?: ChannelLinkStatus) {
    if (setup?.managed) return;
    if (!link?.pairingId || link.state === 'connected') return;
    await api('/api/channel-settings/whatsapp/pairing', {
      method: 'DELETE',
      body: JSON.stringify({ pairingId: link.pairingId }),
    })
      .then(() => onRefresh())
      .catch(() => {});
  }
  useEffect(() => {
    if (!saved) return;
    visible.current = true;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const version = revision.current;
      try {
        if (restartPending.current) return;
        const next = await api<ChannelLinkStatus>('/api/channel-settings/whatsapp/pairing', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
          cache: 'no-store',
        });
        if (controller.signal.aborted || restartPending.current || version !== revision.current)
          return;
        setLink(next);
        setFailure('');
        if (next.state === 'connected' && currentLink.current?.state !== 'connected')
          void onRefresh();
        currentLink.current = next;
      } catch (cause) {
        if (!controller.signal.aborted && !restartPending.current && version === revision.current) {
          setLink((current) => (current ? { ...current, qr: undefined } : current));
          setFailure(errorMessage(cause));
        }
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 2000);
      }
    }
    void poll();
    return () => {
      visible.current = false;
      controller.abort();
      clearTimeout(timer);
      void cancel(currentLink.current);
    };
  }, [saved]);

  const state = link?.state ?? setup?.connectionState ?? 'connecting';
  const hasAccount = state === 'connected' || Boolean(link?.accountHandle || setup?.accountHandle);
  const canRestart = state === 'failed' || state === 'expired' || state === 'logged_out' || stuck;

  useEffect(() => {
    setStuck(false);
    if (state === 'awaiting_scan') sawCode.current = true;
    if (state === 'connected' && sawCode.current) {
      sawCode.current = false;
      setJustLinked(true);
    }
    if (state !== 'disconnected') return;
    const timer = setTimeout(() => setStuck(true), 20_000);
    return () => clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (!justLinked) return;
    const timer = setTimeout(() => setJustLinked(false), 1500);
    return () => clearTimeout(timer);
  }, [justLinked]);

  useEffect(() => {
    const expiresAt = link?.expiresAt;
    if (!link?.qr || !expiresAt) return;
    const timer = setTimeout(
      () => {
        setLink((current) =>
          current?.expiresAt === expiresAt ? { ...current, qr: undefined } : current,
        );
      },
      Math.max(0, Date.parse(expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [link?.qr, link?.expiresAt]);

  const waitingPhone = Boolean(
    setup?.pairingExpiresAt && Date.parse(setup.pairingExpiresAt) > Date.now(),
  );
  useEffect(() => {
    if (pairing && waitingPhone) setSawPairing(true);
  }, [pairing, waitingPhone]);
  const paired = pairing && sawPairing && !setup?.pairingExpiresAt;
  const pairingExpired = pairing && sawPairing && !waitingPhone && !paired;

  const step: WhatsAppSetupStep = !saved
    ? 'start'
    : justLinked
      ? 'linked'
      : state === 'connected'
        ? (lastMessageAt &&
            (!link?.linkedAt || Date.parse(lastMessageAt) >= Date.parse(link.linkedAt))) ||
          paired
          ? 'done'
          : 'hello'
        : hasAccount
          ? 'reconnect'
          : 'link';
  useLayoutEffect(() => onStep?.(step), [step]);

  async function restart() {
    const pairingId = currentLink.current?.pairingId;
    if (busy || restartPending.current || !pairingId) return;
    restartPending.current = true;
    revision.current++;
    setRestarting(true);
    setLink((current) => (current ? { ...current, qr: undefined } : current));
    try {
      const next = await api<ChannelLinkStatus>('/api/channel-settings/whatsapp/pairing', {
        method: 'POST',
        body: JSON.stringify({ pairingId }),
      });
      currentLink.current = next;
      if (!visible.current) {
        await cancel(next);
        return;
      }
      setLink(next);
      setFailure('');
      await onRefresh();
    } catch (cause) {
      if (visible.current) setFailure(errorMessage(cause));
    } finally {
      restartPending.current = false;
      if (visible.current) setRestarting(false);
    }
  }

  const accountName = link?.accountName || setup?.accountName || 'your WhatsApp account';
  const accountHandle = link?.accountHandle || setup?.accountHandle;
  const linkedNumber = accountHandle?.replace(/^\+/, '');
  const chatUrl =
    linkedNumber && /^\d{7,15}$/.test(linkedNumber) ? `https://wa.me/${linkedNumber}` : undefined;
  async function pairPhone() {
    if (!onPhone) return;
    setPairing(true);
    setSawPairing(false);
    setPhoneUrl(await onPhone());
  }
  const qr = link?.qr && link.expiresAt && Date.parse(link.expiresAt) > Date.now() ? link.qr : '';
  const rescan = Boolean(qr && state === 'awaiting_scan' && link?.rescan);
  const problem = canRestart
    ? (link?.error ??
      (state === 'expired'
        ? 'QR Code 設定已過期。重新開始以取得新代碼。'
        : state === 'logged_out'
          ? 'WhatsApp signed out this device. Link the account again.'
          : 'WhatsApp could not connect. Check your connection, then try again.'))
    : '';
  const startAgain = canRestart && (
    <Button
      type="button"
      onClick={() => void restart()}
      disabled={busy || restarting || !link?.pairingId}
    >
      {restarting ? '正在準備連線…' : '重新開始'}
    </Button>
  );
  const footer = (
    <div className="whatsapp-setup-footer">
      <span>
        {step === 'done' && (
          <>
            Nod 的號碼
            <br />
            <strong>{accountHandle}</strong> · {accountName}
          </>
        )}
      </span>
      {onDisconnect && (
        <Button type="button" variant="ghost" disabled={busy || restarting} onClick={onDisconnect}>
          中斷連線
        </Button>
      )}
      <Button type="button" onClick={onDone}>
        完成
      </Button>
    </div>
  );

  return (
    <div className="channel-wizard-step whatsapp-setup" data-analytics-private>
      {(error || failure) && <Notice>{error || failure}</Notice>}
      {step === 'start' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (policy) void onSave({ mode: 'linked', policyConfirmed: true });
          }}
        >
          <p>
            <strong>運作方式。</strong> Nod 會以 WhatsApp Web 的方式連結你的 WhatsApp。接著你可以在 <strong>傳訊息給自己</strong>, the chat with your own number.
          </p>
          <p>
            <strong>知道了。</strong> Nod 在那裡回覆時，你的手機不會通知你。如果想收到通知，請改為連結第二個號碼。
          </p>
          <label className="channel-policy whatsapp-consent">
            <Checkbox
              checked={policy}
              required
              disabled={busy}
              onChange={(event) => setPolicy(event.target.checked)}
            />
            <span>
              WhatsApp doesn’t officially support this kind of link, so there’s a small risk your
              account gets restricted. I accept this and the{' '}
              <a
                href="https://www.whatsapp.com/legal/terms-of-service"
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp terms
              </a>
              .
            </span>
          </label>
          <div className="channel-wizard-actions">
            <Button type="submit" disabled={busy || !ready || !policy}>
              {busy ? '正在準備連線…' : '顯示 QR Code'}
            </Button>
          </div>
          {onCloud && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onCloud}>
              改用 Meta Cloud API
            </Button>
          )}
        </form>
      ) : step === 'link' || step === 'linked' ? (
        <>
          <ol className="whatsapp-link-steps" data-done={step === 'linked' || undefined}>
            <li>
              <span className="whatsapp-step-marker">
                {step === 'linked' ? <Check size={14} aria-hidden="true" /> : 1}
              </span>
              <span>在手機上開啟 WhatsApp。</span>
            </li>
            <li>
              <span className="whatsapp-step-marker">
                {step === 'linked' ? <Check size={14} aria-hidden="true" /> : 2}
              </span>
              <div>
                前往 <strong>已連結的裝置</strong>.
                <dl className="whatsapp-paths">
                  <dt>iPhone</dt>
                  <dd>Settings → Linked Devices</dd>
                  <dt>Android</dt>
                  <dd>Three-dot menu → Linked devices</dd>
                </dl>
              </div>
            </li>
            <li>
              <span className="whatsapp-step-marker">
                {step === 'linked' ? <Check size={14} aria-hidden="true" /> : 3}
              </span>
              <span>
                點按 <strong>連結裝置</strong> and scan this code.
              </span>
            </li>
          </ol>
          <section
            className="whatsapp-panel"
            data-done={step === 'linked' || undefined}
            data-attention={rescan || undefined}
          >
            <Viewfinder done={step === 'linked'}>
              {qr && state === 'awaiting_scan' ? (
                <QRCodeSVG
                  className="whatsapp-qr"
                  value={qr}
                  size={128}
                  marginSize={0}
                  level="M"
                  title="將 WhatsApp 連結到 Nod"
                />
              ) : (
                <LoaderCircle className="whatsapp-spinner" size={28} aria-hidden="true" />
              )}
            </Viewfinder>
            {step === 'linked' ? (
              <p className="whatsapp-pill" role="status">
                連結為 {accountName}
              </p>
            ) : problem ? (
              <p className="whatsapp-pill" role="status">
                {problem}
              </p>
            ) : rescan ? (
              <p className="whatsapp-pill" role="status" data-attention>
                WhatsApp asked to scan again. Scan this new code.
              </p>
            ) : (
              <Waiting>
                {qr && state === 'awaiting_scan'
                  ? '正在等待你掃描…'
                  : sawCode.current
                    ? '正在連結你的 WhatsApp…'
                    : '正在連線到 WhatsApp…'}
              </Waiting>
            )}
          </section>
          {step === 'linked' ? (
            <p className="whatsapp-setup-hint">前往第 2 步…</p>
          ) : startAgain ? (
            <div className="channel-wizard-actions">{startAgain}</div>
          ) : (
            link?.pairingId && (
              <p className="whatsapp-setup-hint">關閉此視窗會取消設定。</p>
            )
          )}
        </>
      ) : step === 'hello' || step === 'done' ? (
        <>
          {step === 'hello' && (
            <div className="whatsapp-number">
              <span>
                <strong>Nod 的號碼：</strong> {accountHandle} · {accountName}
              </span>
              {onPhone && !pairing && (
                <span>
                  不是你自己的號碼嗎？{' '}
                  <button type="button" disabled={busy} onClick={() => void pairPhone()}>
                    配對你的手機
                  </button>
                </span>
              )}
            </div>
          )}
          <section className="whatsapp-panel" data-done={step === 'done' || undefined}>
            <h3>
              {step === 'hello'
                ? pairing
                  ? '配對你的手機'
                  : '現在向 Nod 打招呼'
                : paired
                  ? '你的手機已配對'
                  : 'Nod 已收到你的訊息'}
            </h3>
            <Viewfinder done={step === 'done'}>
              {(pairing ? phoneUrl : chatUrl) ? (
                <QRCodeSVG
                  className="whatsapp-qr"
                  value={(pairing ? phoneUrl : chatUrl)!}
                  size={128}
                  marginSize={0}
                  level="H"
                  title={pairing ? '將手機與 Nod 配對' : '在 WhatsApp 開啟你與 Nod 的聊天'}
                  imageSettings={{ src: '/favicon.svg', height: 32, width: 32, excavate: true }}
                />
              ) : (
                <LoaderCircle className="whatsapp-spinner" size={28} aria-hidden="true" />
              )}
            </Viewfinder>
            {step === 'done' ? (
              paired ? (
                <p>
                  Nod 的回覆來源 <strong>{accountHandle}</strong>, so you get notifications like
                  any other chat.
                </p>
              ) : (
                <p>
                  你都設定好了。繼續在 <strong>傳訊息給自己</strong>.
                </p>
              )
            ) : (
              <>
                <ol className="whatsapp-hello-steps">
                  <li>
                    <span>1</span>使用相機掃描
                  </li>
                  <li>
                    <span>2</span>
                    {pairing ? '傳送代碼' : '開啟 WhatsApp'}
                  </li>
                  <li>
                    <span>3</span>
                    {pairing ? '與 Nod 聊天' : 'Send “hi”'}
                  </li>
                </ol>
                {pairingExpired ? (
                  <p className="whatsapp-pill" role="status">
                    代碼已過期
                  </p>
                ) : (
                  <Waiting>
                    {pairing ? '正在等待你的手機…' : '正在等待你的訊息…'}
                  </Waiting>
                )}
              </>
            )}
          </section>
          {step === 'hello' && pairing ? (
            <p className="whatsapp-setup-hint">
              用你要用來聊天的手機掃描。這組代碼在 15 分鐘內有效。
              <br />
              {pairingExpired && (
                <>
                  <button type="button" disabled={busy} onClick={() => void pairPhone()}>
                    取得新代碼
                  </button>
                  {' · '}
                </>
              )}
              <button type="button" onClick={() => setPairing(false)}>
                要使用自己的號碼嗎？返回
              </button>
            </p>
          ) : (
            chatUrl &&
            (step === 'done' ? (
              <a className="whatsapp-setup-link" href={chatUrl} target="_blank" rel="noreferrer">
                在電腦上開啟 WhatsApp
              </a>
            ) : (
              <p className="whatsapp-setup-hint">
                你也可以在 <strong>傳訊息給自己</strong>
                <br />
                on your phone or{' '}
                <a href={chatUrl} target="_blank" rel="noreferrer">
                  open WhatsApp on your computer
                </a>
                .
              </p>
            ))
          )}
          {step === 'done' &&
            !paired &&
            (phoneUrl && waitingPhone ? (
              <div className="whatsapp-setup-phone">
                <div className="whatsapp-setup-qr">
                  <QRCodeSVG
                    value={phoneUrl}
                    size={152}
                    marginSize={4}
                    level="M"
                    title="在另一支手機上開啟 WhatsApp"
                  />
                </div>
                <p>
                  用你的另一支手機掃描，並傳送隨之開啟的訊息。這組代碼在 15 分鐘內有效。
                </p>
              </div>
            ) : (
              <>
                {setup?.pairedUser && <p>也來自 {setup.pairedUser}.</p>}
                {onPhone && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={async () => setPhoneUrl(await onPhone())}
                  >
                    用另一支手機發訊
                  </Button>
                )}
              </>
            ))}
          {footer}
        </>
      ) : (
        <>
          <div className="whatsapp-connected-identity">
            <strong>{accountName}</strong>
            {accountHandle && <span>{accountHandle}</span>}
          </div>
          {problem ? (
            <Notice>{problem}</Notice>
          ) : (
            <Waiting>
              {state === 'disconnected'
                ? (link?.error ?? 'WhatsApp is disconnected. Nod is trying to connect again.')
                : '正在連線到 WhatsApp…'}
            </Waiting>
          )}
          <div className="channel-wizard-actions">
            {onDisconnect && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy || restarting}
                onClick={onDisconnect}
              >
                中斷連線
              </Button>
            )}
            {startAgain}
          </div>
        </>
      )}
    </div>
  );
}
