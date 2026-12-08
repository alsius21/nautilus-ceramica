import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from './utils';

export type AlertTone = 'ok' | 'warn' | 'error' | 'info';

const TONE_STYLES: Record<AlertTone, string> = {
	ok: 'border-emerald-700/20 bg-status-ok-bg text-status-ok-ink',
	warn: 'border-amber-700/25 bg-status-warn-bg text-status-warn-ink',
	error: 'border-red-700/20 bg-status-error-bg text-status-error-ink',
	info: 'border-border bg-card text-foreground',
};

function ToneIcon({ tone }: { tone: AlertTone }) {
	if (tone === 'ok') return <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />;
	if (tone === 'warn') return <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />;
	if (tone === 'error') return <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />;
	return <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />;
}

export function Alert({
	tone = 'info',
	className,
	children,
	role,
	...props
}: React.ComponentProps<'div'> & { tone?: AlertTone }) {
	return (
		<div
			data-slot="alert"
			data-tone={tone}
			role={role ?? (tone === 'error' ? 'alert' : 'status')}
			aria-live={tone === 'error' ? 'assertive' : 'polite'}
			className={cn(
				'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
				TONE_STYLES[tone],
				className,
			)}
			{...props}
		>
			<div className="flex min-w-0 items-start gap-2.5">
				<ToneIcon tone={tone} />
				<div className="min-w-0 leading-relaxed">{children}</div>
			</div>
		</div>
	);
}
