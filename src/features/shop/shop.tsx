import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { SHOP_DISABLED_BY_ENV } from '@/consts';
import { t, type Locale } from '@/i18n';
import { getHome, getSlug, useContent, type ContentImage, type Work } from '@/lib/content';
import { categoryLabel, normalizeSearch, PIECE_CATEGORIES, PIECE_SIZES, sizeLabel } from '@/lib/shop-discovery';
import { Footer } from '../../components/footer';
import { StudioHeader } from '../../components/studio-header';
import { StudioImage } from '../../components/studio-image';
import { localeUrl } from '../../routes';
import { useCart } from './cart-store';
import { CartUI, shopPrice } from './cart-ui';

type TKey = Parameters<typeof t>[1];

type ShopCard = {
	id: string;
	title: string;
	status: string;
	statusLabel: string;
	price?: number;
	category: string;
	size: string;
	search: string;
	href: string;
	image?: ContentImage;
};

function shopCards(locale: Locale, availableWorks: readonly Work[]): ShopCard[] {
	return [...availableWorks]
		.reverse()
		.map((work) => {
			const title = work.title[locale];
			const description = work.description[locale];
			const tags = work.tags?.[locale] ?? '';
			const category = work.category ?? '';
			const size = work.size ?? '';
			const search = normalizeSearch(
				`${title} ${description} ${tags} ${category ? categoryLabel(category, locale) : ''} ${size ? sizeLabel(size, locale) : ''}`,
			);
			return {
				id: work.id,
				title,
				status: work.shop.status,
				statusLabel: t(locale, `shop.status.${work.shop.status}` as TKey),
				price: work.shop.price,
				category,
				size,
				search,
				href: localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(work, locale)}`),
				image: work.images[0],
			};
		});
}

const COUNT_LABELS: Record<Locale, (count: number) => string> = {
	ca: (count) => `${count} ${count === 1 ? 'peça' : 'peces'}`,
	es: (count) => `${count} ${count === 1 ? 'pieza' : 'piezas'}`,
	en: (count) => `${count} ${count === 1 ? 'piece' : 'pieces'}`,
};

const FILTER_COPY = {
	ca: { search: 'Cerca una peça', all: 'Totes', category: 'Categoria', size: 'Mida', empty: 'No hem trobat cap peça amb aquests criteris.' },
	es: { search: 'Busca una pieza', all: 'Todas', category: 'Categoría', size: 'Tamaño', empty: 'No hemos encontrado ninguna pieza con estos criterios.' },
	en: { search: 'Find a piece', all: 'All', category: 'Category', size: 'Size', empty: 'No pieces match these criteria.' },
};

export function Shop({ locale }: { locale: Locale }) {
	const snapshot = useContent();
	const copyText = getHome(locale, snapshot);
	const shopEnabled = !SHOP_DISABLED_BY_ENV && snapshot.studio.shopEnabled;
	const availableWorks = useMemo(() => snapshot.works.filter((work) => work.shop.available), [snapshot.works]);
	const presentCategories = useMemo(
		() => PIECE_CATEGORIES.filter((category) => availableWorks.some((work) => work.category === category)),
		[availableWorks],
	);
	const presentSizes = useMemo(
		() => PIECE_SIZES.filter((size) => availableWorks.some((work) => work.size === size)),
		[availableWorks],
	);
	const cards = useMemo(() => shopCards(locale, availableWorks), [locale, availableWorks]);
	const cart = useCart();
	const copy = FILTER_COPY[locale];
	const [searchParams, setSearchParams] = useSearchParams();

	const query = searchParams.get('q') ?? '';
	const rawCategory = searchParams.get('category') ?? '';
	const category = presentCategories.includes(rawCategory as (typeof presentCategories)[number]) ? rawCategory : '';
	const rawSize = searchParams.get('size') ?? '';
	const size = presentSizes.includes(rawSize as (typeof presentSizes)[number]) ? rawSize : '';

	const apply = (next: { q: string; category: string; size: string }) => {
		const updated = new URLSearchParams(searchParams);
		for (const [key, value] of Object.entries(next)) {
			if (value) updated.set(key, value);
			else updated.delete(key);
		}
		setSearchParams(updated, { replace: true });
	};

	const normalized = normalizeSearch(query);
	const visible = cards.filter((card) =>
		(!normalized || card.search.includes(normalized)) &&
		(!category || card.category === category) &&
		(!size || card.size === size),
	);
	const hasFilters = Boolean(query || category || size);

	return (
		<main className="studio-page studio-shop">
			<StudioHeader
				locale={locale}
				section="shop"
				languageTarget={(code) => localeUrl(code, `/${t(code, 'shop.path')}`)}
				selection={shopEnabled && <CartUI locale={locale} items={cart.items} setItems={cart.setItems} />}
			/>
			<div className="studio-catalog">
				<div className="studio-shop-head">
					<div>
						<h1>{copyText.shopTitle}</h1>
						<p>{copyText.shopDescription}</p>
					</div>
					{cards.length > 0 && (
						<form className="studio-filters" role="search" onSubmit={(event) => event.preventDefault()}>
							<label className="studio-search">
								<span className="sr-only">{copy.search}</span>
								<input
									type="search"
									name="q"
									value={query}
									placeholder={copy.search}
									autoComplete="off"
									onChange={(event) => apply({ q: event.target.value, category, size })}
								/>
							</label>
							<div className="studio-filter-options">
								<button
									type="button"
									className="studio-filter-all"
									data-active={!hasFilters}
									onClick={() => apply({ q: '', category: '', size: '' })}
								>
									{copy.all}
								</button>
								<label className="studio-filter-select" data-active={Boolean(category)}>
									<span className="sr-only">{copy.category}</span>
									<select name="category" value={category} onChange={(event) => apply({ q: query, category: event.target.value, size })}>
										<option value="">{copy.category}</option>
										{presentCategories.map((option) => <option value={option} key={option}>{categoryLabel(option, locale)}</option>)}
									</select>
								</label>
								<label className="studio-filter-select" data-active={Boolean(size)}>
									<span className="sr-only">{copy.size}</span>
									<select name="size" value={size} disabled={presentSizes.length === 0} onChange={(event) => apply({ q: query, category, size: event.target.value })}>
										<option value="">{copy.size}</option>
										{presentSizes.map((option) => <option value={option} key={option}>{sizeLabel(option, locale)}</option>)}
									</select>
								</label>
							</div>
						</form>
					)}
				</div>
				{!shopEnabled && <p className="studio-count" role="status">{snapshot.studio.shopDisabledDescription[locale]}</p>}
				{cards.length === 0 ? <p className="studio-count">{t(locale, 'shop.empty')}</p> : (
					<>
						<p className="studio-count" role="status">{COUNT_LABELS[locale](visible.length)}</p>
						{visible.length === 0 ? (
							<p className="studio-filter-empty">{copy.empty}</p>
						) : (
							<section className="studio-grid" aria-label={copyText.shopTitle}>
								{visible.map((card, index) => (
									<article key={card.id} className="studio-card" data-piece={card.id} data-category={card.category}>
										<Link to={card.href}>
											{card.image && (
												<StudioImage
													image={card.image}
													locale={locale}
													priority={index === 0}
													sizes="(max-width: 760px) 65vw, (max-width: 1600px) 24vw, 380px"
												/>
											)}
											<h2>{card.title}</h2>
											<div className="studio-card-meta">
												<span>{shopEnabled && card.status === 'inquiry' ? t(locale, 'studio.price_inquiry') : card.statusLabel}</span>
												{shopEnabled && card.price !== undefined && <span className="studio-card-price">{shopPrice(card.price, locale)}</span>}
											</div>
										</Link>
									</article>
								))}
							</section>
						)}
					</>
				)}
			</div>
			<Footer locale={locale} studio />
		</main>
	);
}
