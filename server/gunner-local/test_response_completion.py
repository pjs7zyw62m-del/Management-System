import unittest
from response_completion import (
    inspect_completion,
    continuation_allowed,
    continuation_message,
    finalize_response,
    MAX_CONTINUATIONS,
    MAX_RESPONSE_CHARS,
)

def response(reason="stop", done=True, text="Answer."):
    return {
        "done": done,
        "done_reason": reason,
        "message": {"content": text},
    }

class ResponseCompletionTests(unittest.TestCase):

    def test_complete(self):
        self.assertEqual(
            inspect_completion(response()), "complete"
        )

    def test_truncated(self):
        self.assertEqual(
            inspect_completion(response("length")), "truncated"
        )

    def test_incomplete(self):
        self.assertEqual(
            inspect_completion(response(done=False)), "incomplete"
        )

    def test_unknown_reason(self):
        self.assertEqual(
            inspect_completion(response("unknown")), "unverified"
        )

    def test_invalid_response(self):
        self.assertEqual(inspect_completion(None), "invalid")

    def test_empty_response(self):
        self.assertEqual(
            inspect_completion(response(text="")), "empty"
        )

    def test_continuation_allowed(self):
        self.assertTrue(continuation_allowed(
            response("length"), 0, "Partial answer"
        ))

    def test_continuation_limit(self):
        self.assertFalse(continuation_allowed(
            response("length"), MAX_CONTINUATIONS, "Partial"
        ))

    def test_response_size_limit(self):
        self.assertFalse(continuation_allowed(
            response("length"), 0, "x" * MAX_RESPONSE_CHARS
        ))

    def test_no_unnecessary_continuation(self):
        self.assertFalse(continuation_allowed(
            response(), 0, "Complete answer"
        ))

    def test_preserve_completed_answer(self):
        r = finalize_response("Answer.", response())
        self.assertTrue(r["complete"])
        self.assertEqual(r["answer"], "Answer.")

    def test_incomplete_disclosure(self):
        r = finalize_response("Partial", response("length"))
        self.assertFalse(r["complete"])
        self.assertIn("Response incomplete", r["answer"])

    def test_continuation_instructions(self):
        self.assertIn(
            "unsupported measurements", continuation_message()
        )

    def test_final_size_limit(self):
        r = finalize_response(
            "x" * (MAX_RESPONSE_CHARS + 1), response()
        )
        self.assertFalse(r["complete"])

if __name__ == "__main__":
    unittest.main()
