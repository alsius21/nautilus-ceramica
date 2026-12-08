import React, { useCallback } from 'react';

export function AdminDialog({
	open,
	onClose,
	ariaLabel,
	variant,
	children,
}: {
	open: boolean;
	onClose: () => void;
	ariaLabel: string;
	variant: 'modal' | 'drawer' | 'popover';
	children: React.ReactNode;
}) {
	const dialogRef = useCallback((dialog: HTMLDialogElement | null) => {
		if (!dialog) return;
		const previousFocus =
			document.activeElement instanceof HTMLElement ? document.activeElement : null;
		if (!dialog.open) {
			dialog.showModal();
		}
		return () => {
			if (dialog.open) dialog.close();
			if (previousFocus?.isConnected && !document.querySelector('dialog[open]')) {
				previousFocus.focus();
			}
		};
	}, []);

	if (!open) return null;

	return (
		<dialog
			ref={dialogRef}
			className={`studio-dialog studio-dialog--${variant}`}
			aria-label={ariaLabel}
			onCancel={(event) => {
				event.preventDefault();
				onClose();
			}}
			onClick={(event) => {
				if (event.target === event.currentTarget) {
					onClose();
				}
			}}
		>
			{children}
		</dialog>
	);
}
