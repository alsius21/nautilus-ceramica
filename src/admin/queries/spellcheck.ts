import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Locale } from '@/i18n';
import {
	addDictionaryTermApi,
	checkSpelling,
	deleteDictionaryTermApi,
	listDictionary,
	type DictionaryTerm,
	type SpellcheckMatch,
} from '../lib/api';
import { adminQueryKeys } from './client';

export function useDictionaryQuery() {
	return useQuery({
		queryKey: adminQueryKeys.dictionary(),
		queryFn: listDictionary,
		staleTime: 5 * 60_000,
	});
}

export function useAddDictionaryTermMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			term,
			locale = 'all',
			notes = '',
		}: {
			term: string;
			locale?: 'all' | Locale;
			notes?: string;
		}) => addDictionaryTermApi(term, locale, notes),
		onSuccess: (entry) => {
			queryClient.setQueryData<DictionaryTerm[]>(adminQueryKeys.dictionary(), (curr) => {
				const base = curr ?? [];
				const without = base.filter(
					(t) => t.term.toLocaleLowerCase() !== entry.term.toLocaleLowerCase(),
				);
				return [...without, entry].sort((a, b) => a.term.localeCompare(b.term));
			});
		},
	});
}

export function useDeleteDictionaryTermMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (term: string) => deleteDictionaryTermApi(term),
		onSuccess: (_data, term) => {
			queryClient.setQueryData<DictionaryTerm[]>(adminQueryKeys.dictionary(), (curr) =>
				curr ? curr.filter((t) => t.term !== term) : [],
			);
		},
	});
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
	if (signal?.aborted) {
		return Promise.reject(new DOMException('Aborted', 'AbortError'));
	}
	return new Promise((resolve, reject) => {
		const timer = window.setTimeout(() => {
			signal?.removeEventListener('abort', onAbort);
			resolve();
		}, ms);
		const onAbort = () => {
			window.clearTimeout(timer);
			reject(new DOMException('Aborted', 'AbortError'));
		};
		signal?.addEventListener('abort', onAbort, { once: true });
	});
}

export function useSpellcheckQuery(text: string, locale: Locale) {
	return useQuery<{ engine: string; matches: SpellcheckMatch[] }>({
		queryKey: adminQueryKeys.spellcheck(locale, text),
		enabled: text.trim().length >= 3,
		staleTime: 5 * 60_000,
		retry: false,
		queryFn: async ({ signal }) => {
			await waitAbortable(480, signal);
			try {
				return await checkSpelling(text, locale, signal);
			} catch (err) {
				if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
					throw err;
				}
				// Graceful offline fallback: keep native browser spellcheck working silently.
				return { engine: '', matches: [] };
			}
		},
	});
}

export function useDictionary() {
	const query = useDictionaryQuery();
	const addMutation = useAddDictionaryTermMutation();
	const deleteMutation = useDeleteDictionaryTermMutation();

	const addTerm = useCallback(
		async (term: string, locale: 'all' | Locale = 'all', notes = '') => {
			await addMutation.mutateAsync({ term, locale, notes });
		},
		[addMutation],
	);

	const removeTerm = useCallback(
		async (term: string) => {
			await deleteMutation.mutateAsync(term);
		},
		[deleteMutation],
	);

	const refresh = useCallback(async () => {
		await query.refetch();
	}, [query]);

	return {
		terms: query.data ?? [],
		loading: query.isLoading,
		addTerm,
		removeTerm,
		refresh,
	};
}
