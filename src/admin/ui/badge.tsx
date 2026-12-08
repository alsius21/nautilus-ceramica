import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

export const badgeVariants = cva(
	'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight transition-colors',
	{
		variants: {
			variant: {
				default: 'border-transparent bg-primary text-primary-foreground',
				secondary: 'border-border/80 bg-muted text-foreground',
				outline: 'border-border bg-background/80 text-muted-foreground',
				published: 'border-emerald-700/15 bg-status-ok-bg text-status-ok-ink',
				sent: 'border-emerald-700/15 bg-status-ok-bg text-status-ok-ink',
				draft: 'border-amber-700/20 bg-status-warn-bg text-status-warn-ink',
				pending: 'border-amber-700/20 bg-status-warn-bg text-status-warn-ink',
				archived: 'border-red-700/15 bg-status-error-bg text-status-error-ink',
				failed: 'border-red-700/15 bg-status-error-bg text-status-error-ink',
				accent: 'border-accent/25 bg-accent/12 text-accent',
			},
		},
		defaultVariants: {
			variant: 'secondary',
		},
	},
);

export type BadgeProps = React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
	return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}
