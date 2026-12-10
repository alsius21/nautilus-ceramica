import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ContentLifecycleStatus, ExhibitionContent, WorkContent } from '@/lib/content';
import {
	createExhibition,
	createWork,
	deleteRedirect,
	discardPageDraft,
	eraseInquiryPii,
	getInquiry,
	getSession,
	listExhibitions,
	listInquiries,
	listPages,
	listRedirects,
	listWorks,
	login,
	logout,
	patchWorkShop,
	purgeExpiredInquiries,
	reorderExhibitions,
	reorderWorks,
	retryInquiryEmail,
	savePage,
	savePageDraft,
	setExhibitionStatus,
	setWorkStatus,
	updateExhibition,
	updateInquiry,
	updateWork,
	type AdminPageKey,
	type InquiryRecord,
	type SlugRedirectEntry,
} from '../lib/api';
import { adminQueryKeys } from './client';

function replaceItem<T>(items: T[] | undefined, match: (item: T) => boolean, next: T): T[] {
	return items ? items.map((item) => (match(item) ? next : item)) : [next];
}

function useOptimisticReorder<T>(
	queryKey: readonly unknown[],
	getId: (item: T) => string,
	mutationFn: (orderedIds: string[]) => Promise<T[]>,
) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn,
		onMutate: async (orderedIds) => {
			await queryClient.cancelQueries({ queryKey });
			const previous = queryClient.getQueryData<T[]>(queryKey);
			if (previous) {
				const byId = new Map(previous.map((item) => [getId(item), item]));
				queryClient.setQueryData<T[]>(
					queryKey,
					orderedIds.map((id) => byId.get(id)).filter((item): item is T => Boolean(item)),
				);
			}
			return { previous };
		},
		onError: (_err, _vars, ctx) => {
			if (ctx?.previous) queryClient.setQueryData(queryKey, ctx.previous);
		},
		onSuccess: (saved) => {
			queryClient.setQueryData<T[]>(queryKey, saved);
		},
	});
}

export const useSessionQuery = () =>
	useQuery({ queryKey: adminQueryKeys.session(), queryFn: getSession, staleTime: 30_000, retry: false });

export const useWorksQuery = (enabled = true) =>
	useQuery({ queryKey: adminQueryKeys.works(), queryFn: () => listWorks(), enabled });

export const useExhibitionsQuery = (enabled = true) =>
	useQuery({ queryKey: adminQueryKeys.exhibitions(), queryFn: () => listExhibitions(), enabled });

export const usePagesQuery = (enabled = true) =>
	useQuery({ queryKey: adminQueryKeys.pages(), queryFn: listPages, enabled });

export const useRedirectsQuery = (enabled = true) =>
	useQuery({ queryKey: adminQueryKeys.redirects(), queryFn: listRedirects, enabled });

export const useInquiriesQuery = (enabled = true) =>
	useQuery({ queryKey: adminQueryKeys.inquiries(), queryFn: () => listInquiries(), enabled });

export const useInquiryDetailQuery = (id: string | null) =>
	useQuery({ queryKey: adminQueryKeys.inquiry(id ?? ''), queryFn: () => getInquiry(id!), enabled: Boolean(id) });

export const useFailedInquiriesCountQuery = (enabled: boolean) =>
	useQuery({
		queryKey: adminQueryKeys.failedInquiries(),
		queryFn: async () => (await listInquiries({ emailStatus: 'failed' })).length,
		enabled,
	});

export function useLoginMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ email, password, turnstileToken }: { email: string; password: string; turnstileToken?: string }) =>
			login(email, password, turnstileToken),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: adminQueryKeys.session() }),
	});
}

export function useLogoutMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => logout(),
		onSuccess: async () => {
			queryClient.clear();
			await queryClient.invalidateQueries({ queryKey: adminQueryKeys.session() });
		},
	});
}

export function useSaveWorkMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ isEdit, id, payload }: { isEdit: boolean; id?: string; payload: Partial<WorkContent> }) =>
			isEdit && id ? updateWork(id, payload) : createWork(payload),
		onSuccess: async (saved, vars) => {
			queryClient.setQueryData<WorkContent[]>(adminQueryKeys.works(), (curr) => {
				if (!curr) return [saved];
				const next = curr.map((item) => {
					if (item.id === saved.id) return saved;
					if (saved.featuredSlot && item.featuredSlot === saved.featuredSlot) {
						return { ...item, featuredSlot: undefined };
					}
					return item;
				});
				return vars.isEdit ? next : [...next, saved];
			});
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.works() }),
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.redirects() }),
			]);
		},
	});
}

export const useReorderWorksMutation = () =>
	useOptimisticReorder<WorkContent>(adminQueryKeys.works(), (w) => w.id, reorderWorks);

export function usePatchWorkShopMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof patchWorkShop>[1] }) => patchWorkShop(id, patch),
		onSuccess: (updated) => {
			queryClient.setQueryData<WorkContent[]>(adminQueryKeys.works(), (curr) =>
				replaceItem(curr, (w) => w.id === updated.id, updated),
			);
		},
	});
}

export function useSetWorkStatusMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, status }: { id: string; status: ContentLifecycleStatus }) => setWorkStatus(id, status),
		onSuccess: (updated) => {
			queryClient.setQueryData<WorkContent[]>(adminQueryKeys.works(), (curr) =>
				replaceItem(curr, (w) => w.id === updated.id, updated),
			);
		},
	});
}

export function useDeleteRedirectMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: number) => deleteRedirect(id),
		onSuccess: (_data, id) => {
			queryClient.setQueryData<SlugRedirectEntry[]>(adminQueryKeys.redirects(), (curr) =>
				curr ? curr.filter((item) => item.id !== id) : [],
			);
		},
	});
}

export function useSaveExhibitionMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ isEdit, slug, payload }: { isEdit: boolean; slug?: string; payload: Partial<ExhibitionContent> }) =>
			isEdit && slug ? updateExhibition(slug, payload) : createExhibition(payload),
		onSuccess: async (saved, vars) => {
			queryClient.setQueryData<ExhibitionContent[]>(adminQueryKeys.exhibitions(), (curr) =>
				vars.isEdit || !curr ? replaceItem(curr, (e) => e.slug === saved.slug, saved) : [...curr, saved],
			);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.exhibitions() }),
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.redirects() }),
			]);
		},
	});
}

export const useReorderExhibitionsMutation = () =>
	useOptimisticReorder<ExhibitionContent>(adminQueryKeys.exhibitions(), (e) => e.slug, reorderExhibitions);

export function useSetExhibitionStatusMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ slug, status }: { slug: string; status: ContentLifecycleStatus }) => setExhibitionStatus(slug, status),
		onSuccess: (updated) => {
			queryClient.setQueryData<ExhibitionContent[]>(adminQueryKeys.exhibitions(), (curr) =>
				replaceItem(curr, (e) => e.slug === updated.slug, updated),
			);
		},
	});
}

export function useSavePageMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ key, content }: { key: AdminPageKey; content: unknown }) => savePage(key, content),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: adminQueryKeys.pages() }),
	});
}

export function useSavePageDraftMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ key, content }: { key: AdminPageKey; content: unknown }) => savePageDraft(key, content),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: adminQueryKeys.pages() }),
	});
}

export function useDiscardPageDraftMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (key: AdminPageKey) => discardPageDraft(key),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: adminQueryKeys.pages() }),
	});
}

export function useUpdateInquiryMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, patch }: { id: string; patch: { workflowStatus?: InquiryRecord['workflowStatus']; adminNotes?: string } }) =>
			updateInquiry(id, patch),
		onSuccess: (updated) => {
			queryClient.setQueryData<InquiryRecord[]>(adminQueryKeys.inquiries(), (curr) =>
				replaceItem(curr, (x) => x.id === updated.id, updated),
			);
			queryClient.setQueryData(adminQueryKeys.inquiry(updated.id), updated);
		},
	});
}

export function useRetryInquiryEmailMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) => retryInquiryEmail(id),
		onSuccess: async (res, id) => {
			queryClient.setQueryData(adminQueryKeys.inquiry(id), res.inquiry);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.inquiries() }),
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.failedInquiries() }),
			]);
		},
	});
}

export function useEraseInquiryPiiMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) => eraseInquiryPii(id),
		onSuccess: async (updated) => {
			queryClient.setQueryData(adminQueryKeys.inquiry(updated.id), updated);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.inquiries() }),
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.failedInquiries() }),
			]);
		},
	});
}

export function usePurgeExpiredInquiriesMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => purgeExpiredInquiries(),
		onSuccess: () =>
			Promise.all([
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.inquiries() }),
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.failedInquiries() }),
			]),
	});
}
