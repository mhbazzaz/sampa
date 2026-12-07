import { useMemo } from 'react';

import { useApi } from '@/hooks/useApi';
import { api } from '@/services/api';
import { summarizeEvents } from '@/utils/eventStatistics';

const SAMPLE_QUERY = { skip: 0, take: 500 };

function fetchRecentEvents() {
  return api.getEventsWithExecutionHistory(SAMPLE_QUERY);
}

export function useEventStatistics() {
  const request = useApi({ fetcher: fetchRecentEvents, initialParams: undefined });
  const stats = useMemo(() => summarizeEvents(request.data?.data ?? []), [request.data]);
  return { ...request, stats };
}
