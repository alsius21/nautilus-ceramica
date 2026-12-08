import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

export const buttonVariants = cva(
	'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-medium transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
	{
		variants: {
			variant: {
				default: 'bg-primary text-primary-foreground shadow-xs hover:bg-accent hover:text-accent-foreground',
				accent: 'bg-accent text-accent-foreground shadow-xs hover:bg-accent/90',
				secondary: 'bg-secondary text-secondary-foreground border border-border hover:bg-muted',
				outline: 'border border-border bg-card text-foreground shadow-2xs hover:bg-muted/80',
				ghost: 'text-foreground hover:bg-muted hover:text-foreground',
				destructive: 'bg-destructive text-destructive-foreground border border-destructive/20 hover:bg-destructive/90',
			},
			size: {
				default: 'h-9 px-3.5 py-2',
				sm: 'h-8 px-2.5 text-xs rounded-md',
				xs: 'h-7 px-2 text-xs rounded-md',
				lg: 'h-10 px-4 text-sm',
				icon: 'size-9',
				'icon-sm': 'size-8 rounded-md',
			},
		},
		defaultVariants: {
			variant: 'outline',
			size: 'default',
		},
	},
);

export type ButtonProps = React.ComponentProps<'button'> & VariantProps<typeof buttonVariants>;

export function Button({
	className,
	variant,
	size,
	type = 'button',
	...props
}: ButtonProps) {
	return (
		<button
			data-slot="button"
			type={type}
			className={cn(buttonVariants({ variant, size }), className)}
			{...props}
		/>
	);
}
