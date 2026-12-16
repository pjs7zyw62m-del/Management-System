"""Bounded, deterministic local math. No eval, shell, network or model calls."""
import ast
import math
import re
from fractions import Fraction
from decimal import Decimal, localcontext

VERSION="gunner-calculation-v1"
NUM=r"[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)"
class CalculationError(ValueError):pass

def bounded(x):
    if x.numerator.bit_length()>2048 or x.denominator.bit_length()>2048:
        raise CalculationError("Result exceeds calculation limits.")
    return x

def arithmetic(expr):
    expr=expr.strip()
    if len(expr)>240 or not re.fullmatch(r"[0-9.()+*/ \t-]+",expr):
        raise CalculationError("Only bounded numeric expressions are supported.")
    try:tree=ast.parse(expr,mode="eval")
    except (SyntaxError,ValueError,RecursionError):raise CalculationError("Invalid arithmetic expression.") from None
    if sum(1 for _ in ast.walk(tree))>80:raise CalculationError("Expression is too complex.")
    def visit(n,depth=0):
        if depth>16:raise CalculationError("Expression is too deeply nested.")
        if isinstance(n,ast.Constant) and type(n.value) in (int,float):
            raw=ast.get_source_segment(expr,n)
            if not raw or len(raw)>64 or not re.fullmatch(NUM,raw):
                raise CalculationError("Invalid or oversized number.")
            return bounded(Fraction(raw))
        if isinstance(n,ast.UnaryOp) and isinstance(n.op,(ast.UAdd,ast.USub)):
            v=visit(n.operand,depth+1)
            return v if isinstance(n.op,ast.UAdd) else -v
        if isinstance(n,ast.BinOp):
            a,b=visit(n.left,depth+1),visit(n.right,depth+1)
            if isinstance(n.op,ast.Add):return bounded(a+b)
            if isinstance(n.op,ast.Sub):return bounded(a-b)
            if isinstance(n.op,ast.Mult):return bounded(a*b)
            if isinstance(n.op,ast.Div):
                if not b:raise CalculationError("Division by zero is undefined.")
                return bounded(a/b)
            if isinstance(n.op,ast.Pow):
                if b.denominator!=1 or abs(b)>32:raise CalculationError("Integer exponents from -32 to 32 are supported.")
                if not a and b<=0:raise CalculationError("Undefined power.")
                if max(a.numerator.bit_length(),a.denominator.bit_length())*abs(b)>2048:
                    raise CalculationError("Power exceeds calculation limits.")
                return bounded(a**int(b))
        raise CalculationError("Unsupported mathematical operation.")
    return visit(tree.body)

def display(x):
    if x.denominator==1:return format(x.numerator,",")
    d=x.denominator
    for p in (2,5):
        while d%p==0:d//=p
    if d==1:
        with localcontext() as ctx:
            ctx.prec=max(40,len(str(abs(x.numerator)))+len(str(x.denominator))+10)
            return format(Decimal(x.numerator)/Decimal(x.denominator),"f")
    with localcontext() as ctx:
        ctx.prec=16
        approx=Decimal(x.numerator)/Decimal(x.denominator)
    return f"{x.numerator}/{x.denominator} (approximately {approx})"

# Units are fixed exact ratios, not dynamic exchange rates.
UNITS={"mm":("length",Fraction(1,1000)),"cm":("length",Fraction(1,100)),"m":("length",Fraction(1)),"km":("length",Fraction(1000)),"in":("length",Fraction("0.0254")),"ft":("length",Fraction("0.3048")),"mi":("length",Fraction("1609.344")),"g":("mass",Fraction(1,1000)),"kg":("mass",Fraction(1)),"lb":("mass",Fraction("0.45359237")),"oz":("mass",Fraction("0.028349523125")),"s":("time",Fraction(1)),"min":("time",Fraction(60)),"h":("time",Fraction(3600))}
ALIASES={"millimeters":"mm","centimeters":"cm","meters":"m","kilometers":"km","inches":"in","feet":"ft","miles":"mi","grams":"g","kilograms":"kg","pounds":"lb","ounces":"oz","seconds":"s","minutes":"min","hours":"h","lbs":"lb"}
def clean(question):
    q=question.strip().lower().replace("×","*").replace("÷","/").replace("−","-").replace("^","**")
    q=re.sub(r"^(?:gunner[,:]\s*|please\s+)+","",q)
    q=re.sub(r"^(?:what is|what's|how much is|can you calculate|could you calculate|calculate|recalculate|compute|evaluate)\s+","",q,count=1)
    q=re.sub(r"\s+(?:please|for me)$","",q.rstrip(" ?!."))
    q=q.rstrip(" ?!")
    # Remove only well-formed thousands separators, never arbitrary list commas.
    return q

def numeric(s):
    return arithmetic(s)

def calculate(question):
    """Return (answer, receipt) or None for unrelated conversation."""
    if not isinstance(question,str) or len(question)>1000:return None
    q=clean(question)
    intent=bool(re.match(r"^(?:gunner[,:]\s*)?(?:please\s+)?(?:calculate|recalculate|compute|evaluate|solve)\b",question.strip(),re.I))
    # Math-looking requests must never silently become a guessed numeric answer.
    math_like=bool(re.match(r"^(?:[-+.\d(]|multiply\b|divide\b|add\b|subtract\b|square root\b|sqrt\b|mean\b|average\b|median\b|convert\b|multiplication of\b|the multiplication of\b)",q))
    try:
        m=re.fullmatch(r"(?:solve\s+)?("+NUM+r")?\s*\*?\s*x\s*(?:([+-])\s*("+NUM+r"))?\s*=\s*("+NUM+r")",q)
        if m:
            a=numeric(m[1]) if m[1] else Fraction(1)
            b=numeric(m[3]) if m[3] else Fraction(0)
            if m[2]=="-":b=-b
            c=numeric(m[4])
            if not a:raise CalculationError("A unique solution requires a nonzero coefficient.")
            x=bounded((c-b)/a)
            if a*x+b!=c:raise CalculationError("Equation verification failed.")
            return verified("x",x)
        m=re.fullmatch(r"(?:convert\s+)?("+NUM+r")\s+([a-z]+)\s+(?:to|in)\s+([a-z]+)",q)
        if m:
            n,a,b=m.groups();a=ALIASES.get(a,a);b=ALIASES.get(b,b)
            if a in UNITS and b in UNITS:
                if UNITS[a][0]!=UNITS[b][0]:raise CalculationError("These units measure different quantities.")
                x=bounded(numeric(n)*UNITS[a][1]/UNITS[b][1]);return verified(q,x," "+b)
        m=re.fullmatch(r"("+NUM+r")\s*%\s+of\s+("+NUM+r")",q)
        if m:return verified(q,bounded(numeric(m[1])*numeric(m[2])/100))
        m=re.fullmatch(r"("+NUM+r")\s+(?:increased|decreased)\s+by\s+("+NUM+r")\s*%",q)
        if m:return verified(q,bounded(numeric(m[1])*(1+(-1 if "decreased" in q else 1)*numeric(m[2])/100)))
        m=re.fullmatch(r"(?:the\s+)?(?:multiplication of|multiply)\s+("+NUM+r")\s+(?:by|and)\s+("+NUM+r")",q)
        if m:return verified(q,bounded(numeric(m[1])*numeric(m[2])))
        m=re.fullmatch(r"(divide|add|subtract)\s+("+NUM+r")\s+(?:by|and|from|to)\s+("+NUM+r")",q)
        if m:
            a,b=numeric(m[2]),numeric(m[3])
            if m[1]=="divide":
                if not b:raise CalculationError("Division by zero is undefined.")
                x=a/b
            elif m[1]=="add":x=a+b
            elif " from " in q:x=b-a
            else:raise CalculationError("Use subtract A from B or B - A.")
            return verified(q,bounded(x))
        m=re.fullmatch(r"(?:square root of\s*|sqrt\s*\(?)("+NUM+r")\)?",q)
        if m:
            x=numeric(m[1])
            if x<0:raise CalculationError("Negative square roots are not supported in real-number mode.")
            a,b=math.isqrt(x.numerator),math.isqrt(x.denominator)
            if a*a==x.numerator and b*b==x.denominator:return verified(q,Fraction(a,b))
            with localcontext() as ctx:
                ctx.prec=30
                approx=(Decimal(x.numerator)/Decimal(x.denominator)).sqrt()
            return ("Director, the local calculator returns approximately "+str(approx)+" (30-digit decimal precision).",{"engine":VERSION,"input":q,"approximate":str(approx)})
        m=re.fullmatch(r"(?:the\s+)?(mean|average|median)\s+(?:of\s+)?(.+)",q)
        if m:
            vals=[v.strip() for v in m[2].split(",")]
            if not 1<=len(vals)<=50 or not all(re.fullmatch(NUM,v) for v in vals):raise CalculationError("Provide up to 50 comma-separated numbers.")
            xs=sorted(numeric(v) for v in vals);n=len(xs)
            x=(xs[(n-1)//2]+xs[n//2])/2 if m[1]=="median" else sum(xs,Fraction(0))/n
            return verified(q,bounded(x))
        expr=re.sub(r"(?<![0-9])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?![0-9,])",lambda m:m[0].replace(",",""),q)
        for old,new in (("multiplied by","*"),("times","*"),("divided by","/"),("plus","+"),("minus","-")):
            expr=re.sub(r"\b"+old+r"\b",new,expr)
        expr=re.sub(r"(?<=\d)\s*x\s*(?=[\d(])","*",expr)
        if re.fullmatch(r"[0-9.()+*/ \t-]+",expr) and re.search(r"\d",expr) and (intent or re.search(r"[+*/-]",expr)):
            return verified(expr,arithmetic(expr))
        if (intent and math_like) or re.match(r"^(?:solve\s+|(?:what is|what's)\s+)?(?:[0-9.]+\s*[+*/=-]|[a-z]\s*=)",q):raise CalculationError("This format is not supported. Try arithmetic, a percentage, a linear equation (2x + 3 = 7), mean, median, square root or supported unit conversion.")
        if re.match(r"^(?:calculate|recalculate|compute)\b",question.strip(),re.I) or re.match(r"^(?:solve|evaluate)\s+.*\d",question.strip(),re.I):
            raise CalculationError("This mathematical request is outside the verified calculator's supported syntax.")
        return None
    except (CalculationError,ZeroDivisionError,OverflowError) as exc:
        return ("Director, I could not complete a verified calculation: "+str(exc),{"engine":VERSION,"input":q,"error":str(exc)})

def verified(expr,x,suffix=""):
    x=bounded(x)
    value=display(x)
    return ("Director, the local calculator computed:\n"+expr+" = "+value+suffix+"\nComputed using exact rational arithmetic; no language-model estimate.",{"engine":VERSION,"input":expr,"numerator":str(x.numerator),"denominator":str(x.denominator),"unit":suffix.strip()})
