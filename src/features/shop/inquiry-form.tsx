import React, { startTransition, useActionState } from 'react';
import { INQUIRY_ENDPOINT, TURNSTILE_SITE_KEY } from '@/consts';
import { t, type Locale } from '@/i18n';
import { getSlug, type Work } from '@/lib/content';
import { useTurnstile } from './use-turnstile';

type InquiryState = {
	feedback: string;
	tone: 'error' | 'success';
};

export function InquiryForm({ locale, selected, onSuccess }: { locale: Locale; selected: Work[]; onSuccess: () => void }) {
	const endpoint = INQUIRY_ENDPOINT;
	const siteKey = TURNSTILE_SITE_KEY;
	const selectedLabels = selected.map((work) => `${work.title[locale]} — ${getSlug(work, locale)}`);

	const turnstile = useTurnstile({
		siteKey,
		locale,
		shouldActivate: selected.length > 0,
	});

	const [state, submitAction, isPending] = useActionState<
		InquiryState,
		{ form: HTMLFormElement; body: FormData }
	>(
		async (_prev, { form, body }) => {
			if (!selected.length) {
				return { tone: 'error', feedback: t(locale, 'shop.form.validation_pieces') };
			}
			if (!endpoint || endpoint.includes('xplaceholder')) {
				return { tone: 'error', feedback: t(locale, 'shop.form.error') };
			}
			try {
				let activeToken = turnstile.token;
				if (siteKey && !activeToken) {
					turnstile.markInteracted();
					activeToken = await turnstile.waitForToken();
				}
				if (siteKey && !activeToken) {
					return { tone: 'error', feedback: t(locale, 'shop.form.validation_turnstile') };
				}
				if (activeToken) body.set('cf-turnstile-response', activeToken);
				const response = await fetch(endpoint, { method: 'POST', body, headers: { Accept: 'application/json' } });
				if (!response.ok) throw new Error('form');
				form.reset();
				turnstile.reset();
				onSuccess();
				return { tone: 'success', feedback: t(locale, 'shop.form.success') };
			} catch {
				turnstile.reset();
				return { tone: 'error', feedback: t(locale, 'shop.form.error') };
			}
		},
		{ feedback: '', tone: 'error' },
	);

	const visibleFeedback =
		turnstile.token && state.feedback === t(locale, 'shop.form.validation_turnstile')
			? ''
			: state.feedback;

	const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = event.currentTarget;
		const body = new FormData(form);
		startTransition(() => {
			submitAction({ form, body });
		});
	};

	return (
		<form
			className="studio-inquiry"
			id="inquiry"
			onSubmit={onSubmit}
			onFocus={turnstile.markInteracted}
			onPointerEnter={turnstile.markInteracted}
			aria-busy={isPending}
		>
			<input type="text" name="_gotcha" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
			<input type="hidden" name="_subject" value={`[Nautilus] Interès — ${selectedLabels.join(', ')}`} />
			<input type="hidden" name="_language" value={locale} />
			<input type="hidden" name="pieces" value={selectedLabels.join(', ')} />
			<div className="studio-inquiry-pair">
				<div className="studio-inquiry-field">
					<label htmlFor="inquiry-name">{t(locale, 'shop.form.name_label')}</label>
					<input id="inquiry-name" name="name" type="text" autoComplete="name" required />
				</div>
				<div className="studio-inquiry-field">
					<label htmlFor="inquiry-email">{t(locale, 'shop.form.email_label')}</label>
					<input id="inquiry-email" name="email" type="email" autoComplete="email" required />
				</div>
			</div>
			<div className="studio-inquiry-field">
				<label htmlFor="inquiry-message">{t(locale, 'shop.form.message_label')}</label>
				<textarea id="inquiry-message" name="message" rows={5} placeholder={t(locale, 'shop.form.message_placeholder')} />
			</div>
			<div className="studio-inquiry-actions">
				{siteKey && <div ref={turnstile.containerRef} className="studio-turnstile" />}
				<button className="studio-add" type="submit" disabled={isPending}>{isPending ? '…' : t(locale, 'shop.form.submit')}</button>
			</div>
			<p className="studio-inquiry-note">{t(locale, 'shop.form.privacy')}</p>
			<p className="studio-inquiry-feedback" data-tone={visibleFeedback ? state.tone : undefined} role="status" aria-live="polite">
				{visibleFeedback}
			</p>
		</form>
	);
}
