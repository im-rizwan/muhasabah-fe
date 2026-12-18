import { Redirect, useLocalSearchParams } from 'expo-router';
import { isListName } from '@/api/lists';
import { ListScreen } from '@/features/lists/ui/ListScreen';

/** LS-List-*: one list (/settings/lists/dhikr-types). `?from=settings` when opened straight from Settings (its back link says so). */
export default function List() {
  const { list, from } = useLocalSearchParams<{ list: string; from?: string }>();
  if (!isListName(list)) return <Redirect href="/settings/lists" />;
  return <ListScreen list={list} fromSettings={from === 'settings'} />;
}
