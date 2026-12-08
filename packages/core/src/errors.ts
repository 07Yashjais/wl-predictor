export class HttpError extends Error {
  constructor(message: string, public statusCode: number) {
    super(message);
  }
}
/** PNR is invalid, flushed (too old) or not generated yet. */
export class PnrNotFoundError extends HttpError {
  constructor(message: string) {
    super(message, 404);
  }
}
/** The upstream PNR API failed or returned something unexpected. */
export class ProviderError extends HttpError {
  constructor(message: string) {
    super(message, 502);
  }
}
