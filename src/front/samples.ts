export const SITE = 'https://last-mile-services.vercel.app';
type Called = { id: string; method?: string };

/** The same question written four ways. Empty inputs are left out, as the services do. */
export function samples({ id, method = 'GET' }: Called, given: Record<string, string>) {
  const values = Object.fromEntries(Object.entries(given).filter(([, v]) => v.trim())), url = `${SITE}/v1/${id}`, body = JSON.stringify(values);
  const python = `{${Object.entries(values).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')}}`, post = method === 'POST';
  return {
    curl: post ? `curl -X POST '${url}' -H 'content-type: application/json' -d '${body.replaceAll("'", "'\\''")}'` : `curl '${url}?${new URLSearchParams(values)}'`,
    JavaScript: post
      ? `const reply = await fetch('${url}', {\n  method: 'POST',\n  headers: { 'content-type': 'application/json' },\n  body: JSON.stringify(${body}),\n});\nconst { answer, sources } = await reply.json();`
      : `const ask = new URLSearchParams(${body});\nconst reply = await fetch(\`${url}?\${ask}\`);\nconst { answer, sources } = await reply.json();`,
    Python: `import requests\n\nreply = requests.${post ? 'post' : 'get'}("${url}", ${post ? 'json' : 'params'}=${python}).json()\nprint(reply["answer"])`,
    Telegraph: `telegraph_ask_miner ${JSON.stringify({ miner: `last-mile-${id}`, endpoint: `/${id}`, method, payload: values }, null, 2)}`,
  };
}
