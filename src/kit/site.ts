/** The public address. Setup files and outgoing requests both use it. */
export const SITE = (process.env.SITE_URL ?? 'https://last-mile-services.vercel.app').replace(/\/$/, '');
export const USER_AGENT = `LastMile/1.0 (+${SITE})`;
