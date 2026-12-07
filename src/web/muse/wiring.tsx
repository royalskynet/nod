import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { untrustedBlock } from '../../shared/untrusted';
import { MuseAssistantPanel } from './assistant-panel';
import { MuseChatFrame } from './chat/chat-frame';
import { MuseEmptyState } from './empty';
import { MuseFeed } from './feed';
import { MuseFeedPage } from './feed/feed-page';
import { MuseIdeasPage } from './feed/ideas-page';
import type { MuseFeedCard } from './feed/muse-feed';
import { MuseGoalsEmpty } from './goals/goals-empty';
import { MuseGoalsPage } from './goals/goals-page';
import type { MuseGoalRow } from './goals/goals-empty';
import { MuseLibraryLayout } from './library/library';
import { MuseLibraryPage } from './library/library-page';
import { museRoutes, museView } from './routes';
import { MuseSideChatEmpty } from './side-chat/side-chat-empty';
import './menu/more-sheet.css';
import { MuseSearchPage } from './search/search-page';
import { MuseSpacesPage } from './spaces/spaces-page';
import { MuseMobileActions } from './toolbar';

export function museDiscussionPrompt(title: string, cardText: string) {
  return `我們來討論這張動態：《${title}》\n\n${untrustedBlock('Muse card', cardText)}`;
}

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
  const workspaceRef = useRef<HTMLElement>(null);

  useEffect(() => {
    workspaceRef.current?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
  }, [path]);

  let routeContent: ReactNode = null;
  if (view === 'menu') routeContent = null;
  else if (view === 'feed')
    routeContent = feedCards.length ? <MuseFeed cards={feedCards} /> : <MuseFeedPage />;
  else if (view === 'ideas') routeContent = <MuseIdeasPage />;
  else if (view === 'goals')
    routeContent = goalRows.length ? <MuseGoalsEmpty rows={goalRows} /> : <MuseGoalsPage />;
  else if (view === 'search') routeContent = <MuseSearchPage />;
  else if (view === 'spaces') routeContent = <MuseSpacesPage create={false} />;
  else if (view === 'space-new') routeContent = <MuseSpacesPage create />;
  else if (view === 'library')
    routeContent =
      libraryContent || libraryCategories || libraryControls ? (
        <MuseLibraryLayout
          content={libraryContent ?? null}
          categories={libraryCategories}
          controls={libraryControls}
        />
      ) : (
        <MuseLibraryPage />
      );

  const emptyState =
    view === 'empty' && museRoutes[path] ? <MuseEmptyState title={museRoutes[path]} /> : null;

  return (
    <>
      <MuseMobileActions actionsRef={mobileActionsRef} />
      <main ref={workspaceRef} id="workspace" className="main-workspace" tabIndex={-1}>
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
