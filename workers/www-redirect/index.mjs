export default {
	fetch(request) {
		const url = new URL(request.url);
		url.hostname = 'nautilusceramica.com';
		url.protocol = 'https:';
		return new Response(null, {
			status: 301,
			headers: {
				Location: url.href,
				'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
				'Cache-Control': 'public, max-age=86400',
			},
		});
	},
};
