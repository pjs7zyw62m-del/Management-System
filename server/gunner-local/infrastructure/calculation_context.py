"""Route bounded conversational math follow-ups without trusting model answers."""
import re
from calculation_engine import calculate, VERSION

FOLLOW=re.compile(r"(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:are you sure(?: (?:about|of) (?:that|your answer|the result))?|is (?:that|your answer|the result) (?:correct|accurate|right)|(?:double[- ]check|verify|check|recalculate|calculate again|try again|do it again)(?:\s+(?:it|that|that answer|your answer|your previous answer|the previous answer|the answer|the result|the calculation|your calculation|the math|again))?|(?:show|use|try) (?:me )?(?:an? )?(?:different|alternative|another) (?:calculation|method|way)(?: (?:to calculate it|to verify it))?)",re.I)
PREFIX=re.compile(r"^(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:verify|double[- ]check|check|recalculate|calculate|compute|confirm)(?:\s+(?:the answer to|the result of|the calculation of|whether))?\s*[: ]\s*(.+)$",re.I)
MATH_SIGNAL=re.compile(r"\b(?:multiply|multiplication|times|multiplied by|divide|divided by|plus|minus|percent|percentage|square root|mean|median|equation)\b|[0-9]\s*[*×÷/+^=-]\s*[0-9(]",re.I)
def normalized(q):
    return re.sub(r"^(?:gunner[,:]\s*)","",q.strip(),flags=re.I).rstrip("?.! ").strip()

def direct(question):
    q=normalized(question)
    # Explicit verification of a single supplied expression, not the claimed result.
    m=PREFIX.fullmatch(q)
    if m:
        expr=m[1].strip()
        eq=re.fullmatch(r"([0-9.,() +*/×÷^x-]+)\s*=\s*[-+]?[0-9][0-9,.]*",expr,re.I)
        if eq and MATH_SIGNAL.search(eq[1]):expr=eq[1].strip()
        result=calculate(expr)
        if result is not None and "error" not in result[1]:return result
    # Whole question only; never scrape numbers from arbitrary prose or model answers.
    return calculate(question)

def route_calculation(question,prior=()):
    q=normalized(question)
    follow=bool(FOLLOW.fullmatch(q))
    result=direct(question)
    if result is not None and ("error" not in result[1] or not follow):return result
    if not follow:return result
    # Only contiguous follow-ups to the immediately preceding math question.
    # Owner-scoped prior is selected by the existing runtime, newest first.
    for row in list(prior)[:4]:
        previous=str(row["question"] or "")
        if FOLLOW.fullmatch(normalized(previous)):continue
        original=direct(previous)
        if original is None:break
        if "error" in original[1]:break
        answer,receipt=original
        receipt={**receipt,"follow_up":True,"source_question":previous[:1000]}
        return ("Director, I recalculated the previous mathematical request using the local calculator.\n"+answer.removeprefix("Director, "),receipt)
    # A generic verification request after nonmath chat is not a math command.
    if re.search(r"\b(?:recalculate|calculation|math|calculate again)\b",q,re.I):
        return ("Director, I need the original mathematical expression to recalculate it. I will not guess the numbers.",{"engine":VERSION,"input":q,"error":"No unambiguous recent calculation"})
    return None
