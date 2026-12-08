import * as v from 'valibot';

export const loginFormSchema = v.object({
	email: v.pipe(
		v.string(),
		v.trim(),
		v.minLength(1, 'Cal indicar el correu.'),
		v.email('Cal indicar un correu vàlid.'),
	),
	password: v.pipe(
		v.string(),
		v.minLength(1, 'Cal indicar la contrasenya.'),
	),
});

export type LoginFormValues = v.InferOutput<typeof loginFormSchema>;
