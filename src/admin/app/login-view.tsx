import React from 'react';
import { useForm } from 'react-hook-form';
import * as v from 'valibot';
import { valibotResolver } from '../lib/valibot-resolver';
import { useLoginMutation } from '../queries/cms';
import { Alert } from '../ui/alert';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

const loginFormSchema = v.object({
	email: v.pipe(
		v.string(),
		v.trim(),
		v.minLength(1, 'Cal indicar el correu.'),
		v.email('Cal indicar un correu vàlid.'),
	),
	password: v.pipe(v.string(), v.minLength(1, 'Cal indicar la contrasenya.')),
});

type LoginFormValues = v.InferOutput<typeof loginFormSchema>;

export function LoginView({
	methods,
}: {
	methods: { cfAccess: boolean; passwordAuth: boolean };
}) {
	const loginMutation = useLoginMutation();
	const {
		register,
		handleSubmit,
		formState: { errors },
	} = useForm<LoginFormValues>({
		resolver: valibotResolver(loginFormSchema),
		defaultValues: { email: '', password: '' },
	});

	const submit = handleSubmit(async (values) => {
		await loginMutation.mutateAsync({
			email: values.email.trim(),
			password: values.password,
		});
	});

	const serverError =
		loginMutation.error instanceof Error
			? loginMutation.error.message
			: loginMutation.isError
				? 'Credencials incorrectes.'
				: '';

	return (
		<main className="min-h-dvh grid place-items-center bg-background p-6">
			<Card className="w-full max-w-md shadow-sm">
				<CardHeader className="block space-y-2">
					<Badge variant="outline" className="uppercase tracking-wider text-[10px]">
						Accés privat · No indexat
					</Badge>
					<CardTitle className="text-3xl">nautilusceramica</CardTitle>
					<CardDescription>Inicia sessió per gestionar peces, textos editorials i sol·licituds.</CardDescription>
				</CardHeader>
				<CardContent>
					{methods.passwordAuth ? (
						<form className="space-y-4" onSubmit={submit}>
							<div className="space-y-1.5">
								<Label htmlFor="login-email">Correu</Label>
								<Input id="login-email" type="email" autoComplete="email" required {...register('email')} />
								{errors.email?.message && (
									<p className="text-xs text-status-error-ink m-0" role="alert">{errors.email.message}</p>
								)}
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="login-password">Contrasenya</Label>
								<Input id="login-password" type="password" autoComplete="current-password" required {...register('password')} />
								{errors.password?.message && (
									<p className="text-xs text-status-error-ink m-0" role="alert">{errors.password.message}</p>
								)}
							</div>
							{serverError && <Alert tone="error">{serverError}</Alert>}
							<Button type="submit" variant="default" className="w-full" disabled={loginMutation.isPending}>
								{loginMutation.isPending ? 'Entrant…' : 'Entrar al taller'}
							</Button>
						</form>
					) : (
						<Alert tone="warn">Aquest domini està protegit exclusivament per Cloudflare Access.</Alert>
					)}
				</CardContent>
			</Card>
		</main>
	);
}
