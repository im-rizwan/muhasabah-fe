import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { usePauseSettings, DEFAULTS } from '@/features/pause/settings';
import { PauseScreen } from '@/features/pause/ui/PauseScreen';
import { QuestionScreen } from '@/features/pause/ui/QuestionScreen';
import { StepsScreen } from '@/features/pause/ui/StepsScreen';
export default function Lab() {
  const { w } = useLocalSearchParams<{ w: string }>();
  useEffect(() => usePauseSettings.setState({ userId: 'lab', settings: { ...DEFAULTS, on: w === 'on' } }), [w]);
  return w === 'steps' ? <StepsScreen /> : w === 'question' ? <QuestionScreen /> : <PauseScreen />;
}
