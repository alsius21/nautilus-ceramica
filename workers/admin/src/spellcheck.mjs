import { listDictionaryTerms } from '../../shared/d1-store.mjs';
import { matchesDictionaryTerm, runLocalSpellcheck } from './spellcheck-rules.mjs';

const VALID_LOCALES = ['ca', 'es', 'en'];
const MAX_TEXT_LENGTH = 8000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 90;

const rateBuckets = new Map();

export function resetSpellcheckRateLimits() {
	rateBuckets.clear();
}

function checkActorRateLimit(actor, nowMs = Date.now()) {
	const key = actor || 'anon';
	let bucket = rateBuckets.get(key);
	if (!bucket || nowMs - bucket.windowStart >= RATE_WINDOW_MS) {
		bucket = { windowStart: nowMs, count: 0 };
	}
	bucket.count += 1;
	rateBuckets.set(key, bucket);
	return bucket.count <= RATE_MAX_REQUESTS;
}

function resolveUpstreamEndpoint(locale, env = {}) {
	if (locale === 'ca') {
		return {
			url: String(env.SPELLCHECK_CA_URL || 'https://api.softcatala.org/corrector/v2/check').trim(),
			language: 'ca',
		};
	}
	if (locale === 'es') {
		return {
			url: String(env.SPELLCHECK_ES_URL || 'https://api.languagetool.org/v2/check').trim(),
			language: 'es',
		};
	}
	return {
		url: String(env.SPELLCHECK_EN_URL || 'https://api.languagetool.org/v2/check').trim(),
		language: 'en-US',
	};
}

async function fetchUpstreamMatches(text, locale, env = {}, deps = {}) {
	const fetchFn = deps.fetch ?? globalThis.fetch;
	if (typeof fetchFn !== 'function') {
		return { ok: false, matches: [] };
	}
	const { url, language } = resolveUpstreamEndpoint(locale, env);
	const body = new URLSearchParams({ text, language });
	const timeoutMs = Number(env.SPELLCHECK_TIMEOUT_MS) || 4000;

	try {
		const res = await fetchFn(url, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
				Accept: 'application/json',
			},
			body: body.toString(),
			signal: AbortSignal.timeout(timeoutMs),
		});
		if (!res.ok) return { ok: false, matches: [] };
		const data = await res.json().catch(() => null);
		if (!data || !Array.isArray(data.matches)) return { ok: false, matches: [] };

		const normalized = [];
		for (const raw of data.matches) {
			const offset = Number(raw?.offset);
			const length = Number(raw?.length);
			if (!Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length <= 0 || offset + length > text.length) {
				continue;
			}
			const replacements = Array.isArray(raw?.replacements)
				? raw.replacements
						.slice(0, 4)
						.map((r) => (typeof r?.value === 'string' ? r.value : ''))
						.filter(Boolean)
				: [];
			normalized.push({
				offset,
				length,
				token: text.slice(offset, offset + length),
				message: String(raw?.shortMessage || raw?.message || 'Possible error ortogràfic.'),
				replacements,
				ruleId: String(raw?.rule?.id || 'UPSTREAM_RULE'),
				source: 'upstream',
			});
		}
		return { ok: true, matches: normalized };
	} catch {
		return { ok: false, matches: [] };
	}
}

function overlaps(a, b) {
	return a.offset < b.offset + b.length && b.offset < a.offset + a.length;
}

export async function handleSpellcheckRequest(request, env = {}, deps = {}, actor = 'admin') {
	let payload;
	try {
		payload = await request.json();
	} catch {
		return { status: 400, body: { ok: false, error: 'Cos JSON invàlid.' } };
	}

	const locale = typeof payload?.locale === 'string' ? payload.locale.trim() : 'ca';
	const text = typeof payload?.text === 'string' ? payload.text : '';
	if (!VALID_LOCALES.includes(locale)) {
		return { status: 400, body: { ok: false, error: 'Idioma no suportat per a la revisió.' } };
	}
	if (text.length > MAX_TEXT_LENGTH) {
		return { status: 400, body: { ok: false, error: `El text supera el límit de ${MAX_TEXT_LENGTH} caràcters.` } };
	}
	if (!text.trim()) {
		return { status: 200, body: { ok: true, engine: 'local', locale, matches: [] } };
	}

	if (!checkActorRateLimit(actor)) {
		return { status: 429, body: { ok: false, error: 'Massa peticions de revisió ortogràfica. Espera uns segons.' } };
	}

	const dictionaryTerms = env.DB ? await listDictionaryTerms(env.DB).catch(() => []) : [];
	const localMatches = runLocalSpellcheck(text, locale);

	let engine = 'local';
	let combined = [...localMatches];

	if (String(env.SPELLCHECK_UPSTREAM_DISABLED || '').toLowerCase() !== 'true') {
		const upstream = await fetchUpstreamMatches(text, locale, env, deps);
		if (upstream.ok) {
			engine = locale === 'ca' ? 'softcatala' : 'languagetool';
			for (const up of upstream.matches) {
				if (!combined.some((existing) => overlaps(existing, up))) {
					combined.push(up);
				}
			}
		} else {
			engine = 'local-fallback';
		}
	}

	const filtered = combined
		.filter((m) => !matchesDictionaryTerm(m.token, dictionaryTerms, locale))
		.sort((a, b) => a.offset - b.offset)
		.slice(0, 40);

	return {
		status: 200,
		body: {
			ok: true,
			engine,
			locale,
			matches: filtered,
		},
	};
}
