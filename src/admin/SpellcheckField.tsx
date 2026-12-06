import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import {
	addDictionaryTermApi,
	checkSpelling,
	deleteDictionaryTermApi,
	listDictionary,
	type DictionaryTerm,
	type SpellcheckMatch,
} from './api';

type DictionaryContextValue = {
	terms: DictionaryTerm[];
	loading: boolean;
	addTerm: (term: string, locale?: 'all' | Locale, notes?: string) => Promise<void>;
	removeTerm: (term: string) => Promise<void>;
	refresh: () => Promise<void>;
};

const DictionaryContext = createContext<DictionaryContextValue>({
	terms: [],
	loading: false,
	addTerm: async () => {},
	removeTerm: async () => {},
	refresh: async () => {},
});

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
	const [terms, setTerms] = useState<DictionaryTerm[]>([]);
	const [loading, setLoading] = useState(false);

	const refresh = useCallback(async () => {
		setLoading(true);
		try {
			setTerms(await listDictionary());
		} catch {
			/* Keep non-blocking on network errors */
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	const addTerm = useCallback(async (term: string, locale: 'all' | Locale = 'all', notes = '') => {
		const entry = await addDictionaryTermApi(term, locale, notes);
		setTerms((curr) => {
			const without = curr.filter((t) => t.term.toLocaleLowerCase() !== entry.term.toLocaleLowerCase());
			return [...without, entry].sort((a, b) => a.term.localeCompare(b.term));
		});
	}, []);

	const removeTerm = useCallback(async (term: string) => {
		await deleteDictionaryTermApi(term);
		setTerms((curr) => curr.filter((t) => t.term !== term));
	}, []);

	const value = useMemo(
		() => ({ terms, loading, addTerm, removeTerm, refresh }),
		[terms, loading, addTerm, removeTerm, refresh],
	);

	return <DictionaryContext.Provider value={value}>{children}</DictionaryContext.Provider>;
}

export function useDictionary() {
	return useContext(DictionaryContext);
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
	const [matches, setMatches] = useState<SpellcheckMatch[]>([]);
	const [engine, setEngine] = useState<string>('');
	const latestValueRef = useRef(value);
	latestValueRef.current = value;

	useEffect(() => {
		if (!value.trim() || value.trim().length < 3) {
			setMatches([]);
			return;
		}
		const controller = new AbortController();
		const timer = window.setTimeout(async () => {
			try {
				const res = await checkSpelling(value, locale, controller.signal);
				if (!controller.signal.aborted && latestValueRef.current === value) {
					setEngine(res.engine);
					setMatches(res.matches);
				}
			} catch {
				/* Graceful offline fallback: keep native browser spellcheck working silently */
			}
		}, 480);

		return () => {
			window.clearTimeout(timer);
			controller.abort();
		};
	}, [value, locale, terms]);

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
		const delta = replacement.length - match.length;
		const next = curr.slice(0, targetOffset) + replacement + curr.slice(targetOffset + match.length);
		setMatches((prev) =>
			prev
				.filter((m) => m !== match)
				.map((m) => (m.offset > targetOffset ? { ...m, offset: m.offset + delta } : m)),
		);
		onChange(next);
	};

	return (
		<div className="field" data-field-key={fieldKey}>
			<label className="field">
				<span className="field-label">{label}</span>
				{multiline ? (
					<textarea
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
					<input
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
				<ul className="spell-strip" aria-label={`Suggeriments ortogràfics (${locale.toUpperCase()})`} data-engine={engine}>
					{visibleMatches.slice(0, 4).map((match) => {
						const cleanWord = normalizeToken(match.token);
						const canSaveTerm = Boolean(cleanWord) && !/\s/.test(match.token.trim());
						return (
							<li key={`${match.ruleId}-${match.offset}`} className="spell-item">
								<span className="spell-token">{match.token}</span>
								<span className="spell-msg">{match.message}</span>
								<span className="spell-actions">
									{match.replacements.slice(0, 3).map((rep) => (
										<button
											key={rep}
											type="button"
											className="spell-chip"
											onClick={() => applyReplacement(match, rep)}
										>
											{rep}
										</button>
									))}
									{canSaveTerm && (
										<button
											type="button"
											className="spell-dict-btn"
											title={`Afegir «${match.token.trim()}» al diccionari del taller`}
											onClick={() => void addTerm(match.token.trim(), locale)}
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
