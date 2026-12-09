import React from 'react';
import { X } from 'lucide-react';
import { Alert } from '../../ui/alert';
import { Button } from '../../ui/button';

export function StudioFloatingStatus({
	isDevicePreview,
	viewportLabel,
	onResetFullScreen,
	banner,
	loadErrorMessage,
	onDismissBanner,
}: {
	isDevicePreview: boolean;
	viewportLabel: string;
	onResetFullScreen: () => void;
	banner: { text: string; tone: 'ok' | 'error' | 'warn' } | null;
	loadErrorMessage: string | null;
	onDismissBanner: () => void;
}) {
	if (!isDevicePreview && !banner && !loadErrorMessage) return null;

	return (
		<div className="pointer-events-none fixed top-3 inset-x-0 z-30 flex flex-col items-center gap-2 px-3">
			{isDevicePreview && (
				<div
					role="region"
					aria-label="Vista prèvia de dispositiu"
					className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-border bg-card/95 px-3.5 py-1.5 text-xs shadow-lg backdrop-blur-md"
				>
					<span className="font-medium text-foreground">{viewportLabel}</span>
					<Button variant="outline" size="xs" onClick={onResetFullScreen}>
						Tornar a pantalla sencera
					</Button>
				</div>
			)}

			{(banner || loadErrorMessage) && (
				<Alert
					tone={banner ? banner.tone : 'error'}
					className="pointer-events-auto w-full max-w-xl shadow-xl backdrop-blur-md"
				>
					<div className="flex items-center justify-between gap-3 w-full">
						<span>{banner ? banner.text : loadErrorMessage}</span>
						{banner && (
							<Button variant="ghost" size="xs" aria-label="Tancar avís" onClick={onDismissBanner}>
								<X className="size-3.5" aria-hidden="true" />
							</Button>
						)}
					</div>
				</Alert>
			)}
		</div>
	);
}
