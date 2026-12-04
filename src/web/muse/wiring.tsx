import type { ReactNode, Ref } from 'react';
import { MuseAssistantPanel } from './assistant-panel';
import { MuseChatFrame } from './chat/chat-frame';
import { MuseEmptyState } from './empty';
import { MuseFeed, MuseIdeas } from './feed';
import { MuseGoalsEmpty } from './goals/goals-empty';
import { MuseLibraryLayout } from './library/library';
import { museRoutes, museView } from './routes';
import { MuseSideChatEmpty } from './side-chat/side-chat-empty';
import { MuseMobileActions } from './toolbar';

export function MuseCenter({
  path,
  chat,
  workspaceMain,
  mobileActionsRef,
}: {
  path: string;
  chat: ReactNode;
  workspaceMain: ReactNode;
  mobileActionsRef?: Ref<HTMLDivElement>;
}) {
  const view = museView(path);

  let routeContent: ReactNode = null;
  if (view === 'feed') routeContent = <MuseFeed cards={[]} />;
  else if (view === 'ideas') routeContent = <MuseIdeas />;
  else if (view === 'goals') routeContent = <MuseGoalsEmpty />;
  else if (view === 'library') routeContent = <MuseLibraryLayout content={null} />;

  const emptyState =
    view === 'empty' && museRoutes[path] ? (
      <MuseEmptyState title={museRoutes[path]} />
    ) : null;

  return (
    <>
      <MuseMobileActions actionsRef={mobileActionsRef} />
      <main id="workspace" className="main-workspace" tabIndex={-1}>
        <div className="chat-route" hidden={view !== 'chat'}>
          <MuseChatFrame stream={chat} />
        </div>
        {workspaceMain}
        {routeContent}
      </main>
      {emptyState}
    </>
  );
}

export function MuseDrawer() {
  return <MuseSideChatEmpty />;
}

export function MusePanel() {
  return <MuseAssistantPanel name="Pi" />;
}
