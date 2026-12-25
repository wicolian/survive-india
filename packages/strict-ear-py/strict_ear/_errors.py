class EarError(Exception):
    """What went wrong.

    ``code`` is one of: audio, input, key, credit, budget, busy, timeout, network, server.
    ``retry_after`` holds the seconds to wait, when the other side said so.
    """

    def __init__(self, code, message, status=None, retry_after=None):
        super().__init__(message)
        self.code, self.status, self.retry_after = code, status, retry_after
