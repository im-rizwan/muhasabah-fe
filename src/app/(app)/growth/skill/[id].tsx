import { useLocalSearchParams } from 'expo-router';
import { SkillDetailScreen } from '@/features/growth/study/ui/SkillDetailScreen';

/** GR-Skill-detail: /growth/skill/<id>, a focused screen over the tabs. */
export default function Skill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SkillDetailScreen id={String(id ?? '')} />;
}
