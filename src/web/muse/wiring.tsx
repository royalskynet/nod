import type { ReactNode, Ref } from 'react';
import { MuseAssistantPanel } from './assistant-panel';
import { MuseChatFrame } from './chat/chat-frame';
import { MuseEmptyState } from './empty';
import { MuseFeed, MuseIdeas } from './feed';
import type { MuseFeedCard } from './feed/muse-feed';
import { MuseGoalsEmpty } from './goals/goals-empty';
import type { MuseGoalRow } from './goals/goals-empty';
import { MuseLibraryLayout } from './library/library';
import { museRoutes, museView } from './routes';
import { MuseSideChatEmpty } from './side-chat/side-chat-empty';
import './menu/more-sheet.css';
import { MuseMobileActions } from './toolbar';

export function MuseCenter({
  path,
  chat,
  workspaceMain,
  mobileActionsRef,
  feedCards = [],
  goalRows = [],
  libraryCategories,
  libraryControls,
  libraryContent,
}: {
  path: string;
  chat: ReactNode;
  workspaceMain: ReactNode;
  mobileActionsRef?: Ref<HTMLDivElement>;
  feedCards?: MuseFeedCard[];
  goalRows?: MuseGoalRow[];
  libraryCategories?: ReactNode;
  libraryControls?: ReactNode;
  libraryContent?: ReactNode;
}) {
  const view = museView(path);

  let routeContent: ReactNode = null;
  if (view === 'menu') routeContent = null;
  else if (view === 'feed') routeContent = <MuseFeed cards={feedCards} />;
  else if (view === 'ideas') routeContent = <MuseIdeas />;
  else if (view === 'goals') routeContent = <MuseGoalsEmpty rows={goalRows} />;
  else if (view === 'library')
    routeContent = (
      <MuseLibraryLayout
        content={libraryContent ?? null}
        categories={libraryCategories}
        controls={libraryControls}
      />
    );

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
