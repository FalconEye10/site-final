// Cloudflare Pages Function: aceeași logică ca în src/worker.js (o singură implementare, fără secrete în cod).
// Variabilele de mediu necesare sunt listate în antetul din src/worker.js.
import { handleSendPush } from '../../src/worker.js';

export async function onRequestPost(context) {
  return handleSendPush(context.request, context.env);
}
