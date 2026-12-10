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

export function useSessionQuery() {
	return useQuery({
		queryKey: adminQueryKeys.session(),
		queryFn: getSession,
		staleTime: 30_000,
		retry: false,
	});
}

export function useWorksQuery(enabled = true) {
	return useQuery({
		queryKey: adminQueryKeys.works(),
		queryFn: () => listWorks(),
		enabled,
	});
}

export function useExhibitionsQuery(enabled = true) {
	return useQuery({
		queryKey: adminQueryKeys.exhibitions(),
		queryFn: () => listExhibitions(),
		enabled,
	});
}

export function usePagesQuery(enabled = true) {
	return useQuery({
		queryKey: adminQueryKeys.pages(),
		queryFn: listPages,
		enabled,
	});
}

export function useRedirectsQuery(enabled = true) {
	return useQuery({
		queryKey: adminQueryKeys.redirects(),
		queryFn: listRedirects,
		enabled,
	});
}

export function useInquiriesQuery(enabled = true) {
	return useQuery({
		queryKey: adminQueryKeys.inquiries(),
		queryFn: () => listInquiries(),
		enabled,
	});
}

export function useInquiryDetailQuery(id: string | null) {
	return useQuery({
		queryKey: adminQueryKeys.inquiry(id ?? ''),
		queryFn: () => getInquiry(id!),
		enabled: Boolean(id),
	});
}

export function useFailedInquiriesCountQuery(enabled: boolean) {
	return useQuery({
		queryKey: adminQueryKeys.failedInquiries(),
		queryFn: async () => (await listInquiries({ emailStatus: 'failed' })).length,
		enabled,
	});
}

export function useLoginMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ email, password, turnstileToken }: { email: string; password: string; turnstileToken?: string }) =>
			login(email, password, turnstileToken),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: adminQueryKeys.session() });
		},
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
				const clearSlot = saved.featuredSlot;
				const next = curr.map((item) => {
					if (item.id === saved.id) return saved;
					if (clearSlot && item.featuredSlot === clearSlot) {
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

export function useReorderWorksMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (orderedIds: string[]) => reorderWorks(orderedIds),
		onMutate: async (orderedIds) => {
			await queryClient.cancelQueries({ queryKey: adminQueryKeys.works() });
			const previous = queryClient.getQueryData<WorkContent[]>(adminQueryKeys.works());
			if (previous) {
				const byId = new Map(previous.map((w) => [w.id, w]));
				const optimistic = orderedIds.map((id) => byId.get(id)).filter((w): w is WorkContent => Boolean(w));
				queryClient.setQueryData<WorkContent[]>(adminQueryKeys.works(), optimistic);
			}
			return { previous };
		},
		onError: (_err, _vars, ctx) => {
			if (ctx?.previous) {
				queryClient.setQueryData(adminQueryKeys.works(), ctx.previous);
			}
		},
		onSuccess: (saved) => {
			queryClient.setQueryData<WorkContent[]>(adminQueryKeys.works(), saved);
		},
	});
}

export function usePatchWorkShopMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof patchWorkShop>[1] }) =>
			patchWorkShop(id, patch),
		onSuccess: (updated) => {
			queryClient.setQueryData<WorkContent[]>(adminQueryKeys.works(), (curr) =>
				curr ? curr.map((item) => (item.id === updated.id ? updated : item)) : [updated],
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
				curr ? curr.map((item) => (item.id === updated.id ? updated : item)) : [updated],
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
		mutationFn: ({
			isEdit,
			slug,
			payload,
		}: {
			isEdit: boolean;
			slug?: string;
			payload: Partial<ExhibitionContent>;
		}) => (isEdit && slug ? updateExhibition(slug, payload) : createExhibition(payload)),
		onSuccess: async (saved, vars) => {
			queryClient.setQueryData<ExhibitionContent[]>(adminQueryKeys.exhibitions(), (curr) => {
				if (!curr) return [saved];
				return vars.isEdit
					? curr.map((item) => (item.slug === saved.slug ? saved : item))
					: [...curr, saved];
			});
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.exhibitions() }),
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.redirects() }),
			]);
		},
	});
}

export function useReorderExhibitionsMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (orderedSlugs: string[]) => reorderExhibitions(orderedSlugs),
		onMutate: async (orderedSlugs) => {
			await queryClient.cancelQueries({ queryKey: adminQueryKeys.exhibitions() });
			const previous = queryClient.getQueryData<ExhibitionContent[]>(adminQueryKeys.exhibitions());
			if (previous) {
				const bySlug = new Map(previous.map((e) => [e.slug, e]));
				const optimistic = orderedSlugs
					.map((slug) => bySlug.get(slug))
					.filter((e): e is ExhibitionContent => Boolean(e));
				queryClient.setQueryData<ExhibitionContent[]>(adminQueryKeys.exhibitions(), optimistic);
			}
			return { previous };
		},
		onError: (_err, _vars, ctx) => {
			if (ctx?.previous) {
				queryClient.setQueryData(adminQueryKeys.exhibitions(), ctx.previous);
			}
		},
		onSuccess: (saved) => {
			queryClient.setQueryData<ExhibitionContent[]>(adminQueryKeys.exhibitions(), saved);
		},
	});
}

export function useSetExhibitionStatusMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ slug, status }: { slug: string; status: ContentLifecycleStatus }) =>
			setExhibitionStatus(slug, status),
		onSuccess: (updated) => {
			queryClient.setQueryData<ExhibitionContent[]>(adminQueryKeys.exhibitions(), (curr) =>
				curr ? curr.map((item) => (item.slug === updated.slug ? updated : item)) : [updated],
			);
		},
	});
}

export function useSavePageMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ key, content }: { key: AdminPageKey; content: unknown }) => savePage(key, content),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: adminQueryKeys.pages() });
		},
	});
}

export function useSavePageDraftMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ key, content }: { key: AdminPageKey; content: unknown }) => savePageDraft(key, content),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: adminQueryKeys.pages() });
		},
	});
}

export function useDiscardPageDraftMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (key: AdminPageKey) => discardPageDraft(key),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: adminQueryKeys.pages() });
		},
	});
}

export function useUpdateInquiryMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			id,
			patch,
		}: {
			id: string;
			patch: { workflowStatus?: InquiryRecord['workflowStatus']; adminNotes?: string };
		}) => updateInquiry(id, patch),
		onSuccess: (updated) => {
			queryClient.setQueryData<InquiryRecord[]>(adminQueryKeys.inquiries(), (curr) =>
				curr ? curr.map((x) => (x.id === updated.id ? updated : x)) : [updated],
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
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.inquiries() }),
				queryClient.invalidateQueries({ queryKey: adminQueryKeys.failedInquiries() }),
			]);
		},
	});
}
