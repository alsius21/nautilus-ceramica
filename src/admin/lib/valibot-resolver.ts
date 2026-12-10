import type { FieldError, FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import * as v from 'valibot';

function setNestedError(errors: Record<string, unknown>, path: string, error: FieldError): void {
	const parts = path.split('.');
	let cursor = errors;
	for (let i = 0; i < parts.length - 1; i += 1) {
		const part = parts[i]!;
		if (!cursor[part] || typeof cursor[part] !== 'object') {
			cursor[part] = {};
		}
		cursor = cursor[part] as Record<string, unknown>;
	}
	const leaf = parts[parts.length - 1]!;
	if (!cursor[leaf]) {
		cursor[leaf] = error;
	}
}

export function valibotResolver<TFieldValues extends FieldValues>(
	schema: v.BaseSchema<unknown, TFieldValues, v.BaseIssue<unknown>>,
): Resolver<TFieldValues> {
	return async (values) => {
		const result = v.safeParse(schema, values);
		if (result.success) {
			return { values: result.output, errors: {} };
		}

		const errors: Record<string, unknown> = {};
		for (const issue of result.issues) {
			const dotPath = v.getDotPath(issue);
			const key = dotPath ?? 'root';
			setNestedError(errors, key, {
				type: issue.type,
				message: issue.message,
			});
		}
		return {
			values: {},
			errors: errors as FieldErrors<TFieldValues>,
		};
	};
}

export function firstFormErrorMessage(errors: FieldErrors): string | null {
	for (const value of Object.values(errors)) {
		if (!value) continue;
		if ('message' in value && typeof value.message === 'string' && value.message) {
			return value.message;
		}
		if (typeof value === 'object') {
			const nested = firstFormErrorMessage(value as FieldErrors);
			if (nested) return nested;
		}
	}
	return null;
}
