import type { Locale } from '@/i18n';
import { requestJson } from './http';
import type { DictionaryTerm, SpellcheckMatch } from './types';

export async function checkSpelling(
	text: string,
	locale: Locale,
	signal?: AbortSignal,
): Promise<{ engine: string; matches: SpellcheckMatch[] }> {
	return requestJson<{ engine: string; matches: SpellcheckMatch[] }>('/api/admin/spellcheck', {
		method: 'POST',
		body: JSON.stringify({ text, locale }),
		signal,
	});
}

export async function listDictionary(): Promise<DictionaryTerm[]> {
	const data = await requestJson<{ terms: DictionaryTerm[] }>('/api/admin/dictionary');
	return data.terms;
}

export async function addDictionaryTermApi(
	term: string,
	locale: 'all' | Locale = 'all',
	notes = '',
): Promise<DictionaryTerm> {
	const data = await requestJson<{ entry: DictionaryTerm }>('/api/admin/dictionary', {
		method: 'POST',
		body: JSON.stringify({ term, locale, notes }),
	});
	return data.entry;
}

export async function deleteDictionaryTermApi(term: string): Promise<void> {
	await requestJson(`/api/admin/dictionary/${encodeURIComponent(term)}`, {
		method: 'DELETE',
	});
}
