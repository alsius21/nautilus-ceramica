import React from 'react';
import { Link } from 'react-router';
import { SHOP_DISABLED_BY_ENV } from '@/consts';
import { t, type Locale } from '@/i18n';
import { getSlug, useContent, type Work } from '@/lib/content';
import { getRelatedWorks } from '@/lib/shop-discovery';
import { Footer } from '../../components/footer';
import { MorePiecePhotos, PiecePhotos } from '../../components/piece-photos';
import { ShareButton } from '../../components/share-button';
import { StudioHeader } from '../../components/studio-header';
import { localeUrl } from '../../routes';
import { useCart } from './cart-store';
import { CartUI, shopPrice } from './cart-ui';
import { RelatedPieces } from './related-pieces';

type TKey = Parameters<typeof t>[1];

export function ShopJournal({ locale, work }: { locale: Locale; work: Work }) {
	const { works, studio } = useContent();
	const shopEnabled = !SHOP_DISABLED_BY_ENV && studio.shopEnabled;
	const title = work.title[locale];
	const description = work.description[locale];
	const shop = work.shop;
	const related = getRelatedWorks(work, works);
	const cart = useCart();
	const added = cart.items.includes(work.id);
	const [front, secondary, ...remaining] = work.images;
	const canSelect = shopEnabled && shop.status !== 'sold' && shop.status !== 'reserved';

	return (
		<main className="studio-page studio-detail">
			<StudioHeader
				locale={locale}
				section="shop"
				detail
				languageTarget={(code) => localeUrl(code, `/${t(code, 'shop.path')}/${t(code, 'shop.article.path')}/${getSlug(work, code)}`)}
				selection={shopEnabled && <CartUI locale={locale} items={cart.items} setItems={cart.setItems} />}
			/>
			<div className="studio-back">
				<Link to={localeUrl(locale, `/${t(locale, 'shop.path')}`)}><span aria-hidden="true">←</span> {t(locale, 'nav.shop')}</Link>
			</div>
			<article className="studio-piece" data-piece={work.id} data-category={work.category}>
				<header className="studio-piece-intro">
					<p className="studio-kicker">{work.made === 'hoji' ? t(locale, 'studio.hoji') : t(locale, 'work.made.llotja')}</p>
					<h1>{title}</h1>
					<div className="studio-piece-meta">
						{shopEnabled && shop.price !== undefined && <span className="studio-piece-price">{shopPrice(shop.price, locale)}</span>}
						<span className="studio-piece-status" data-status={shop.status}>{t(locale, `shop.status.${shop.status}` as TKey)}</span>
					</div>
				</header>
				<PiecePhotos locale={locale} front={front} secondary={secondary} category={work.category} />
				<div className="studio-piece-details">
					<p className="studio-piece-description">{description}</p>
					{canSelect && (
						<>
							<div className="studio-piece-cta">
								<button type="button" className="studio-add" onClick={() => cart.toggle(work.id)} aria-pressed={added}>
									{t(locale, added ? 'studio.remove' : 'studio.add')}
								</button>
								{added && (
									<Link className="studio-go-to-form" to={localeUrl(locale, `/${t(locale, 'order.path')}/${t(locale, 'shop.contact.path')}`)}>
										{t(locale, 'shop.cart.go_to_form')} <span aria-hidden="true">→</span>
									</Link>
								)}
							</div>
							<p className="studio-piece-note">{t(locale, 'studio.selection_note')}</p>
						</>
					)}
					{shop.dimensions && (
						<dl className="studio-dimensions">
							<dt>{t(locale, 'shop.detail.dimensions')}</dt>
							<dd>{shop.dimensions}</dd>
						</dl>
					)}
					<div className="studio-piece-actions">
						<ShareButton title={title} text={description} locale={locale} />
						<Link to={localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(work, locale)}`)}>{t(locale, 'gallery.view_in_gallery')} →</Link>
					</div>
				</div>
			</article>
			<MorePiecePhotos locale={locale} images={remaining} />
			{related.length > 0 && <RelatedPieces pieces={related} category={work.category} locale={locale} />}
			<Footer locale={locale} studio />
		</main>
	);
}
