import { ErayaState } from './store.js';

export { ErayaState };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const stub = env.ERAYA.get(env.ERAYA.idFromName('main'));
      return stub.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  },
};
