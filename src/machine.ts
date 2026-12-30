/** The same docs for programs: an OpenAPI description, and plain text for agents that read before they call. */
import type { Row } from '../entry/inventory.ts';
import { SITE } from './front/samples.ts';
import { allReturns } from './services/returns.ts';

const REFUSALS = { 400: 'An input is missing or cannot be read. The reply says what to send and gives an example.', 429: 'Too many requests. Wait a minute.', 503: 'The sources did not answer. No value is made up. Try again shortly.' };

export function openapi(rows: Row[]) {
  const refusal = (description: string) => ({ description, content: { 'application/json': { schema: { type: 'object', required: ['error'], properties: { error: { type: 'string' }, example: { type: 'string' } } } } } });
  return {
    openapi: '3.1.0',
    info: { title: 'Last Mile', version: '1', description: 'Checked answers for AI agents, one at a time, each with its source and the time it was read.' },
    servers: [{ url: SITE }],
    paths: Object.fromEntries(rows.map(({ service: s }) => {
      const inputs = s.params.map((p) => ({ name: p.name, required: p.required, description: p.description, schema: { type: p.type }, ...(s.example[p.name] ? { example: s.example[p.name] } : {}) }));
      const required = inputs.filter((p) => p.required).map((p) => p.name);
      return [`/v1/${s.id}`, {
        [s.method === 'POST' ? 'post' : 'get']: {
          operationId: s.id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()), summary: s.title.replace(/^Last Mile /, ''), description: s.description,
          ...(s.method === 'POST'
            ? { requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required, properties: Object.fromEntries(inputs.map((p) => [p.name, { ...p.schema, description: p.description }])) }, example: s.example } } } }
            : { parameters: inputs.map((p) => ({ in: 'query', ...p })) }),
          responses: {
            200: { description: 'The answer. A field that could not be read is left out.', content: { 'application/json': { schema: { type: 'object', required: ['answer'], properties: Object.fromEntries(Object.entries(allReturns(s.id)).map(([k, [type, description]]) => [k, { type, description }])) } } } },
            ...Object.fromEntries(Object.entries(REFUSALS).map(([k, v]) => [k, refusal(v)])),
          },
        },
      }];
    })),
  };
}

export const llms = (rows: Row[]) => `# Last Mile

> ${rows.length} services that give AI agents one checked answer at a time, with its source and the time it was read.

Each service is one web address. No key is needed. Send the inputs in the address (GET), or as a JSON object (POST) where the text is long. Every reply is JSON: read \`answer\` first, then the named fields. \`sources\` says where each fact came from and when it was read, and \`limits\` says what the answer does not cover. A field that could not be read is left out, never guessed. Status 400 says what to send instead; 429 and 503 mean wait and try again.

Through Telegraph (Ethereum Sepolia, test money), use the tool \`telegraph_ask_miner\` with miner \`last-mile-<service>\`, endpoint \`/<service>\`, the method and the inputs as payload. Each answer costs $0.01 in test USDC and comes with a receipt.

- [Docs](${SITE}/docs)
- [OpenAPI description](${SITE}/openapi.json)

${rows.map(({ service: s, limits, right, of }) => `## ${s.title.replace(/^Last Mile /, '')}

${s.description}

- Try: ${SITE}/v1/${s.id}?${new URLSearchParams(s.example)}
- Method: ${s.method ?? 'GET'}
${s.params.map((p) => `- Input \`${p.name}\` (${p.required ? 'needed' : 'optional'}): ${p.description}`).join('\n')}
- Not covered: ${limits.join(' ')}
- Tested: ${right} of ${of} answers right.`).join('\n\n')}
`;
