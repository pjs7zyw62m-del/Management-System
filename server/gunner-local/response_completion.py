"""OMEGA 4.8.8 bounded response completion policy."""

MAX_CONTINUATIONS = 2
MAX_RESPONSE_CHARS = 16000

def inspect_completion(result):
    if not isinstance(result, dict):
        return "invalid"

    message = result.get("message")

    if not isinstance(message, dict):
        return "invalid"

    text = message.get("content")

    if not isinstance(text, str):
        return "invalid"

    if result.get("done") is not True:
        return "incomplete"

    reason = result.get("done_reason")

    if reason == "length":
        return "truncated"

    if reason != "stop":
        return "unverified"

    if not text.strip():
        return "empty"

    return "complete"

def continuation_allowed(result, attempts, accumulated):
    return (
        type(attempts) is int
        and 0 <= attempts < MAX_CONTINUATIONS
        and isinstance(accumulated, str)
        and len(accumulated) < MAX_RESPONSE_CHARS
        and inspect_completion(result) == "truncated"
    )

def continuation_message():
    return (
        "Continue the preceding answer from where it stopped. "
        "Do not repeat completed sections. "
        "Preserve factual accuracy and existing evidence. "
        "Do not introduce unsupported measurements. "
        "Finish concisely."
    )

def finalize_response(text, result):
    if not isinstance(text, str):
        return {
            "complete": False,
            "answer": "Director, response generation failed."
        }

    limited = len(text) > MAX_RESPONSE_CHARS
    text = text[:MAX_RESPONSE_CHARS]

    complete = (
        inspect_completion(result) == "complete"
        and not limited
    )

    if not complete:
        text += (
            "\n\n[Response incomplete. "
            "Remaining content has not been verified.]"
        )

    return {
        "complete": complete,
        "answer": text,
    }
