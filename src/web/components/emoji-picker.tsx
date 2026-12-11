import { Tooltip } from './tooltip';
import { lazy, Suspense, useEffect, useRef, useSyncExternalStore } from 'react';
import { Toggle } from '@base-ui/react/toggle';
import { Toolbar } from '@base-ui/react/toolbar';
import { Flag, Gamepad2, Heart, Leaf, Lightbulb, Plane, Plus, Smile, Utensils } from './icons';
import { reactionEmoji } from '../../shared/emoji';
import { reactionName } from '../lib/reactions';
import { Loading } from './ui';
import { currentTheme, subscribeTheme } from '../lib/theme';

const commonReactions = ['👍', '❤️', '😂', '🎉', '😮', '🙏'];

export const EmojiCatalog = lazy(async () => {
  const { default: Picker, Categories, EmojiStyle, Theme } = await import('emoji-picker-react');
  const EmojiPicker = (Picker as typeof Picker & { default?: typeof Picker }).default ?? Picker;
  const categoryIcons = {
    [Categories.SMILEYS_PEOPLE]: <Smile size={18} aria-hidden="true" />,
    [Categories.ANIMALS_NATURE]: <Leaf size={18} aria-hidden="true" />,
    [Categories.FOOD_DRINK]: <Utensils size={18} aria-hidden="true" />,
    [Categories.TRAVEL_PLACES]: <Plane size={18} aria-hidden="true" />,
    [Categories.ACTIVITIES]: <Gamepad2 size={18} aria-hidden="true" />,
    [Categories.OBJECTS]: <Lightbulb size={18} aria-hidden="true" />,
    [Categories.SYMBOLS]: <Heart size={18} aria-hidden="true" />,
    [Categories.FLAGS]: <Flag size={18} aria-hidden="true" />,
  };
  return {
    default: function Catalog({
      onSelect,
      autoFocus = true,
      skinTones = true,
    }: {
      onSelect(emoji: string, name: string): void;
      autoFocus?: boolean;
      skinTones?: boolean;
    }) {
      const theme = useSyncExternalStore(subscribeTheme, currentTheme, () => 'light');
      return (
        <EmojiPicker
          emojiStyle={EmojiStyle.NATIVE}
          theme={theme === 'dark' ? Theme.DARK : Theme.LIGHT}
          width="100%"
          height="100%"
          categoryIcons={categoryIcons}
          autoFocusSearch={autoFocus}
          skinTonesDisabled={!skinTones}
          searchPlaceholder="Search emoji"
          previewConfig={{ showPreview: false }}
          categories={[
            { category: Categories.SMILEYS_PEOPLE, name: '笑臉與人物' },
            { category: Categories.ANIMALS_NATURE, name: '動物與自然' },
            { category: Categories.FOOD_DRINK, name: '食物與飲料' },
            { category: Categories.TRAVEL_PLACES, name: '旅行和地點' },
            { category: Categories.ACTIVITIES, name: '活動' },
            { category: Categories.OBJECTS, name: '物品' },
            { category: Categories.SYMBOLS, name: '符號' },
            { category: Categories.FLAGS, name: '旗幟' },
          ]}
          onEmojiClick={(selection) => {
            if (!selection.isCustom)
              onSelect(selection.emoji, selection.names.at(-1) ?? selection.emoji);
          }}
        />
      );
    },
  };
});

export default function ReactionPicker({
  expanded,
  keyboard,
  selected,
  onExpand,
  onSelect,
}: {
  expanded: boolean;
  keyboard: boolean;
  selected: string | null;
  onExpand(): void;
  onSelect(emoji: string, name: string): void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (expanded) return;
    const frame = requestAnimationFrame(() =>
      (
        strip.current?.querySelector<HTMLButtonElement>('[data-pressed]') ??
        strip.current?.querySelector<HTMLButtonElement>('button')
      )?.focus({ preventScroll: true, focusVisible: keyboard }),
    );
    return () => cancelAnimationFrame(frame);
  }, [expanded, keyboard]);
  if (expanded)
    return (
      <Suspense fallback={<Loading label="表情符號載入中…" />}>
        <EmojiCatalog onSelect={onSelect} />
      </Suspense>
    );
  return (
    <Toolbar.Root className="chat-reaction-strip" aria-label="快速表情回應" ref={strip}>
      {commonReactions.map((emoji) => (
        <Tooltip key={emoji} content={reactionName(emoji)}>
          <Toolbar.Button
            render={<Toggle pressed={reactionEmoji(selected ?? '') === emoji} />}
            aria-label={reactionName(emoji)}
            onClick={() => onSelect(emoji, reactionName(emoji))}
          >
            <span aria-hidden="true">{emoji}</span>
          </Toolbar.Button>
        </Tooltip>
      ))}
      <Tooltip content="More emoji">
        <Toolbar.Button className="chat-reaction-more" aria-label="更多表情符號" onClick={onExpand}>
          <Plus size={19} aria-hidden="true" />
        </Toolbar.Button>
      </Tooltip>
    </Toolbar.Root>
  );
}
