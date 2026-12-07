import type { Configuration } from '../../shared/contracts';
import { Notice } from './ui';

export function SetupNotice({ configuration }: { configuration: Configuration }) {
  if (configuration.integrationsReady) return null;
  return <Notice kind="info">應用程式連線目前無法使用。請稍後再試一次。</Notice>;
}
