import { createApp } from './router.ts';
import { services } from './services/index.ts';

export { createApp };
export const handle = createApp(services, { log: console.log });
