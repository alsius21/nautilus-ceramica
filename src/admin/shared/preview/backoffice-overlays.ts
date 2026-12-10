import type { Route } from '@/routes';

export function applyBackofficeRegions(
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
