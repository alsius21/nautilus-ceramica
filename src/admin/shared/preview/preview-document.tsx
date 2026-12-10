import React, { useCallback, useMemo, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router';
import { ContentProvider, type ContentImage, type ImageUrlTarget } from '@/lib/content';
import { resolveRoute } from '@/routes';
import { PreviewCanvas } from './preview-canvas';
import { readEditableText, resolvePlaceholderDataUri } from './preview-dom-utils';
import { postParent, previewSyncStore } from './preview-sync-store';
import type { SyncState } from './preview-types';
import { RouterSync } from './router-sync';

export function PreviewDocument({ sync }: { sync: SyncState }) {
	const [domGeneration, setDomGeneration] = useState(0);
	const savedScrollRef = useRef<{ x: number; y: number } | null>(null);

	const resolveImageUrl = useCallback(
		(image: ContentImage, target: ImageUrlTarget): string | undefined => {
			const placeholderUri = resolvePlaceholderDataUri(image);
			if (placeholderUri) return placeholderUri;
			const blobUrl = sync.blobUrlMap?.[image.file];
			if (blobUrl) return blobUrl;
			if (image.source === 'r2') {
				if (target.kind === 'variant') return `/api/admin/media/${target.variant.r2Key}`;
				if (target.kind === 'small' && image.smallR2Key) return `/api/admin/media/${image.smallR2Key}`;
				if (image.r2Key) return `/api/admin/media/${image.r2Key}`;
			}
			const origin = (sync.publicSiteOrigin ?? 'https://nautilusceramica.com').replace(/\/+$/, '');
			if (target.kind === 'small' && image.smallWidth) {
				return `${origin}/images/${image.file}-${image.smallWidth}.webp`;
			}
			return `${origin}/images/${image.file}.webp`;
		},
		[sync.blobUrlMap, sync.publicSiteOrigin],
	);

	// eslint-disable-next-line react-hooks/exhaustive-deps
	const initialEntries = useMemo(() => [sync.pathname], [domGeneration]);
	const route = useMemo(() => resolveRoute(sync.pathname, sync.snapshot), [sync.pathname, sync.snapshot]);

	const handleCaptureClick = (event: React.MouseEvent<HTMLDivElement>) => {
		const rawTarget = event.target as HTMLElement | null;
		const editable = rawTarget?.closest<HTMLElement>('[data-cms-editable="text"]');
		const anchor = rawTarget?.closest<HTMLAnchorElement>('a');

		// Allow clicking inline editable <a> links (explore CTA or editorial link label) to edit text instead of navigating
		if (sync.mode === 'studio') {
			if (editable) {
				if (anchor) event.preventDefault();
				return;
			}
			if (anchor) {
				event.preventDefault();
				const href = anchor.getAttribute('href') ?? '';
				const isExternal = /^https?:\/\//i.test(href) && !href.startsWith(window.location.origin);
				if (isExternal) return;
				const inCard = rawTarget?.closest('[data-studio-card="true"]');
				if (!inCard || (!sync.editMode && !sync.reorderMode)) {
					const pathname = new URL(anchor.href, window.location.origin).pathname;
					postParent({ type: 'NAUTILUS_PREVIEW_NAVIGATE', pathname });
				}
			}
			return;
		}

		// Legacy Backoffice preview mode
		if (anchor) event.preventDefault();
		if (!sync.interactive) return;
		const region = rawTarget?.closest<HTMLElement>('[data-cms-field]');
		if (region?.dataset.cmsField) {
			event.preventDefault();
			event.stopPropagation();
			postParent({ type: 'NAUTILUS_PREVIEW_SELECT_FIELD', field: region.dataset.cmsField });
		}
	};

	const handleFocusIn = (event: React.FocusEvent<HTMLDivElement>) => {
		if (sync.mode !== 'studio') return;
		const el = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-cms-editable="text"]');
		if (!el?.dataset.cmsField) return;
		previewSyncStore.setEditingField(el.dataset.cmsField);
	};

	const handleInput = (event: React.FormEvent<HTMLDivElement>) => {
		if (sync.mode !== 'studio') return;
		const el = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-cms-editable="text"]');
		if (!el?.dataset.cmsField) return;
		const multiline = el.dataset.cmsMultiline === 'true';
		const value = readEditableText(el, multiline);
		postParent({
			type: 'NAUTILUS_STUDIO_TEXT_CHANGE',
			field: el.dataset.cmsField,
			value,
		});
	};

	const handleFocusOut = (event: React.FocusEvent<HTMLDivElement>) => {
		if (sync.mode !== 'studio') return;
		const el = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-cms-editable="text"]');
		if (!el?.dataset.cmsField) return;

		// Ensure clean React DOM reconciliation after any contentEditable structural mutation (empty text / <br> / newline)
		const needsCleanRemount =
			el.dataset.cmsMultiline === 'true' ||
			el.childNodes.length !== 1 ||
			el.firstChild?.nodeType !== Node.TEXT_NODE;

		previewSyncStore.flushPending();
		if (needsCleanRemount) {
			savedScrollRef.current = { x: window.scrollX, y: window.scrollY };
			setDomGeneration((g) => g + 1);
		}
	};

	const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
		if (sync.mode !== 'studio') return;
		const el = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-cms-editable="text"]');
		if (!el) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			el.blur();
			return;
		}
		if (event.key === 'Enter' && el.dataset.cmsMultiline !== 'true') {
			event.preventDefault();
			return;
		}
		// Prevent browser splitting multi-line H1 with <div>/<p> on Enter; insert literal \n instead
		if (event.key === 'Enter' && route.kind === 'home' && el.dataset.cmsField?.startsWith('title.')) {
			event.preventDefault();
			const sel = window.getSelection();
			if (sel && sel.rangeCount > 0) {
				const range = sel.getRangeAt(0);
				range.deleteContents();
				const nl = document.createTextNode('\n');
				range.insertNode(nl);
				range.setStartAfter(nl);
				range.collapse(true);
				sel.removeAllRanges();
				sel.addRange(range);
				el.dispatchEvent(new Event('input', { bubbles: true }));
			}
		}
	};

	const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
		if (sync.mode !== 'studio') return;
		const el = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-cms-editable="text"]');
		if (!el) return;
		event.preventDefault();
		const raw = event.clipboardData.getData('text/plain');
		const clean = el.dataset.cmsMultiline === 'true' ? raw : raw.replace(/\r?\n+/g, ' ');
		const sel = window.getSelection();
		if (sel && sel.rangeCount > 0) {
			const range = sel.getRangeAt(0);
			range.deleteContents();
			const node = document.createTextNode(clean);
			range.insertNode(node);
			range.setStartAfter(node);
			range.collapse(true);
			sel.removeAllRanges();
			sel.addRange(range);
			el.dispatchEvent(new Event('input', { bubbles: true }));
		}
	};

	return (
		<div
			onClickCapture={handleCaptureClick}
			onFocusCapture={handleFocusIn}
			onInputCapture={handleInput}
			onBlurCapture={handleFocusOut}
			onKeyDownCapture={handleKeyDown}
			onPasteCapture={handlePaste}
		>
			<div key={domGeneration}>
				<ContentProvider snapshot={sync.snapshot} resolveImageUrl={resolveImageUrl}>
					<MemoryRouter initialEntries={initialEntries}>
						<RouterSync pathname={sync.pathname} />
						<PreviewCanvas sync={sync} domGeneration={domGeneration} savedScrollRef={savedScrollRef} />
					</MemoryRouter>
				</ContentProvider>
			</div>
		</div>
	);
}
