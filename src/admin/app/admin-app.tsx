import React, { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createAdminQueryClient } from '../queries/client';
import { AdminWorkspace } from './admin-workspace';

export function AdminApp() {
	const [queryClient] = useState(createAdminQueryClient);
	return (
		<QueryClientProvider client={queryClient}>
			<AdminWorkspace />
		</QueryClientProvider>
	);
}
