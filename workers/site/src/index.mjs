import { EmailMessage } from 'cloudflare:email';
import { handleSiteRequest } from './handler.mjs';

export default {
	async fetch(request, env, ctx) {
		return handleSiteRequest(request, env, ctx, {
			createEmailMessage: (from, to, raw) => new EmailMessage(from, to, raw),
		});
	},
};
