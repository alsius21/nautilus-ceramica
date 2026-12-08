import { useCallback, useSyncExternalStore } from 'react';

const CART_KEY = 'nautilus-cart';
const EMPTY_CART: string[] = [];

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedItems: string[] = EMPTY_CART;

function parseCart(raw: string | null): string[] {
	if (!raw) return EMPTY_CART;
	try {
		const parsed: unknown = JSON.parse(raw);
		return Array.isArray(parsed)
			? parsed.filter((id): id is string => typeof id === 'string')
			: EMPTY_CART;
	} catch {
		return EMPTY_CART;
	}
}

function getCartSnapshot(): string[] {
	if (typeof window === 'undefined') return EMPTY_CART;
	try {
		const raw = window.localStorage.getItem(CART_KEY);
		if (raw !== cachedRaw) {
			cachedRaw = raw;
			cachedItems = parseCart(raw);
		}
		return cachedItems;
	} catch {
		return cachedItems;
	}
}

function getCartServerSnapshot(): string[] {
	return EMPTY_CART;
}

function emitCartChange() {
	for (const listener of listeners) listener();
}

function handleStorageEvent(event: StorageEvent) {
	if (event.key === CART_KEY || event.key === null) {
		cachedRaw = undefined;
		emitCartChange();
	}
}

function subscribeCart(listener: () => void): () => void {
	if (listeners.size === 0 && typeof window !== 'undefined') {
		window.addEventListener('storage', handleStorageEvent);
	}
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0 && typeof window !== 'undefined') {
			window.removeEventListener('storage', handleStorageEvent);
		}
	};
}

function writeCart(next: string[]) {
	cachedItems = next;
	try {
		const serialized = JSON.stringify(next);
		cachedRaw = serialized;
		if (typeof window !== 'undefined' && window.localStorage.getItem(CART_KEY) !== serialized) {
			window.localStorage.setItem(CART_KEY, serialized);
		}
	} catch {
		/* Keep in-memory state if storage is unavailable. */
	}
	emitCartChange();
}

export function useCart() {
	const items = useSyncExternalStore(subscribeCart, getCartSnapshot, getCartServerSnapshot);

	const setItems: React.Dispatch<React.SetStateAction<string[]>> = useCallback((update) => {
		const current = getCartSnapshot();
		const next = typeof update === 'function' ? update(current) : update;
		writeCart(next);
	}, []);

	const toggle = useCallback(
		(id: string) => {
			setItems((current) =>
				current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
			);
		},
		[setItems],
	);

	return { items, setItems, toggle };
}
