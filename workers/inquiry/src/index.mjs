import { EmailMessage } from 'cloudflare:email';
import { handleInquiryRequest } from './handler.mjs';

export default {
	async fetch(request, env) {
		return handleInquiryRequest(request, env, {
			createEmailMessage: (from, to, raw) => new EmailMessage(from, to, raw),
		});
	},
};
