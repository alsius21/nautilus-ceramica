import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listRevisions, revertRevision } from '../lib/api';
import { adminQueryKeys } from './client';

export function useRevisionsQuery(
	entityType: 'work' | 'exhibition' | 'page',
	entityId: string,
	enabled: boolean,
) {
	return useQuery({
		queryKey: adminQueryKeys.revisions(entityType, entityId),
		queryFn: () => listRevisions(entityType, entityId),
		enabled,
	});
}

export function useRevertRevisionMutation(
	entityType: 'work' | 'exhibition' | 'page',
	entityId: string,
) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (revisionId: number) => revertRevision(revisionId),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: adminQueryKeys.revisions(entityType, entityId),
			});
		},
	});
}
