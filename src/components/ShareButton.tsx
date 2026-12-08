import React, { useCallback, useRef, useState } from 'react';
import { BRAND_NAME } from '@/consts';
import { t, type Locale } from '@/i18n';
import { useContent } from '@/lib/content';

export function ShareButton({ title, text, locale }: { title: string; text: string; locale: Locale }) {
	const { studio } = useContent();
	const brandName = studio.brandName || BRAND_NAME;
	const defaultLabel = t(locale, 'shop.share');
	const [label, setLabel] = useState(defaultLabel);
	const [busy, setBusy] = useState(false);
	const timer = useRef<number | undefined>(undefined);
	const buttonRef = useCallback((node: HTMLButtonElement | null) => {
		if (!node) return;
		return () => window.clearTimeout(timer.current);
	}, []);
	const onClick = async () => {
		setBusy(true);
		try {
			if (typeof navigator.share === 'function') {
				await navigator.share({ title: `${title} · ${brandName}`, url: window.location.href });
				setLabel(t(locale, 'shop.share.shared'));
			} else {
				await navigator.clipboard.writeText(window.location.href);
				setLabel(t(locale, 'shop.share.copied'));
			}
			timer.current = window.setTimeout(() => setLabel(defaultLabel), 2200);
		} catch (error) {
			if ((error as { name?: string })?.name !== 'AbortError') {
				setLabel(t(locale, 'shop.share.error'));
				timer.current = window.setTimeout(() => setLabel(defaultLabel), 3200);
			}
		} finally {
			setBusy(false);
		}
	};
	return (
		<button
			ref={buttonRef}
			className="share-button"
			type="button"
			aria-label={label}
			title={label}
			disabled={busy}
			onClick={onClick}
			data-share-piece
			data-share-title={title}
			data-share-text={text}
			data-share-default={defaultLabel}
			data-share-copied={t(locale, 'shop.share.copied')}
			data-share-shared={t(locale, 'shop.share.shared')}
			data-share-error={t(locale, 'shop.share.error')}
		>
			<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<circle cx="18" cy="5" r="2.5" />
				<circle cx="6" cy="12" r="2.5" />
				<circle cx="18" cy="19" r="2.5" />
				<path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5" />
			</svg>
			<span className="sr-only" data-share-label>{label}</span>
		</button>
	);
}
