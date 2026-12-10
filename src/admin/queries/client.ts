import { QueryClient } from '@tanstack/react-query';

export function createAdminQueryClient(): QueryClient {
	return new QueryClient({
		defaultOptions: {
			queries: {
				staleTime: 60_000,
				gcTime: 10 * 60_000,
				retry: 1,
				// Prevent tab-switching from unexpectedly refetching and overwriting local editor drafts.
				refetchOnWindowFocus: false,
			},
		},
	});
}

export const adminQueryKeys = {
	all: ['admin'] as const,
	session: () => ['admin', 'session'] as const,
	works: () => ['admin', 'works'] as const,
	exhibitions: () => ['admin', 'exhibitions'] as const,
	pages: () => ['admin', 'pages'] as const,
	redirects: () => ['admin', 'redirects'] as const,
	inquiries: () => ['admin', 'inquiries'] as const,
	inquiry: (id: string) => ['admin', 'inquiries', 'detail', id] as const,
	failedInquiries: () => ['admin', 'inquiries', 'failed'] as const,
	dictionary: () => ['admin', 'dictionary'] as const,
	spellcheck: (locale: string, text: string) => ['admin', 'spellcheck', locale, text] as const,
	revisions: (entityType: string, entityId: string) => ['admin', 'revisions', entityType, entityId] as const,
};
