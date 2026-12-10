import type { Route } from '@/routes';
import { createEl, isFieldMultiline, setEditableAttr } from './preview-dom-utils';
import { postParent } from './preview-sync-store';
import type { SyncState } from './preview-types';

export function applyStudioTextOverlays(
	rootEl: HTMLElement,
	sync: SyncState,
	route: Route,
	signal: AbortSignal,
) {
	const { locale } = route;
	const doc = rootEl.ownerDocument;

	const makeTextEditable = (target: Element | null | undefined, field: string, label: string) => {
		if (!(target instanceof HTMLElement)) return;
		target.dataset.cmsField = field;
		target.dataset.cmsLabel = label;
		if (sync.activeField && sync.activeField === field) {
			target.dataset.cmsActive = 'true';
		}
		target.dataset.cmsEditable = 'text';
		target.dataset.cmsMultiline = isFieldMultiline(field, route.kind) ? 'true' : 'false';
		setEditableAttr(target);
		target.setAttribute('spellcheck', 'true');
		target.setAttribute('lang', locale);
	};

	const makeActionTrigger = (target: Element | null | undefined, action: string, label: string) => {
		if (!(target instanceof HTMLElement)) return;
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
