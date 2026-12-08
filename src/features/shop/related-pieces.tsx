import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import type { Work } from '@/lib/content';
import { categoryLabel } from '@/lib/shop-discovery';
import { getSlug } from '@/lib/content';
import { StudioImage } from '../../components/studio-image';
import { localeUrl } from '../../routes';

export function RelatedPieces({ pieces, category, locale }: { pieces: readonly Work[]; category?: Work['category']; locale: Locale }) {
	if (pieces.length === 0) return null;
	const copy = {
		ca: { eyebrow: 'També et pot interessar', title: 'Peces que dialoguen amb aquesta', view: 'Veure la peça' },
		es: { eyebrow: 'También te puede interesar', title: 'Piezas que dialogan con esta', view: 'Ver la pieza' },
		en: { eyebrow: 'You may also like', title: 'Pieces that speak to this one', view: 'View piece' },
	} as const;
	const labels = copy[locale];
	const heading = category
		? `${locale === 'ca' ? 'Més' : locale === 'es' ? 'Más' : 'More'} ${categoryLabel(category, locale).toLocaleLowerCase(locale)}`
		: labels.title;
	return (
		<section className="studio-related" aria-labelledby="related-title">
			<div className="studio-related-head">
				<p className="studio-kicker">{labels.eyebrow}</p>
				<h2 id="related-title">{heading}</h2>
			</div>
			<ul className="studio-related-grid">
				{pieces.map((piece) => {
					const cover = piece.images[0];
					return (
						<li className="studio-related-card" key={piece.id} data-category={piece.category}>
							<Link to={localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(piece, locale)}`)} aria-label={`${piece.title[locale]} — ${labels.view}`}>
								{cover && (
									<StudioImage
										image={cover}
										locale={locale}
										sizes="(max-width: 760px) 78vw, (max-width: 1600px) 28vw, 420px"
									/>
								)}
								<div className="studio-related-meta">
									<h3>{piece.title[locale]}</h3>
									<span className="studio-related-action">{labels.view} <span aria-hidden="true">→</span></span>
								</div>
							</Link>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
