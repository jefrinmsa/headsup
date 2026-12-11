// Heads Up Worker entrypoint. Only the default handler may be exported from this module.
import { handle } from './app';

export default {
	async fetch(request, env): Promise<Response> {
		const started = Date.now();
		const res = await handle(request, env, { fetch: (input, init) => fetch(input, init), now: () => Date.now() });
		// Path, status and duration only: query values (tokens, wallets) are never logged.
		console.log(JSON.stringify({ path: new URL(request.url).pathname, status: res.status, ms: Date.now() - started }));
		return res;
	},
} satisfies ExportedHandler<Env>;
