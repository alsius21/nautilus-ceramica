import React from 'react';
import type { Locale } from '@/i18n';
import { SpellcheckField } from '../../shared/spellcheck/spellcheck-field';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Textarea } from '../../ui/textarea';

export function PageTextField({
	label,
	value,
	onChange,
	multiline = false,
	type = 'text',
	fieldKey,
	locale,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	multiline?: boolean;
	type?: string;
	fieldKey?: string;
	locale?: Locale;
}) {
	if (locale && type === 'text') {
		return (
			<SpellcheckField
				label={label}
				locale={locale}
				multiline={multiline}
				fieldKey={fieldKey}
				value={value}
				onChange={onChange}
			/>
		);
	}
	return (
		<label className="block space-y-1.5" data-field-key={fieldKey}>
			<Label>{label}</Label>
			{multiline ? (
				<Textarea rows={3} spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} />
			) : (
				<Input type={type} spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} />
			)}
		</label>
	);
}
