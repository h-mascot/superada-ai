import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { buildHeraldSiteManifest } from '../../lib/heraldManifest';

export const GET: APIRoute = async () => {
	const [posts, workflows] = await Promise.all([
		getCollection('blog'),
		getCollection('workflows'),
	]);

	const manifest = buildHeraldSiteManifest({ posts, workflows });

	return new Response(`${JSON.stringify(manifest, null, 2)}\n`, {
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
		},
	});
};
