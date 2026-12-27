import { createServer } from 'node:http';
import { handle } from './app.ts';
import { toNode } from './kit/node.ts';

const port = Number(process.env.PORT ?? 8787);
createServer(toNode(handle)).listen(port, '127.0.0.1', () => console.log(`Last Mile on http://127.0.0.1:${port}`));
