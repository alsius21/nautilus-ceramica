import type { Locale } from '@/i18n';

export function focusFieldByKey(fieldKey: string, switchLocale?: (code: Locale) => void) {
	const match = switchLocale ? /\.(ca|es|en)$/.exec(fieldKey) : null;
	const baseKey = match ? fieldKey.slice(0, -3) : fieldKey;
	if (match && switchLocale) {
		switchLocale(match[1] as Locale);
	}
	window.requestAnimationFrame(() => {
		const target = document.querySelector<HTMLElement>(
			match
				? `[data-field-key="${CSS.escape(baseKey)}"], [data-field-key="${CSS.escape(fieldKey)}"]`
				: `[data-field-key="${CSS.escape(fieldKey)}"]`,
		);
		if (!target) return;
		target.scrollIntoView({ behavior: 'smooth', block: 'center' });
		const focusable = target.matches('input, textarea, select, button')
			? target
			: target.querySelector<HTMLElement>('input, textarea, select, button');
		focusable?.focus({ preventScroll: true });
		target.classList.add('field-highlight');
		window.setTimeout(() => target.classList.remove('field-highlight'), 1400);
	});
}
