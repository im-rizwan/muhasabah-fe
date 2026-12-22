import { useQueries, useQuery } from '@tanstack/react-query';
import { listKeys, listsApi, type CustomItem, type ListName } from '@/api/lists';
import { deviceCopied } from '@/features/worship/deviceCopy';
import { LISTS } from './logic';

/** Kept on the device under its own name, apart from the pickers' copy (which leaves archived items out). */
const copyName = (list: ListName) => `lists-all:${list}`;

const listQuery = (list: ListName) => ({
  queryKey: listKeys.all(list),
  ...deviceCopied<CustomItem[]>(copyName(list), 'account', () => listsApi.read(list, true)),
});

/** One list, archived items included (LS-List-*). */
export function useList(list: ListName, enabled = true) {
  return useQuery({ ...listQuery(list), enabled });
}

/** Every list, for the counts on Your lists (LS-Lists). */
export function useEveryList() {
  return useQueries({ queries: LISTS.map((c) => listQuery(c.list)) });
}
