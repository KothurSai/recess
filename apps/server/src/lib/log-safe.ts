/**
 * Database errors carry the values of the failed query (an e-mail address, a password hash, a token
 * hash) in their message, stack, `params` and `cause.detail`. Logs get what happened, never the values.
 */
const clean = (s: string) => s.replace(/\nparams:[\s\S]*?(?=\n\s+at |$)/, '').replace(/\nparams:.*$/s, '');

export function safeError(e: unknown): { [k: string]: unknown; type: string; message: string; stack: string } {
  if (!(e instanceof Error)) return { type: typeof e, message: typeof e === 'string' ? clean(e) : '', stack: '' };
  const cause = e.cause as { message?: string; code?: string; constraint?: string } | undefined;
  return {
    type: e.name,
    message: clean(e.message),
    code: (e as { code?: string }).code ?? cause?.code,
    constraint: cause?.constraint,
    cause: cause?.message ? clean(cause.message) : undefined,
    stack: clean(e.stack ?? ''),
  };
}
