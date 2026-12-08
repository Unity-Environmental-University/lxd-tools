/**
 * A minimal stand-in for the `assert` package. Every call site in this repository, and in @ueu/ueu-canvas, only
 * uses the default export as `assert(value, message?)`. The npm package (and the `util`, `object-keys`, etc. it
 * pulls in) was about 1 MB of source in each bundle for that one behaviour. webpack aliases `assert` to this file.
 */
export class AssertionError extends Error {
  constructor(message?: string | Error) {
    super(message instanceof Error ? message.message : (message ?? "The expression evaluated to a falsy value"));
    this.name = "AssertionError";
    this.code = "ERR_ASSERTION";
  }
  code: string;
}

export default function assert(value: unknown, message?: string | Error): asserts value {
  if (value) return;
  if (message instanceof Error) throw message;
  throw new AssertionError(message);
}
