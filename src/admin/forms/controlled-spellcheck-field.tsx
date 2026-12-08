import React from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import type { Locale } from '@/i18n';
import { SpellcheckField } from '../spellcheck-field';

export function ControlledSpellcheckField<TFieldValues extends FieldValues>({
	control,
	name,
	label,
	locale,
	multiline = false,
	rows = 3,
	required = false,
	placeholder,
	fieldKey,
	onBlurExtra,
}: {
	control: Control<TFieldValues>;
	name: FieldPath<TFieldValues>;
	label: string;
	locale: Locale;
	multiline?: boolean;
	rows?: number;
	required?: boolean;
	placeholder?: string;
	fieldKey?: string;
	onBlurExtra?: () => void;
}) {
	return (
		<Controller
			control={control}
			name={name}
			render={({ field, fieldState }) => (
				<div className="stack-sm" style={{ gap: '0.25rem' }}>
					<SpellcheckField
						label={label}
						locale={locale}
						multiline={multiline}
						rows={rows}
						required={required}
						placeholder={placeholder}
						fieldKey={fieldKey}
						value={typeof field.value === 'string' ? field.value : ''}
						onChange={field.onChange}
						onBlur={() => {
							field.onBlur();
							onBlurExtra?.();
						}}
					/>
					{fieldState.error?.message && (
						<span className="field-error" role="alert">
							{fieldState.error.message}
						</span>
					)}
				</div>
			)}
		/>
	);
}
