import React from 'react';
import { Lock, RefreshCw } from 'lucide-react';
import { Alert } from '../ui/alert';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Skeleton } from '../ui/skeleton';

export function SessionGate({
	status,
	errorMessage,
	onRetry,
}: {
	status: 'loading' | 'error' | 'unconfigured';
	errorMessage?: string;
	onRetry?: () => void;
}) {
	if (status === 'loading') {
		return (
			<main className="min-h-dvh grid place-items-center bg-background p-6">
				<Card className="w-full max-w-md shadow-sm">
					<CardHeader className="block space-y-2">
						<CardTitle className="text-3xl">nautilusceramica</CardTitle>
						<CardDescription>Comprovant sessió d’administració…</CardDescription>
					</CardHeader>
					<CardContent className="space-y-3">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-9 w-36" />
					</CardContent>
				</Card>
			</main>
		);
	}

	if (status === 'error') {
		return (
			<main className="min-h-dvh grid place-items-center bg-background p-6">
				<Card className="w-full max-w-md shadow-sm">
					<CardHeader className="block space-y-2">
						<CardTitle className="text-2xl">Error de connexió</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						<Alert tone="error">{errorMessage || 'No s’ha pogut verificar la sessió.'}</Alert>
						{onRetry && (
							<Button variant="default" onClick={onRetry}>
								<RefreshCw aria-hidden="true" />
								Reintentar
							</Button>
						)}
					</CardContent>
				</Card>
			</main>
		);
	}

	return (
		<main className="min-h-dvh grid place-items-center bg-background p-6">
			<Card className="w-full max-w-md shadow-sm">
				<CardHeader className="block space-y-2">
					<Badge variant="outline" className="uppercase tracking-wider text-[10px]">
						<Lock className="size-3" aria-hidden="true" />
						Estudi Admin · Fail-closed
					</Badge>
					<CardTitle className="text-2xl">Autenticació pendent de configurar</CardTitle>
					<CardDescription>
						Per protegir el taller, el Worker bloqueja l’accés fins que es defineixi Cloudflare Access o{' '}
						<code className="rounded bg-muted px-1 py-0.5 text-xs">ADMIN_PASSWORD_HASH</code>. Consulta{' '}
						<code className="rounded bg-muted px-1 py-0.5 text-xs">docs/cms-adr.md</code>.
					</CardDescription>
				</CardHeader>
			</Card>
		</main>
	);
}
