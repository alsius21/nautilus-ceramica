import React, { useCallback, useId, useRef } from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import { useContent, type Work } from '@/lib/content';
import { localeUrl } from '../../routes';

export function shopPrice(price: number | undefined, locale: Locale) {
	return price === undefined ? t(locale, 'shop.price.inquiry') : `${new Intl.NumberFormat(locale).format(price)} €`;
}

export function CartUI({ locale, items, setItems, defaultOpen = false }: {
	locale: Locale;
	items: string[];
	setItems: React.Dispatch<React.SetStateAction<string[]>>;
	defaultOpen?: boolean;
}) {
	const { works } = useContent();
	const dialog = useRef<HTMLDialogElement>(null);
	const id = useId();
	const titleId = useId();

	const dialogCallbackRef = useCallback(
		(node: HTMLDialogElement | null) => {
			dialog.current = node;
			if (node && defaultOpen && !node.open) {
				node.showModal();
			}
		},
		[defaultOpen],
	);

	const entries = items.map((itemId) => works.find((work) => work.id === itemId)).filter((work): work is Work => Boolean(work));
	const total = entries.reduce((sum, work) => sum + (work.shop.price ?? 0), 0);
	const hasInquiry = entries.some((work) => work.shop.price === undefined);
	const contactHref = localeUrl(locale, `/${t(locale, 'order.path')}/${t(locale, 'shop.contact.path')}`);

	return (
		<>
			<button className="studio-selection" type="button" aria-haspopup="dialog" aria-controls={id} onClick={() => dialog.current?.showModal()}>
				{t(locale, 'shop.cart.fab_label')} ({entries.length})
			</button>
			<dialog
				ref={dialogCallbackRef}
				id={id}
				className="studio-cart"
				aria-labelledby={titleId}
				onKeyDown={(event) => {
					if (event.key === 'Escape') event.stopPropagation();
				}}
				onClick={(event) => {
					if (event.target === event.currentTarget) dialog.current?.close();
				}}
			>
				<div className="studio-cart-content">
					<div className="cart-head">
						<h2 className="cart-title" id={titleId}>{t(locale, 'shop.cart.title')}</h2>
						<button className="studio-cart-close" type="button" onClick={() => dialog.current?.close()} aria-label={t(locale, 'shop.cart.close')}>×</button>
					</div>
					{entries.length === 0 ? <p className="cart-empty">{t(locale, 'shop.cart.empty')}</p> : (
						<>
							<ul className="cart-list">
								{entries.map((work) => (
									<li className="cart-item" key={work.id}>
										<span className="cart-item-title">{work.title[locale]}</span>
										<span className="cart-item-right">
											<span className="cart-item-price">{shopPrice(work.shop.price, locale)}</span>
											<button
												type="button"
												className="cart-item-remove"
												onClick={() => setItems((current) => current.filter((itemId) => itemId !== work.id))}
												aria-label={`${t(locale, 'shop.cart.remove_label')} ${work.title[locale]}`}
											>
												×
											</button>
										</span>
									</li>
								))}
							</ul>
							<p className="cart-total">
								{total ? `${t(locale, 'shop.cart.total')} · ${shopPrice(total, locale)}${hasInquiry ? ` + ${t(locale, 'shop.price.inquiry').toLocaleLowerCase(locale)}` : ''}` : t(locale, 'shop.price.inquiry')}
							</p>
							<div className="studio-cart-actions">
								<button type="button" className="cart-clear" onClick={() => setItems([])}>{t(locale, 'shop.cart.clear')}</button>
								<Link className="cart-cta" to={contactHref} onClick={() => dialog.current?.close()}>{t(locale, 'shop.cart.go_to_form')} →</Link>
							</div>
						</>
					)}
				</div>
			</dialog>
		</>
	);
}
