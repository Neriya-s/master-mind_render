# קובץ הלוגיקה של המשחק - פונקציות טהורות בלי רשת ובלי מסד נתונים (המקבילה של game-logic.js)
import secrets


def count_bull(code, guess):
    """כמה צבעים נכונים במקום לא נכון"""
    temp = list(code)  # עותק של הקוד כדי לסמן צבעים שכבר נספרו
    bull = 0
    for i in range(len(code)):
        if temp[i] != guess[i]:  # מדלגים על מקומות שפגעו בדיוק
            for w in range(len(code)):
                if temp[w] == guess[i] and temp[w] != guess[w]:  # צבע נכון במקום שלא נוחש נכון
                    bull += 1
                    temp[w] = None  # מסמן שהצבע הזה כבר נספר
                    break
    return bull


def count_bullseye(code, guess):
    """כמה צבעים במקום המדויק"""
    return sum(1 for i, c in enumerate(code) if c == guess[i])


def _to_number(value):
    """כמו Number(...) של JavaScript - מחזירה None אם אי אפשר להפוך למספר"""
    if value is None:
        return 0
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (int, float)):
        return value
    if isinstance(value, str):
        text = value.strip()
        if text == "":
            return 0
        try:
            return float(text)
        except ValueError:
            return None
    return None


def _as_int(value):
    """מחזירה מספר שלם אם הערך הוא מספר שלם, אחרת None"""
    number = _to_number(value)
    if number is None:
        return None
    if isinstance(number, float):
        if number != number or number in (float("inf"), float("-inf")) or not number.is_integer():
            return None
        return int(number)
    return number


def clean_settings(raw):
    """בודקת שההגדרות שהלקוח שלח חוקיות (מחזירה None אם לא)"""
    if not isinstance(raw, dict):
        return None
    s = {
        "code_length": _as_int(raw.get("code_length")),
        "num_tries": _as_int(raw.get("num_tries")),
        "number_colors": _as_int(raw.get("number_colors")),
        "allow_duplicates": bool(raw.get("allow_duplicates")),
    }
    in_range = lambda v, lo, hi: v is not None and lo <= v <= hi
    if not in_range(s["code_length"], 1, 8) or not in_range(s["num_tries"], 1, 20) or not in_range(s["number_colors"], 1, 10):
        return None  # אותם טווחים כמו הסליידרים
    if not s["allow_duplicates"] and s["code_length"] > s["number_colors"]:
        return None  # בלי כפילויות צריך מספיק צבעים
    return s


def make_code(s):
    """מגרילה קוד סודי לפי ההגדרות"""
    if s["allow_duplicates"]:
        return [secrets.randbelow(s["number_colors"]) for _ in range(s["code_length"])]  # כל מקום מוגרל בנפרד
    colors = list(range(s["number_colors"]))  # כל הצבעים האפשריים
    for i in range(len(colors) - 1, 0, -1):  # ערבוב (Fisher-Yates)
        j = secrets.randbelow(i + 1)
        colors[i], colors[j] = colors[j], colors[i]
    return colors[: s["code_length"]]  # בלי כפילויות


def clean_move(move, s):
    """בודקת שהניחוש הוא רשימה תקינה לפי ההגדרות; מחזירה את הניחוש כרשימת מספרים שלמים, או None אם לא תקין"""
    if not isinstance(move, list) or len(move) != s["code_length"]:
        return None
    result = []
    for x in move:
        if isinstance(x, bool):
            return None
        if isinstance(x, float) and x.is_integer():
            x = int(x)
        if not isinstance(x, int) or x < 0 or x >= s["number_colors"]:
            return None
        result.append(x)
    return result


def game_results(game):
    """מחזירה תוצאה לכל שחקן ([תוצאה, צבע]) או None אם המשחק ממשיך"""
    if game["moves"][0] != game["moves"][1]:
        return None  # הסיבוב עוד לא נגמר - אחד השחקנים עוד לא שיחק
    a, b = game["solved"]  # מי ניחש את הקוד
    if a and b:
        return [["drew", "blue"], ["drew", "blue"]]  # שניים ניחשו באותו סיבוב - תיקו
    if a:
        return [["win", "blue"], ["lose", "red"]]  # רק שחקן 0 ניחש - הוא מנצח
    if b:
        return [["lose", "red"], ["win", "blue"]]  # רק שחקן 1 ניחש - הוא מנצח
    if game["moves"][0] == game["settings"]["num_tries"]:
        return [["drew", "red"], ["drew", "red"]]  # נגמרו הניסיונות ואף אחד לא ניחש - תיקו
    return None  # המשחק ממשיך
