// Online rooms on the game's own site: wss://<site>/rooms/new and wss://<site>/rooms/CODE.
// The socket is handed to the room's Durable Object in the "salvoverse-rooms" Worker through
// the ROOMS binding (see wrangler.jsonc). That Worker has no public address of its own.
import { front } from '../../rooms/src/front.js';

export const onRequest = ({ request, env }) => front(request, env);
