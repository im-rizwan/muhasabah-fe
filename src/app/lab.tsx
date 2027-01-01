import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { usePauseSettings, DEFAULTS, type PauseSettings } from '@/features/pause/settings';
import { PauseScreen } from '@/features/pause/ui/PauseScreen';
import { QuestionScreen } from '@/features/pause/ui/QuestionScreen';
import { apple } from '../../modules/pause/iphone';
export default function Lab() {
  const { w } = useLocalSearchParams<{ w: string }>();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void (async () => {
      const ids = ((w === 'new' || w === 'older' || w === 'ask' ? null : await apple?.status()) ?? { chosen: [] }).chosen.map((c) => c.id);
      const settings: PauseSettings = { ...DEFAULTS, offer: w === 'verse' ? 'verse' : 'breath', on: w === 'older' || ids.length > 0, apps: Object.fromEntries(ids.slice(0, 2).map((id) => [id, ''])), limits: ids[1] ? { [ids[1]]: 45 } : {} };
      usePauseSettings.setState({ userId: 'lab', settings });
      if (w === 'sheet' && apple) (apple as unknown as { wanted: () => Promise<string> }).wanted = async () => ids[1];
      setReady(true);
      if (w === 'list') setTimeout(() => void apple?.choose('Choose apps').then((r) => console.log('LAB list', JSON.stringify(r))), 3000);
      void apple?.status().then((r) => console.log('LAB status', r.allowed, r.chosen.length));
      if (w === 'ask') setTimeout(() => void apple?.ask().then((r) => console.log('LAB ask', r)), 3000);
    })();
  }, [w]);
  if (!ready) return null;
  return w === 'question' || w === 'verse' ? <QuestionScreen /> : <PauseScreen />;
}
