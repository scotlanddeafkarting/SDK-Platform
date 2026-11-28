/**
 * Expected errors. The message is safe to show to the person calling the API.
 */
export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    /** Short machine-readable code, e.g. "not_logged_in". */
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const unauthorised = (): HttpError =>
  new HttpError(401, 'not_logged_in', 'Please log in with Discord.');

export const forbidden = (message = 'You do not have permission to do this.'): HttpError =>
  new HttpError(403, 'forbidden', message);
