import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { SHOP_DISABLED_BY_ENV } from '@/consts';
import { t, type Locale } from '@/i18n';
import { useContent, type Work } from '@/lib/content';
import { Footer } from '../../components/Footer';
import { StudioHeader } from '../../components/StudioHeader';
import { localeUrl } from '../../routes';
import { useCart } from './cart-store';
import { InquiryForm } from './InquiryForm';

export function ShopContact({ locale }: { locale: Locale }) {
	const { works, studio } = useContent();
	const shopEnabled = !SHOP_DISABLED_BY_ENV && studio.shopEnabled;
	const shopHref = localeUrl(locale, `/${t(locale, 'shop.path')}`);
	const navigate = useNavigate();
	const cart = useCart();
	const selected = cart.items.map((id) => works.find((work) => work.id === id)).filter((work): work is Work => Boolean(work));

	useEffect(() => {
		if (!shopEnabled) navigate(shopHref, { replace: true });
	}, [shopEnabled, shopHref, navigate]);

	return (
		<main className="studio-page studio-request">
			<StudioHeader
				locale={locale}
				section="shop"
				detail
				languageTarget={(code) => localeUrl(code, `/${t(code, 'order.path')}/${t(code, 'shop.contact.path')}`)}
			/>
			<div className="studio-back">
				<Link to={shopHref}><span aria-hidden="true">←</span> {t(locale, 'shop.contact.back')}</Link>
			</div>
			{shopEnabled ? (
				<article className="studio-request-layout">
					<div className="studio-request-intro">
						<header className="studio-archive-intro">
							<h1>{t(locale, 'shop.form.title')}</h1>
							{selected.length > 0 && <p>{t(locale, 'shop.form.lead')}</p>}
						</header>
						<section className="studio-request-selection" aria-labelledby="request-selection">
							<div className="studio-request-selection-head">
								<h2 id="request-selection">{t(locale, 'shop.cart.title')}</h2>
								{selected.length > 0 && <button className="cart-clear" type="button" onClick={() => cart.setItems([])}>{t(locale, 'shop.cart.clear')}</button>}
							</div>
							{selected.length > 0 ? (
								<ul className="studio-request-items">
									{selected.map((work) => <li key={work.id}>{work.title[locale]}</li>)}
								</ul>
							) : <p>{t(locale, 'shop.cart.empty')}</p>}
						</section>
					</div>
					<InquiryForm locale={locale} selected={selected} onSuccess={() => cart.setItems([])} />
				</article>
			) : (
				<article className="studio-request-layout">
					<header className="studio-archive-intro">
						<h1>{studio.shopDisabledTitle[locale]}</h1>
						<p>{studio.shopDisabledDescription[locale]}</p>
						<a className="studio-archive-link" href={studio.instagramUrl} target="_blank" rel="noopener noreferrer">Instagram <span aria-hidden="true">↗</span></a>
					</header>
				</article>
			)}
			<Footer locale={locale} studio />
		</main>
	);
}
