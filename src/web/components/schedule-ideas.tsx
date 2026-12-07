import { useState } from 'react';
import type { Connection } from '../../shared/contracts';
import { integrationServices } from '../../shared/integrations';
import { usePageData } from '../hooks/use-page-data';
import { ServiceLogo } from './service-logo';

type Idea = { title: string; when: string; app?: string };

const ideas: Idea[] = [
  { title: '提醒我規劃本週', when: 'Fridays' },
  { title: '回顧我們本週做過的事', when: 'Fridays' },
  { title: '傳送一份我所在產業的簡短新聞摘要給我', when: 'Weekdays' },
  { title: '追蹤商品價格，降價時告訴我', when: 'Every day' },
  { title: '提醒我寄出請款單', when: 'Every month' },
  { title: '檢查競爭對手的網站有什麼新消息', when: 'Every week' },
  { title: '幫我整理今天的行程', when: 'Weekday mornings', app: 'googlecalendar' },
  { title: '幫我整理明天的會議', when: 'Every evening', app: 'googlecalendar' },
  { title: '顯示我這週的行程和空閒時間', when: 'Mondays', app: 'googlecalendar' },
  { title: '幫我準備下一場會議', when: 'Every hour', app: 'googlecalendar' },
  { title: '列出需要我回覆的電子郵件', when: 'Weekdays', app: 'gmail' },
  { title: '摘要今天的重要電子郵件', when: 'Every evening', app: 'gmail' },
  { title: '摘要提及我的 Slack 討論串', when: 'Every evening', app: 'slack' },
  { title: '提醒我 Notion 中仍未完成的事項', when: 'Fridays', app: 'notion' },
  { title: '總結我的 Linear 議題有哪些異動', when: 'Weekdays', app: 'linear' },
  { title: '列出需要我回覆的 Outlook 電子郵件', when: 'Weekdays', app: 'outlook' },
];
const invitations = ['googlecalendar', 'gmail', 'slack', 'notion', 'linear'];

function shuffled<T>(items: T[]) {
  const list = [...items];
  for (let index = list.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [list[index], list[other]] = [list[other]!, list[index]!];
  }
  return list;
}

export function ScheduleIdeas({ first, onAsk }: { first: boolean; onAsk(text: string): void }) {
  const { data: connections } = usePageData<Connection[]>('/api/apps');
  const { data: personal, loading } = usePageData<{ ideas: Idea[] }>('/api/schedules/ideas');
  const [order] = useState(() => shuffled(ideas));
  const connected = new Set(
    (connections ?? []).filter((item) => item.status === 'connected').map((item) => item.slug),
  );
  const missing = connections && invitations.find((app) => !connected.has(app));
  const invite = missing ? order.find((idea) => idea.app === missing) : undefined;
  const mined = (personal?.ideas ?? [])
    .filter(
      (idea) =>
        (!idea.app || connected.has(idea.app)) &&
        idea.title.toLowerCase() !== invite?.title.toLowerCase(),
    )
    .slice(0, 2);
  const titles = new Set(mined.map((idea) => idea.title.toLowerCase()));
  const fixed = order.filter((idea) => !titles.has(idea.title.toLowerCase()));
  const shown = [
    ...mined,
    ...fixed
      .filter((idea) => !idea.app || connected.has(idea.app))
      .sort((a, b) => Number(Boolean(b.app)) - Number(Boolean(a.app)))
      .slice(0, (invite ? 2 : 3) - mined.length),
    ...(invite ? [invite] : []),
  ];
  if (loading && !personal) return null;
  return (
    <section className="schedule-ideas" aria-labelledby="schedule-ideas-title">
      <h2 id="schedule-ideas-title">
        {first ? '或從想法開始' : '其他排程的想法'}
      </h2>
      <div className="task-cards">
        {shown.map((idea) => {
          const app = idea.app && !connected.has(idea.app) ? idea.app : undefined;
          const name = app ? (integrationServices[app]?.name ?? app) : '';
          return (
            <button
              key={idea.title}
              type="button"
              className="task-card"
              onClick={() =>
                onAsk(
                  `${app ? `幫我連線 ${name} and schedule this` : '幫我建立這個排程'}: ${idea.title}, ${idea.when.toLowerCase()}. Ask me one question at a time for anything you need.`,
                )
              }
            >
              <span className="task-title">{idea.title}</span>
              <span className="task-meta">
                {idea.app && <ServiceLogo slug={idea.app} size={16} />}
                <span>{app ? `${idea.when} · Connect ${name}` : idea.when}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
