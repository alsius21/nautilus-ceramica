import React, { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Navigate, useLocation } from 'react-router';
import App from '@/app';
import {
	ContentProvider,
	defaultSnapshot,
	type ContentImage,
	type ContentLifecycleStatus,
	type FeaturedSlot,
	type ImageUrlTarget,
	type SiteSnapshot,
} from '@/lib/content';
import { resolveRoute, type Route } from '@/routes';
import { getActiveTheme, subscribeToTheme, themeChangeEvent } from '@/theme';
import { resolvePlaceholderDataUri } from './studio-templates';
import '@/base.css';
import '@/studio.css';
import './preview-overlay.css';

export type PreviewWorkMeta = {
	status: ContentLifecycleStatus;
	showInGallery: boolean;
	shopAvailable: boolean;
	featuredSlot?: FeaturedSlot;
};

export type PreviewExhibitionMeta = {
	status: ContentLifecycleStatus;
};

export type PreviewSyncPayload = {
	type: 'NAUTILUS_PREVIEW_SYNC';
	snapshot: SiteSnapshot;
	pathname: string;
	theme: 'light' | 'dark';
	interactive: boolean;
	activeField?: string | null;
	blobUrlMap?: Record<string, string>;
	publicSiteOrigin?: string;
	mode?: 'preview' | 'studio';
	editMode?: boolean;
	reorderMode?: boolean;
	showHidden?: boolean;
	selectedEntityId?: string | null;
	workMeta?: Record<string, PreviewWorkMeta>;
	exhibitionMeta?: Record<string, PreviewExhibitionMeta>;
	isNewEntity?: boolean;
	hasZeroRealPhotos?: boolean;
};

type SyncState = Omit<PreviewSyncPayload, 'type'>;

const MULTILINE_FIELDS = [
	/^title\.(ca|es|en)$/, // on Home hero only, handled via route check
	/^description\.(ca|es|en)$/,
	/^galleryDescription\.(ca|es|en)$/,
	/^shopDescription\.(ca|es|en)$/,
	/^exhibitionsDescription\.(ca|es|en)$/,
	/^lead\.(ca|es|en)$/,
	/^s\d+\.(body|after)\.(ca|es|en)$/,
];

function isFieldMultiline(field: string, routeKind: Route['kind']): boolean {
	if (field.startsWith('title.')) {
		return routeKind === 'home';
	}
	return MULTILINE_FIELDS.some((re) => re.test(field));
}

function extractDomText(node: Node): string {
	if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
	if (!(node instanceof HTMLElement)) return '';
	if (node.tagName === 'BR') return '\n';
	let out = '';
	const isBlock = /^(DIV|P|LI)$/.test(node.tagName);
	node.childNodes.forEach((child, idx) => {
		if (isBlock && idx > 0 && out && !out.endsWith('\n')) out += '\n';
		out += extractDomText(child);
	});
	return out;
}

function readEditableText(el: HTMLElement, multiline: boolean): string {
	// Read DOM text rather than innerText so CSS text-transform: uppercase never mutates stored case
	const raw = extractDomText(el).replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n');
	if (multiline) {
		return raw.replace(/\n$/, '');
	}
	return raw.replace(/\n+/g, ' ');
}

function RouterSync({ pathname }: { pathname: string }) {
	const location = useLocation();
	if (location.pathname !== pathname) {
		return <Navigate to={pathname} replace />;
	}
	return null;
}

function clearOverlays(rootEl: HTMLElement) {
	rootEl.querySelectorAll('[data-studio-injected="true"]').forEach((node) => node.remove());
	rootEl.querySelectorAll<HTMLElement>('[data-cms-field]').forEach((el) => {
		delete el.dataset.cmsField;
		delete el.dataset.cmsLabel;
		delete el.dataset.cmsActive;
		delete el.dataset.cmsEditable;
		delete el.dataset.cmsMultiline;
		if (el.getAttribute('contenteditable') !== null) {
			el.removeAttribute('contenteditable');
		}
		el.removeAttribute('spellcheck');
	});
	rootEl.querySelectorAll<HTMLElement>('[data-studio-action]').forEach((el) => {
		delete el.dataset.studioAction;
		delete el.dataset.cmsLabel;
	});
	rootEl.querySelectorAll<HTMLElement>('[data-studio-card]').forEach((el) => {
		delete el.dataset.studioCard;
		delete el.dataset.studioEntityType;
		delete el.dataset.studioEntityId;
		delete el.dataset.studioHidden;
		delete el.dataset.studioSelected;
		delete el.dataset.studioDrop;
		delete el.dataset.studioDragging;
		el.removeAttribute('draggable');
	});
}

function applyBackofficeRegions(
	rootEl: HTMLElement,
	route: Route,
	activeField?: string | null,
) {
	const { locale } = route;
	const tag = (selector: string, field: string, label: string) => {
		const el = rootEl.querySelector<HTMLElement>(selector);
		if (!el) return;
		el.dataset.cmsField = field;
		el.dataset.cmsLabel = label;
		if (activeField && activeField === field) {
			el.dataset.cmsActive = 'true';
		}
	};
	const tagEl = (el: Element | null | undefined, field: string, label: string) => {
		if (!(el instanceof HTMLElement)) return;
		el.dataset.cmsField = field;
		el.dataset.cmsLabel = label;
		if (activeField && activeField === field) {
			el.dataset.cmsActive = 'true';
		}
	};

	switch (route.kind) {
		case 'work':
		case 'shopWork': {
			tag('.studio-piece-intro h1', `title.${locale}`, `Títol (${locale.toUpperCase()})`);
			tag(
				route.kind === 'shopWork' ? '.studio-piece-description' : '.studio-piece-intro > p:not(.studio-kicker):not(.studio-archive-date)',
				`description.${locale}`,
				`Descripció (${locale.toUpperCase()})`,
			);
			tag('.studio-piece-photos', 'photos', 'Fotografies');
			tag('.studio-piece-meta', 'shop', 'Botiga');
			tag('.studio-dimensions', 'dimensions', 'Mides');
			break;
		}
		case 'exhibition': {
			tag('.studio-archive-intro .studio-kicker', `venue.${locale}`, `Lloc (${locale.toUpperCase()})`);
			tag('.studio-archive-intro h1', `title.${locale}`, `Títol (${locale.toUpperCase()})`);
			tag('.studio-archive-intro > p:not(.studio-kicker)', `description.${locale}`, `Descripció (${locale.toUpperCase()})`);
			tag('.studio-archive-photos', 'photos', 'Fotografies');
			break;
		}
		case 'home': {
			tag('.studio-intro .studio-kicker', `eyebrow.${locale}`, 'Subtítol');
			tag('.studio-intro h1', `title.${locale}`, 'Títol portada');
			tag('.studio-intro > p:not(.studio-kicker)', `description.${locale}`, 'Descripció');
			tag('.studio-explore', `exploreCta.${locale}`, 'Botó principal');
			break;
		}
		case 'about':
		case 'legal':
		case 'cookies': {
			tag('.studio-editorial-intro .studio-kicker', `eyebrow.${locale}`, 'Etiqueta');
			tag('.studio-editorial-intro h1', `title.${locale}`, 'Títol');
			tag('.studio-editorial-intro > p:not(.studio-kicker)', `lead.${locale}`, 'Introducció');
			const clauses = rootEl.querySelectorAll('.studio-clauses .studio-clause');
			const clauseStart = route.kind === 'legal' ? 2 : 1;
			clauses.forEach((clause, idx) => {
				const num = clauseStart + idx;
				tagEl(clause.querySelector('h2'), `s${num}.title.${locale}`, `Apartat ${num} · Títol`);
				tagEl(clause.querySelector('p'), `s${num}.body.${locale}`, `Apartat ${num} · Text`);
			});
			tag('.studio-updated', `updated.${locale}`, 'Data');
			break;
		}
		case 'gallery': {
			tag('.studio-archive-intro h1', `galleryTitle.${locale}`, 'Títol Galeria');
			tag('.studio-archive-intro > p', `galleryDescription.${locale}`, 'Descripció Galeria');
			break;
		}
		case 'shop': {
			tag('.studio-shop-head h1', `shopTitle.${locale}`, 'Títol Botiga');
			tag('.studio-shop-head p', `shopDescription.${locale}`, 'Descripció Botiga');
			break;
		}
		case 'exhibitions': {
			tag('.studio-archive-intro .studio-kicker', `exhibitionsEyebrow.${locale}`, 'Etiqueta Exposicions');
			tag('.studio-archive-intro h1', `exhibitionsTitle.${locale}`, 'Títol Exposicions');
			tag('.studio-archive-intro > p:not(.studio-kicker)', `exhibitionsDescription.${locale}`, 'Descripció Exposicions');
			break;
		}
	}
}

function postParent(payload: Record<string, unknown>) {
	window.parent?.postMessage(payload, window.location.origin);
}

function setEditableAttr(el: HTMLElement) {
	try {
		el.setAttribute('contenteditable', 'plaintext-only');
		if (!el.isContentEditable) el.setAttribute('contenteditable', 'true');
	} catch {
		el.setAttribute('contenteditable', 'true');
	}
}

function createEl<K extends keyof HTMLElementTagNameMap>(
	doc: Document,
	tagName: K,
	className: string,
	text?: string,
): HTMLElementTagNameMap[K] {
	const el = doc.createElement(tagName);
	el.className = className;
	el.dataset.studioInjected = 'true';
	if (text !== undefined) el.textContent = text;
	return el;
}

function applyStudioOverlays(
	rootEl: HTMLElement,
	sync: SyncState,
	signal: AbortSignal,
) {
	const route = resolveRoute(sync.pathname, sync.snapshot);
	const { locale } = route;
	const editMode = Boolean(sync.editMode);
	const reorderMode = Boolean(sync.reorderMode);
	const canEditText = editMode && !reorderMode;
	const doc = rootEl.ownerDocument;

	const makeTextEditable = (target: Element | null | undefined, field: string, label: string) => {
		if (!(target instanceof HTMLElement)) return;
		target.dataset.cmsField = field;
		target.dataset.cmsLabel = label;
		if (sync.activeField && sync.activeField === field) {
			target.dataset.cmsActive = 'true';
		}
		if (!canEditText) return;
		target.dataset.cmsEditable = 'text';
		target.dataset.cmsMultiline = isFieldMultiline(field, route.kind) ? 'true' : 'false';
		setEditableAttr(target);
		target.setAttribute('spellcheck', 'true');
		target.setAttribute('lang', locale);
	};

	const makeActionTrigger = (target: Element | null | undefined, action: string, label: string) => {
		if (!(target instanceof HTMLElement) || !canEditText) return;
		target.dataset.studioAction = action;
		target.dataset.cmsLabel = label;
		target.addEventListener(
			'click',
			(event) => {
				event.preventDefault();
				event.stopPropagation();
				postParent({ type: 'NAUTILUS_STUDIO_ACTION', action });
			},
			{ signal },
		);
	};

	// 1. Tag editable text & action fields for current route
	if (canEditText) {
		switch (route.kind) {
			case 'home': {
				makeTextEditable(rootEl.querySelector('.studio-intro .studio-kicker'), `eyebrow.${locale}`, 'Subtítol');
				makeTextEditable(rootEl.querySelector('.studio-intro h1'), `title.${locale}`, 'Títol portada');
				makeTextEditable(rootEl.querySelector('.studio-intro > p:not(.studio-kicker)'), `description.${locale}`, 'Descripció');
				makeTextEditable(rootEl.querySelector('.studio-explore'), `exploreCta.${locale}`, 'Botó principal');
				break;
			}
			case 'gallery': {
				makeTextEditable(rootEl.querySelector('.studio-archive-intro h1'), `galleryTitle.${locale}`, 'Títol Galeria');
				makeTextEditable(rootEl.querySelector('.studio-archive-intro > p'), `galleryDescription.${locale}`, 'Descripció Galeria');
				break;
			}
			case 'shop': {
				makeTextEditable(rootEl.querySelector('.studio-shop-head h1'), `shopTitle.${locale}`, 'Títol Botiga');
				makeTextEditable(rootEl.querySelector('.studio-shop-head p'), `shopDescription.${locale}`, 'Descripció Botiga');
				break;
			}
			case 'exhibitions': {
				makeTextEditable(rootEl.querySelector('.studio-archive-intro .studio-kicker'), `exhibitionsEyebrow.${locale}`, 'Etiqueta Exposicions');
				makeTextEditable(rootEl.querySelector('.studio-archive-intro h1'), `exhibitionsTitle.${locale}`, 'Títol Exposicions');
				makeTextEditable(rootEl.querySelector('.studio-archive-intro > p:not(.studio-kicker)'), `exhibitionsDescription.${locale}`, 'Descripció Exposicions');
				break;
			}
			case 'work':
			case 'shopWork': {
				makeTextEditable(rootEl.querySelector('.studio-piece-intro h1'), `title.${locale}`, `Títol (${locale.toUpperCase()})`);
				makeTextEditable(
					rootEl.querySelector(
						route.kind === 'shopWork'
							? '.studio-piece-description'
							: '.studio-piece-intro > p:not(.studio-kicker):not(.studio-archive-date)',
					),
					`description.${locale}`,
					`Descripció (${locale.toUpperCase()})`,
				);
				makeActionTrigger(rootEl.querySelector('.studio-piece-intro .studio-kicker'), 'edit-kicker', 'Origen i data');
				makeActionTrigger(rootEl.querySelector('.studio-piece-meta'), 'edit-shop', 'Botiga i preu');
				const dimDd = rootEl.querySelector('.studio-dimensions dd');
				if (dimDd) {
					makeTextEditable(dimDd, 'dimensions', 'Mides');
				}
				makeActionTrigger(rootEl.querySelector('.studio-piece-photos'), 'edit-photos', 'Fotografies');
				makeActionTrigger(rootEl.querySelector('.studio-more-photos'), 'edit-photos', 'Més fotografies');

				if (sync.hasZeroRealPhotos) {
					const photosEl = rootEl.querySelector('.studio-piece-photos');
					if (photosEl) {
						const drop = createEl(doc, 'button', 'studio-empty-photo-drop', '+ Afegir fotografies');
						drop.type = 'button';
						drop.addEventListener(
							'click',
							(e) => {
								e.preventDefault();
								e.stopPropagation();
								postParent({ type: 'NAUTILUS_STUDIO_ACTION', action: 'edit-photos' });
							},
							{ signal },
						);
						photosEl.appendChild(drop);
					}
				}

				const anchorHost =
					rootEl.querySelector('.studio-archive-actions') ??
					rootEl.querySelector('.studio-piece-actions') ??
					rootEl.querySelector('.studio-piece-details') ??
					rootEl.querySelector('.studio-piece-intro');
				if (anchorHost) {
					const quick = createEl(doc, 'div', 'studio-piece-quick-actions');
					const btnShop = createEl(doc, 'button', 'studio-inline-ghost-btn', 'Botiga i preu / mides');
					btnShop.type = 'button';
					btnShop.addEventListener('click', () => postParent({ type: 'NAUTILUS_STUDIO_ACTION', action: 'edit-shop' }), { signal });
					const btnPhotos = createEl(doc, 'button', 'studio-inline-ghost-btn', 'Gestionar fotografies');
					btnPhotos.type = 'button';
					btnPhotos.addEventListener('click', () => postParent({ type: 'NAUTILUS_STUDIO_ACTION', action: 'edit-photos' }), { signal });
					quick.append(btnShop, btnPhotos);
					anchorHost.insertAdjacentElement('afterend', quick);
				}
				break;
			}
			case 'exhibition': {
				makeTextEditable(rootEl.querySelector('.studio-archive-intro .studio-kicker'), `venue.${locale}`, `Lloc (${locale.toUpperCase()})`);
				makeTextEditable(rootEl.querySelector('.studio-archive-intro h1'), `title.${locale}`, `Títol (${locale.toUpperCase()})`);
				makeTextEditable(rootEl.querySelector('.studio-archive-intro > p:not(.studio-kicker)'), `description.${locale}`, `Descripció (${locale.toUpperCase()})`);
				const photosEl = rootEl.querySelector('.studio-archive-photos');
				if (photosEl) {
					makeActionTrigger(photosEl, 'edit-photos', 'Fotografies');
				}
				if (sync.hasZeroRealPhotos) {
					const host = photosEl ?? rootEl.querySelector('.studio-archive-content');
					if (host) {
						const drop = createEl(doc, 'button', 'studio-empty-photo-drop', '+ Afegir fotografies de l’exposició');
						drop.type = 'button';
						drop.addEventListener(
							'click',
							(e) => {
								e.preventDefault();
								e.stopPropagation();
								postParent({ type: 'NAUTILUS_STUDIO_ACTION', action: 'edit-photos' });
							},
							{ signal },
						);
						host.appendChild(drop);
					}
				}
				const intro = rootEl.querySelector('.studio-archive-intro');
				if (intro) {
					const quick = createEl(doc, 'div', 'studio-piece-quick-actions');
					const btnUrl = createEl(doc, 'button', 'studio-inline-ghost-btn', 'Enllaç extern');
					btnUrl.type = 'button';
					btnUrl.addEventListener('click', () => postParent({ type: 'NAUTILUS_STUDIO_ACTION', action: 'edit-url' }), { signal });
					const btnPhotos = createEl(doc, 'button', 'studio-inline-ghost-btn', 'Gestionar fotografies');
					btnPhotos.type = 'button';
					btnPhotos.addEventListener('click', () => postParent({ type: 'NAUTILUS_STUDIO_ACTION', action: 'edit-photos' }), { signal });
					quick.append(btnUrl, btnPhotos);
					intro.appendChild(quick);
				}
				break;
			}
			case 'about':
			case 'legal':
			case 'cookies': {
				makeTextEditable(rootEl.querySelector('.studio-editorial-intro .studio-kicker'), `eyebrow.${locale}`, 'Etiqueta');
				makeTextEditable(rootEl.querySelector('.studio-editorial-intro h1'), `title.${locale}`, 'Títol');
				makeTextEditable(rootEl.querySelector('.studio-editorial-intro > p:not(.studio-kicker)'), `lead.${locale}`, 'Introducció');
				const clauses = rootEl.querySelectorAll('.studio-clauses .studio-clause');
				const clauseStart = route.kind === 'legal' ? 2 : 1;
				clauses.forEach((clause, idx) => {
					const num = clauseStart + idx;
					makeTextEditable(clause.querySelector('h2'), `s${num}.title.${locale}`, `Apartat ${num} · Títol`);
					const p = clause.querySelector('p');
					if (!p) return;
					if (route.kind === 'about' && (num === 2 || num === 3)) {
						const spans = p.querySelectorAll(':scope > span');
						const link = p.querySelector(':scope > a');
						if (spans[0]) makeTextEditable(spans[0], `s${num}.body.${locale}`, `Apartat ${num} · Text`);
						if (link) makeTextEditable(link, `s${num}.link.label.${locale}`, `Apartat ${num} · Text enllaç`);
						if (spans[1]) makeTextEditable(spans[1], `s${num}.after.${locale}`, `Apartat ${num} · Text final`);
					} else if (route.kind === 'legal' && num === 4) {
						const span = p.querySelector(':scope > span');
						const link = p.querySelector(':scope > a');
						if (span) makeTextEditable(span, `s4.body.${locale}`, 'Apartat 4 · Text');
						if (link) makeTextEditable(link, `s4.linkLabel.${locale}`, 'Apartat 4 · Enllaç cookies');
					} else {
						makeTextEditable(p, `s${num}.body.${locale}`, `Apartat ${num} · Text`);
					}
				});
				const updatedSpan = rootEl.querySelector('.studio-updated span');
				if (updatedSpan) {
					makeTextEditable(updatedSpan, `updated.${locale}`, 'Data d’actualització');
				} else {
					makeTextEditable(rootEl.querySelector('.studio-updated'), `updated.${locale}`, 'Data');
				}
				break;
			}
		}
	}

	// 2. Card grids (Gallery, Shop, Exhibitions): selection, status chips, hide/show visuals, drag & drop, reorder buttons, + Add
	const isCollectionRoute = route.kind === 'gallery' || route.kind === 'shop' || route.kind === 'exhibitions';
	if (isCollectionRoute && (editMode || reorderMode)) {
		const isExhibitions = route.kind === 'exhibitions';
		const entityType = isExhibitions ? 'exhibition' : 'work';

		type CardEntry = { el: HTMLElement; id: string };
		const cards: CardEntry[] = [];

		if (route.kind === 'gallery') {
			rootEl.querySelectorAll<HTMLElement>('.studio-art-grid > li.studio-art-card').forEach((card) => {
				const h2 = card.querySelector('h2[id^="gallery-piece-"]');
				const id = h2?.id?.slice('gallery-piece-'.length);
				if (id) cards.push({ el: card, id });
			});
		} else if (route.kind === 'shop') {
			rootEl.querySelectorAll<HTMLElement>('.studio-grid > article.studio-card[data-piece]').forEach((card) => {
				const id = card.dataset.piece;
				if (id) cards.push({ el: card, id });
			});
		} else {
			const exhibitionsList = Array.from(rootEl.querySelectorAll<HTMLElement>('.studio-exhibitions > article.studio-exhibit'));
			exhibitionsList.forEach((card, idx) => {
				const matched = sync.snapshot.exhibitions[idx]?.slug;
				if (matched) cards.push({ el: card, id: matched });
			});
		}

		const orderedIds = cards.map((c) => c.id);
		let draggedId: string | null = null;

		const emitReorder = (nextIds: string[]) => {
			postParent({
				type: 'NAUTILUS_STUDIO_REORDER',
				entityType,
				orderedIds: nextIds,
				scope: route.kind,
			});
		};

		cards.forEach(({ el: card, id }, index) => {
			card.dataset.studioCard = 'true';
			card.dataset.studioEntityType = entityType;
			card.dataset.studioEntityId = id;
			if (sync.selectedEntityId === id) {
				card.dataset.studioSelected = 'true';
			}

			// Disable native inner image ghost drag so the card drags cleanly
			card.querySelectorAll('img').forEach((img) => {
				img.setAttribute('draggable', 'false');
			});

			// Badges & hidden state
			const badges: string[] = [];
			let isHidden = false;
			if (!isExhibitions) {
				const meta = sync.workMeta?.[id];
				if (meta) {
					if (meta.status === 'draft') {
						badges.push('Esborrany');
						isHidden = true;
					} else if (meta.status === 'archived') {
						badges.push('Oculta / Arxivada');
						isHidden = true;
					} else if (route.kind === 'gallery' && !meta.showInGallery) {
						badges.push('Oculta de galeria');
						isHidden = true;
					}
					if (meta.featuredSlot === 'primary') badges.push('Portada 1');
					if (meta.featuredSlot === 'secondary') badges.push('Portada 2');
				}
			} else {
				const meta = sync.exhibitionMeta?.[id];
				if (meta) {
					if (meta.status === 'draft') {
						badges.push('Esborrany');
						isHidden = true;
					} else if (meta.status === 'archived') {
						badges.push('Oculta / Arxivada');
						isHidden = true;
					}
				}
			}
			if (isHidden) {
				card.dataset.studioHidden = 'true';
			}
			if (badges.length > 0) {
				const chips = createEl(doc, 'div', 'studio-status-chips');
				badges.forEach((b) => {
					chips.appendChild(createEl(doc, 'span', 'studio-status-chip', b));
				});
				card.appendChild(chips);
			}

			// Drag & drop handlers
			card.setAttribute('draggable', 'true');
			card.addEventListener(
				'dragstart',
				(event) => {
					draggedId = id;
					card.dataset.studioDragging = 'true';
					if (event.dataTransfer) {
						event.dataTransfer.effectAllowed = 'move';
						event.dataTransfer.setData('text/plain', id);
					}
				},
				{ signal },
			);
			card.addEventListener(
				'dragover',
				(event) => {
					event.preventDefault();
					const activeSource = draggedId;
					if (activeSource === id) return;
					if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
					const rect = card.getBoundingClientRect();
					const midX = rect.left + rect.width / 2;
					const before = event.clientX <= midX;
					card.dataset.studioDrop = before ? 'before' : 'after';
				},
				{ signal },
			);
			card.addEventListener(
				'dragleave',
				() => {
					delete card.dataset.studioDrop;
				},
				{ signal },
			);
			card.addEventListener(
				'drop',
				(event) => {
					event.preventDefault();
					const placeBefore = card.dataset.studioDrop === 'before';
					delete card.dataset.studioDrop;
					const sourceId = draggedId || event.dataTransfer?.getData('text/plain') || '';
					draggedId = null;
					if (!sourceId || sourceId === id || !orderedIds.includes(sourceId)) return;
					const remaining = orderedIds.filter((x) => x !== sourceId);
					const targetIdx = remaining.indexOf(id);
					if (targetIdx < 0) return;
					remaining.splice(placeBefore ? targetIdx : targetIdx + 1, 0, sourceId);
					emitReorder(remaining);
				},
				{ signal },
			);
			card.addEventListener(
				'dragend',
				() => {
					draggedId = null;
					rootEl.querySelectorAll<HTMLElement>('[data-studio-drop], [data-studio-dragging]').forEach((n) => {
						delete n.dataset.studioDrop;
						delete n.dataset.studioDragging;
					});
				},
				{ signal },
			);

			// Reorder mode explicit accessible buttons
			if (reorderMode) {
				const bar = createEl(doc, 'div', 'studio-reorder-bar');
				const prevBtn = createEl(doc, 'button', 'studio-reorder-btn', '←');
				prevBtn.type = 'button';
				prevBtn.disabled = index === 0;
				prevBtn.setAttribute('aria-label', `Moure abans: ${id}`);
				prevBtn.addEventListener(
					'click',
					(event) => {
						event.preventDefault();
						event.stopPropagation();
						if (index === 0) return;
						const next = [...orderedIds];
						[next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
						emitReorder(next);
					},
					{ signal },
				);
				const pos = createEl(doc, 'span', 'studio-reorder-pos', `#${index + 1}`);
				const nextBtn = createEl(doc, 'button', 'studio-reorder-btn', '→');
				nextBtn.type = 'button';
				nextBtn.disabled = index === orderedIds.length - 1;
				nextBtn.setAttribute('aria-label', `Moure després: ${id}`);
				nextBtn.addEventListener(
					'click',
					(event) => {
						event.preventDefault();
						event.stopPropagation();
						if (index >= orderedIds.length - 1) return;
						const next = [...orderedIds];
						[next[index], next[index + 1]] = [next[index + 1]!, next[index]!];
						emitReorder(next);
					},
					{ signal },
				);
				bar.append(prevBtn, pos, nextBtn);
				card.appendChild(bar);
			}

			// Card click in Edit mode selects card (double click opens page)
			if (editMode && !reorderMode) {
				card.addEventListener(
					'click',
					(event) => {
						const t = event.target as HTMLElement | null;
						if (t?.closest('[data-studio-injected="true"]')) return;
						event.preventDefault();
						event.stopPropagation();
						postParent({ type: 'NAUTILUS_STUDIO_SELECT_ENTITY', entityType, id });
					},
					{ signal },
				);
				card.addEventListener(
					'dblclick',
					(event) => {
						const link = card.querySelector<HTMLAnchorElement>('a[href]');
						if (!link) return;
						event.preventDefault();
						event.stopPropagation();
						const pathname = new URL(link.href, window.location.origin).pathname;
						postParent({ type: 'NAUTILUS_PREVIEW_NAVIGATE', pathname });
					},
					{ signal },
				);
			}
		});

		// Inject + Afegir obra / + Afegir exposició directly on the collection canvas
		if (editMode && !reorderMode) {
			if (!isExhibitions) {
				const grid =
					rootEl.querySelector('.studio-art-grid') ??
					rootEl.querySelector('.studio-grid');
				if (grid) {
					const tagName = route.kind === 'gallery' ? 'li' : 'article';
					const addItem = createEl(doc, tagName, 'studio-add-card-wrap');
					const btn = createEl(doc, 'button', 'studio-add-card');
					btn.type = 'button';
					btn.innerHTML = `<span class="studio-add-plus" aria-hidden="true">+</span><span>Afegir obra</span><small>Escollir plantilla i editar en directe</small>`;
					btn.addEventListener(
						'click',
						() => postParent({ type: 'NAUTILUS_STUDIO_ADD', entityType: 'work', fromRoute: route.kind }),
						{ signal },
					);
					addItem.appendChild(btn);
					grid.prepend(addItem);
				} else {
					const host = rootEl.querySelector('.studio-archive-content') ?? rootEl.querySelector('.studio-catalog');
					if (host) {
						const btn = createEl(doc, 'button', 'studio-add-card studio-add-card-standalone');
						btn.type = 'button';
						btn.innerHTML = `<span class="studio-add-plus" aria-hidden="true">+</span><span>Afegir obra</span><small>Escollir plantilla i editar en directe</small>`;
						btn.addEventListener(
							'click',
							() => postParent({ type: 'NAUTILUS_STUDIO_ADD', entityType: 'work', fromRoute: route.kind }),
							{ signal },
						);
						host.appendChild(btn);
					}
				}
			} else {
				const intro = rootEl.querySelector('.studio-exhibitions .studio-archive-intro');
				if (intro) {
					const btn = createEl(doc, 'button', 'studio-add-exhibition-btn');
					btn.type = 'button';
					btn.innerHTML = `<span aria-hidden="true">+</span> Afegir exposició`;
					btn.addEventListener(
						'click',
						() => postParent({ type: 'NAUTILUS_STUDIO_ADD', entityType: 'exhibition', fromRoute: route.kind }),
						{ signal },
					);
					intro.insertAdjacentElement('afterend', btn);
				}
			}
		}
	}
}

const previewSyncStore = (() => {
	let currentSync: SyncState | null = null;
	let pendingSync: SyncState | null = null;
	let editingField: string | null = null;
	let unsubscribeTheme: (() => void) | null = null;
	const listeners = new Set<() => void>();

	const notify = () => {
		for (const listener of listeners) listener();
	};

	const applyDocumentFlags = (next: SyncState) => {
		const root = document.documentElement;
		if (root.dataset.theme !== next.theme) {
			root.dataset.theme = next.theme;
			window.dispatchEvent(new Event(themeChangeEvent));
		}
		if (next.mode === 'studio') {
			root.dataset.studioMode = 'true';
			if (next.isNewEntity) {
				root.dataset.studioNewEntity = 'true';
			} else {
				delete root.dataset.studioNewEntity;
			}
		} else {
			delete root.dataset.studioMode;
			delete root.dataset.studioNewEntity;
		}
	};

	const onMessage = (event: MessageEvent<unknown>) => {
		if (event.origin !== window.location.origin) return;
		const data = event.data as PreviewSyncPayload | null;
		if (!data || data.type !== 'NAUTILUS_PREVIEW_SYNC') return;
		const next: SyncState = {
			snapshot: data.snapshot ?? defaultSnapshot,
			pathname: data.pathname || '/',
			theme: data.theme === 'dark' ? 'dark' : 'light',
			interactive: Boolean(data.interactive),
			activeField: data.activeField ?? null,
			blobUrlMap: data.blobUrlMap ?? {},
			publicSiteOrigin: data.publicSiteOrigin ?? 'https://nautilusceramica.com',
			mode: data.mode ?? 'preview',
			editMode: Boolean(data.editMode),
			reorderMode: Boolean(data.reorderMode),
			showHidden: Boolean(data.showHidden),
			selectedEntityId: data.selectedEntityId ?? null,
			workMeta: data.workMeta,
			exhibitionMeta: data.exhibitionMeta,
			isNewEntity: Boolean(data.isNewEntity),
			hasZeroRealPhotos: Boolean(data.hasZeroRealPhotos),
		};

		applyDocumentFlags(next);

		if (
			editingField !== null &&
			currentSync &&
			currentSync.pathname === next.pathname &&
			currentSync.theme === next.theme &&
			currentSync.mode === next.mode &&
			currentSync.editMode === next.editMode &&
			currentSync.reorderMode === next.reorderMode &&
			currentSync.isNewEntity === next.isNewEntity
		) {
			pendingSync = next;
			return;
		}
		pendingSync = null;
		currentSync = next;
		notify();
	};

	return {
		subscribe(listener: () => void) {
			if (listeners.size === 0) {
				window.addEventListener('message', onMessage);
				unsubscribeTheme = subscribeToTheme(() => {
					if (!currentSync || currentSync.mode !== 'studio') return;
					const active = getActiveTheme();
					if (active !== currentSync.theme) {
						postParent({ type: 'NAUTILUS_STUDIO_THEME_CHANGE', theme: active });
					}
				});
				postParent({ type: 'NAUTILUS_PREVIEW_READY' });
			}
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
				if (listeners.size === 0) {
					window.removeEventListener('message', onMessage);
					unsubscribeTheme?.();
					unsubscribeTheme = null;
				}
			};
		},
		getSnapshot() {
			return currentSync;
		},
		setEditingField(field: string | null) {
			editingField = field;
		},
		flushPending() {
			editingField = null;
			if (!pendingSync) return;
			currentSync = pendingSync;
			pendingSync = null;
			notify();
		},
	};
})();

function PreviewShell() {
	const sync = useSyncExternalStore(
		previewSyncStore.subscribe,
		previewSyncStore.getSnapshot,
		() => null,
	);

	if (!sync) {
		return <main className="studio-page" aria-busy="true" />;
	}

	return <PreviewDocument sync={sync} />;
}

function PreviewCanvas({
	sync,
	domGeneration,
	savedScrollRef,
}: {
	sync: SyncState;
	domGeneration: number;
	savedScrollRef: React.MutableRefObject<{ x: number; y: number } | null>;
}) {
	const location = useLocation();
	const canvasRef = useCallback(
		(rootEl: HTMLDivElement | null) => {
			if (!rootEl) return;
			if (savedScrollRef.current) {
				window.scrollTo(savedScrollRef.current.x, savedScrollRef.current.y);
				savedScrollRef.current = null;
			}
			if (location.pathname !== sync.pathname) return;
			const controller = new AbortController();
			const id = window.requestAnimationFrame(() => {
				clearOverlays(rootEl);
				if (sync.mode === 'studio') {
					applyStudioOverlays(rootEl, sync, controller.signal);
				} else if (sync.interactive) {
					const route = resolveRoute(sync.pathname, sync.snapshot);
					applyBackofficeRegions(rootEl, route, sync.activeField);
				}
			});
			return () => {
				window.cancelAnimationFrame(id);
				controller.abort();
			};
		},
		[sync, domGeneration, location.pathname, savedScrollRef],
	);

	return (
		<div ref={canvasRef}>
			<App />
		</div>
	);
}

function PreviewDocument({ sync }: { sync: SyncState }) {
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

const mount = document.getElementById('preview-root');
if (mount) {
	createRoot(mount).render(<PreviewShell />);
}
