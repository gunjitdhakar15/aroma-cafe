import { AromaState } from './store.js';

export { AromaState };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const stub = env.AROMA.get(env.AROMA.idFromName('main'));
      return stub.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  },
};
