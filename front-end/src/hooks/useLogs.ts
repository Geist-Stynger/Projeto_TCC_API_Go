import { useQuery } from '@tanstack/react-query';
import { logsApi } from '@/api/logs.api';

export function useLogs() {
  return useQuery({
    queryKey: ['logs', 'all'],
    queryFn: logsApi.listAll,
  });
}
