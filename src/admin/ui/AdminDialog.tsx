import React, { useEffect, useRef } from 'react';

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
	const dialogRef = useRef<HTMLDialogElement>(null);
	const previousFocusRef = useRef<HTMLElement | null>(null);

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;

		if (open) {
			if (!dialog.open) {
				previousFocusRef.current =
					document.activeElement instanceof HTMLElement ? document.activeElement : null;
				dialog.showModal();
			}
			return;
		}

		if (dialog.open) {
			dialog.close();
			const prev = previousFocusRef.current;
			previousFocusRef.current = null;
			if (prev?.isConnected && !document.querySelector('dialog[open]')) {
				prev.focus();
			}
		}
	}, [open]);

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
			{open ? children : null}
		</dialog>
	);
}
