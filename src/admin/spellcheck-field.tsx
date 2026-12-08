import React, { useCallback, useMemo, useRef } from 'react';
import type { Locale } from '@/i18n';
import type { DictionaryTerm, SpellcheckMatch } from './api';
import {
	useAddDictionaryTermMutation,
	useDeleteDictionaryTermMutation,
	useDictionaryQuery,
	useSpellcheckQuery,
} from './queries/spellcheck';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';

function normalizeToken(raw: string): string {
	return raw
		.trim()
		.replace(/’/g, "'")
		.replace(/^[.,;:!?«»"()[\]]+|[.,;:!?«»"()[\]]+$/g, '')
		.replace(/^(?:d|l|s|n|m|t)'/i, '')
		.replace(/'s$/i, '')
		.toLocaleLowerCase();
}

function isTermInDictionary(token: string, terms: readonly DictionaryTerm[], locale: Locale): boolean {
	const norm = normalizeToken(token);
	if (!norm) return false;
	return terms.some((entry) => {
		if (entry.locale !== 'all' && entry.locale !== locale) return false;
		return normalizeToken(entry.term) === norm;
	});
}

export function DictionaryProvider({ children }: { children: React.ReactNode }) {
	return <>{children}</>;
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

export function SpellcheckField({
	label,
	value,
	onChange,
	locale,
	multiline = false,
	rows = 3,
	required = false,
	placeholder,
	fieldKey,
	onBlur,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	locale: Locale;
	multiline?: boolean;
	rows?: number;
	required?: boolean;
	placeholder?: string;
	fieldKey?: string;
	onBlur?: () => void;
}) {
	const { terms, addTerm } = useDictionary();
	const spellcheckQuery = useSpellcheckQuery(value, locale);
	const latestValueRef = useRef(value);
	latestValueRef.current = value;

	const matches = spellcheckQuery.data?.matches ?? [];
	const engine = spellcheckQuery.data?.engine ?? '';

	const visibleMatches = useMemo(
		() => matches.filter((m) => !isTermInDictionary(m.token, terms, locale)),
		[matches, terms, locale],
	);

	const applyReplacement = (match: SpellcheckMatch, replacement: string) => {
		const curr = latestValueRef.current;
		let targetOffset = match.offset;
		if (curr.slice(targetOffset, targetOffset + match.length) !== match.token) {
			const idx = curr.indexOf(match.token);
			if (idx === -1) return;
			targetOffset = idx;
		}
		const next = curr.slice(0, targetOffset) + replacement + curr.slice(targetOffset + match.length);
		onChange(next);
	};

	return (
		<div className="space-y-1.5" data-field-key={fieldKey}>
			<label className="block space-y-1.5">
				<Label>{label}</Label>
				{multiline ? (
					<Textarea
						lang={locale}
						spellCheck
						rows={rows}
						value={value}
						placeholder={placeholder}
						required={required}
						onBlur={onBlur}
						onChange={(e) => onChange(e.target.value)}
					/>
				) : (
					<Input
						type="text"
						lang={locale}
						spellCheck
						value={value}
						placeholder={placeholder}
						required={required}
						onBlur={onBlur}
						onChange={(e) => onChange(e.target.value)}
					/>
				)}
			</label>
			{visibleMatches.length > 0 && (
				<ul
					className="spell-strip space-y-1 m-0 pt-1 p-0 list-none"
					aria-label={`Suggeriments ortogràfics (${locale.toUpperCase()})`}
					data-engine={engine}
				>
					{visibleMatches.slice(0, 4).map((match) => {
						const cleanWord = normalizeToken(match.token);
						const canSaveTerm = Boolean(cleanWord) && !/\s/.test(match.token.trim());
						return (
							<li
								key={`${match.ruleId}-${match.offset}`}
								className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg border border-amber-700/20 bg-status-warn-bg px-2.5 py-1.5 text-xs text-status-warn-ink"
							>
								<span className="font-bold underline decoration-wavy decoration-accent">{match.token}</span>
								<span>{match.message}</span>
								<span className="ml-auto inline-flex flex-wrap gap-1">
									{match.replacements.slice(0, 3).map((rep) => (
										<button
											key={rep}
											type="button"
											onClick={() => applyReplacement(match, rep)}
											className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
										>
											{rep}
										</button>
									))}
									{canSaveTerm && (
										<button
											type="button"
											title={`Afegir «${match.token.trim()}» al diccionari del taller`}
											onClick={() => void addTerm(match.token.trim(), locale)}
											className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
										>
											+ Diccionari
										</button>
									)}
								</span>
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}
