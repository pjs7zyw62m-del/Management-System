"""Natural-language routing for verified local mathematics. No model/tool execution."""
import re
from fractions import Fraction
from calculation_engine import calculate, CalculationError, numeric

VERSION="gunner-calculation-router-v2"
MONEY=r"(?:\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.\d{1,2})?"
RATE=r"\d{1,3}(?:\.\d{1,6})?"
FREQUENCIES={"annually":1,"yearly":1,"semiannually":2,"quarterly":4,"monthly":12,"weekly":52,"daily":365}
FINANCE=re.compile(
    r"(?:[a-z][a-z0-9 ]{0,45} invests|i invest|invest)\s+\$(" + MONEY + r")\s+at\s+(?:an\s+)?(?:annual interest rate of\s+)?(" + RATE + r")%\s*,?\s*compounded\s+("+"|".join(FREQUENCIES)+r")\s+for\s+(\d{1,3})\s+years?"
    r"(?:\s*,?\s*with no additional deposits or withdrawals)?"
    r"\s*[.!]?\s*(?:(?:calculate|compute|find|what is)\s+(?:the\s+)?(?:final balance and total interest earned|final balance|total interest earned)[?.!]?)?",re.I)
FOLLOW=re.compile(r"(?:are you sure|is (?:that|this) (?:correct|accurate)|(?:please )?(?:verify|check|double.check|recalculate|recompute)(?:\s+(?:that|it|this|your (?:previous |last )?(?:answer|calculation|result)|the (?:previous |last )?(?:answer|calculation|result)))?|(?:please )?(?:try again|calculate it again|show (?:me )?your (?:work|calculation)))[?.!]*",re.I)
WRAPPER=re.compile(r"^(?:(?:please|gunner[,!:])\s+)*(?:can you |could you |would you |please )?(?:verify|double.check|check|recalculate|recompute)\s+(?:the (?:answer (?:to|for)|calculation (?:of|for)|result (?:of|for))\s+)?(.+?)\s*[?!.]*$",re.I)

def money(x):
    # Exact half-up rounding at the cent, not rounded intermediate balances.
    n=x.numerator*100
    d=x.denominator
    sign="-" if n<0 else ""
    cents=(2*abs(n)+d)//(2*d)
    return sign+f"${cents//100:,}.{cents%100:02d}"

def compound(question):
    m=FINANCE.fullmatch(question.strip())
    if not m:return None
    p=Fraction(m[1].replace(",",""))
    rate=Fraction(m[2])/100
    frequency=FREQUENCIES[m[3].lower()]
    years=int(m[4]); periods=frequency*years
    if p<=0 or not 0<=rate<=1 or not 1<=periods<=1200:
        raise CalculationError("Supported compound interest requires positive principal, 0–100% annual rate and 1–1200 compounding periods.")
    base=1+rate/frequency
    if max(base.numerator.bit_length(),base.denominator.bit_length())*periods>32768:
        raise CalculationError("Compound interest exceeds the exact calculation budget.")
    total=p*base**periods
    interest=total-p
    if total-interest!=p:raise CalculationError("Interest verification failed.")
    answer=("Director, the local calculator computed the lump-sum compound interest.\n"
            f"Principal: {money(p)}\nAnnual nominal rate: {m[2]}%\n"
            f"Compounding periods: {frequency} per year × {years} years = {periods}\n"
            f"Final balance: {money(total)}\nTotal interest earned: {money(interest)}\n"
            "Assumptions: fixed rate, no contributions, withdrawals, taxes or fees; rounded to cents only at the end.")
    return answer,{"engine":VERSION,"operation":"compound_interest","principal":str(p),"annual_rate":str(rate),"frequency":frequency,"years":years,"balance":money(total),"interest":money(interest)}

def direct(question):
    try:
        result=compound(question)
        if result is not None:return result
        # Normalize only explicit verification wrappers, never extract an arbitrary
        # arithmetic-looking substring from a story or an assistant's old answer.
        m=WRAPPER.fullmatch(question.strip())
        if m and not FOLLOW.fullmatch(question.strip()):
            result=calculate(m[1])
            if result and "error" not in result[1]:return result
        # An unsupported finance word problem must not become an invented result.
        if re.search(r"\b(?:compound(?:ed|ing)?|interest)\b",question,re.I) and re.search(r"\d",question) and re.search(r"(?:\$|\d\s*%|\b(?:calculate|balance|investment)\b)",question,re.I):
            raise CalculationError("Provide the dollar principal, annual rate, compounding frequency and whole years for a lump sum without deposits or withdrawals. Other financial cash-flow schedules are not supported.")
        return calculate(question)
    except (CalculationError,ValueError,OverflowError) as exc:
        return "Director, I could not complete a verified calculation: "+str(exc),{"engine":VERSION,"error":str(exc)}

def route_calculation(question,prior=()):
    if not isinstance(question,str) or len(question)>1000:return None
    q=re.sub(r"^\s*gunner[,!:]\s*","",question.strip(),flags=re.I)
    if FOLLOW.fullmatch(q):
        # Use the last actual owner question only. Follow-up verification turns
        # can chain, but never scan past an unrelated discussion or use old AI text.
        for row in list(prior)[:4]:
            old=str(row["question"] or "")
            if FOLLOW.fullmatch(re.sub(r"^\s*gunner[,!:]\s*","",old.strip(),flags=re.I)):continue
            result=direct(old)
            if result and "error" not in result[1]:
                answer,receipt=result
                return "Director, I recalculated the earlier question using the local engine.\n"+answer.removeprefix("Director, "),{**receipt,"verified_previous_question":old[:1000]}
            break
        if re.search(r"\b(?:recalculate|recompute|calculation|calculate it again)\b",q,re.I):
            return "Director, I could not identify a supported calculation in our recent conversation. Please send the original expression.",{"engine":VERSION,"error":"No supported previous calculation"}
        return None
    return direct(q)
