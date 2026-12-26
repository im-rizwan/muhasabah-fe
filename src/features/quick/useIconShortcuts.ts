import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { native } from '../../../modules/shortcuts';
import { OPEN_QIBLA_HREF } from '@/features/qibla/routes';
import { isShortcut } from './shortcuts';

const hrefFor = (id: string | null): Href | null => (id === 'qibla' ? OPEN_QIBLA_HREF : isShortcut(id) ? { pathname: '/open/[place]', params: { place: id } } : null);

/** iPhone: goes where a long press on the app's icon asked for, whether that started the app or found it open. */
export function useIconShortcuts(): void {
  useEffect(() => {
    if (!native) return undefined;
    const go = () =>
      native!
        .take()
        .then((id) => {
          const href = hrefFor(id);
          if (href) router.navigate(href);
        })
        .catch(() => undefined);
    go();
    const sub = native.addListener('onPress', go);
    return () => sub.remove();
  }, []);
}
