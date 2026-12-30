/** Where a fact came from and when we read it. */
export type Source = { name: string; url: string; read_at: string; note?: string };

/** What a service gives back. The app turns this into the JSON answer. */
export type Reply = {
  /** Telegraph's own field names. Leave a field out when it could not be read. */
  fields: Record<string, unknown>;
  /** One or two plain sentences that answer the question. */
  answer: string;
  as_of?: string;
  sources: Source[];
  checks?: Record<string, unknown>;
  limits?: string[];
};

export type Param = {
  name: string;
  type: 'string' | 'number' | 'integer';
  required: boolean;
  description: string;
  /** Other names callers use for the same thing. Accepted, not advertised. */
  aliases?: string[];
  /** The longest text accepted, when it is not the usual limit. */
  max?: number;
  /** An empty value is an answer too, not a missing one. */
  empty?: true;
};

/** How Telegraph's fields map to ours. Written into the setup file. */
export type IntentMapping = {
  input: Record<string, { from: string; how?: string }>;
  output: Record<string, { path: string; unit?: string }>;
};

export type Service = {
  /** Route and file name: /v1/<id>, /yaml/<id>.yaml, slug last-mile-<id>. */
  id: string;
  intent: string;
  title: string;
  description: string;
  /** POST sends the inputs as a JSON body, for text too long for an address. */
  method?: 'POST';
  params: Param[];
  example: Record<string, string>;
  mapping?: IntentMapping;
  /** Requests a minute for each caller, when the usual limit is too generous. */
  perMinute?: number;
  /** Takes private papers or tasks, so what is sent is never logged. */
  documents?: boolean;
  /** Milliseconds before the app gives up, when the usual 20 seconds is too short. */
  stopAfterMs?: number;
  run(q: Record<string, string>): Promise<Reply>;
};

/** The input cannot be read. Becomes HTTP 400. */
export class BadInput extends Error {}

/** Every source failed. Becomes HTTP 503. */
export class SourcesDown extends Error {}
