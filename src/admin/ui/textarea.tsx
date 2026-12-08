import React from 'react';
import { cn } from './utils';

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(
				'flex min-h-24 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm leading-relaxed text-foreground shadow-2xs transition-colors placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 resize-y',
				className,
			)}
			{...props}
		/>
	);
}
