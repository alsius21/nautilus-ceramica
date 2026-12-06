import { EmailMessage } from 'cloudflare:email';
import { handleAdminRequest } from './handler.mjs';

export default {
	async fetch(request, env) {
		return handleAdminRequest(request, env, {
			createEmailMessage: (from, to, raw) => new EmailMessage(from, to, raw),
		});
	},
};
