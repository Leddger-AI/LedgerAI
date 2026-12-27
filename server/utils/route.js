/** A problem the person can fix, with the message to show. */
class InvalidRequest extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

/** Runs a handler. Anything unexpected is logged and answered with `failure`. */
const route = (failure, handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    if (error instanceof InvalidRequest) return res.status(error.status).json({ error: error.message, ...(error.code && { code: error.code }) });
    console.error(`${failure}:`, error);
    return res.status(500).json({ error: failure });
  }
};

module.exports = { InvalidRequest, route };
