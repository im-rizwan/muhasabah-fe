import { useEffect } from 'react';
import { usePauseSettings, DEFAULTS } from '@/features/pause/settings';
import { PauseScreen } from '@/features/pause/ui/PauseScreen';
export default function Lab() {
  useEffect(() => usePauseSettings.setState({ userId: 'lab', settings: { ...DEFAULTS, on: true } }), []);
  return <PauseScreen />;
}
