// נוסף: קובץ הלוגיקה של המשחק - פונקציות טהורות בלי רשת ובלי מסד נתונים (המקבילה של הלוגיקה שהייתה בשרת הפייתון)
const crypto = require("crypto"); // נוסף: ספרייה מובנית של Node להגרלה בטוחה של הקוד הסודי

function countBull(code, guess) { // נוסף: כמה צבעים נכונים במקום לא נכון (זהה ל-count_bull שהיה ב-JS שלך)
  const temp = [...code]; // נוסף: עותק של הקוד כדי לסמן צבעים שכבר נספרו
  let bull = 0; // נוסף: המונה
  for (let i = 0; i < code.length; i++) { // נוסף: עובר על כל מקום בניחוש
    if (temp[i] !== guess[i]) { // נוסף: מדלגים על מקומות שפגעו בדיוק
      for (let w = 0; w < code.length; w++) { // נוסף: מחפש את הצבע בשאר הקוד
        if (temp[w] === guess[i] && temp[w] !== guess[w]) { // נוסף: צבע נכון במקום שלא נוחש נכון
          bull++; // נוסף: סופר
          temp[w] = null; // נוסף: מסמן שהצבע הזה כבר נספר
          break; // נוסף: עוברים למקום הבא בניחוש
        } // נוסף: סוף ה-if הפנימי
      } // נוסף: סוף הלולאה הפנימית
    } // נוסף: סוף ה-if החיצוני
  } // נוסף: סוף הלולאה החיצונית
  return bull; // נוסף: מחזיר את הספירה
} // נוסף: סוף הפונקציה

function countBullseye(code, guess) { // נוסף: כמה צבעים במקום המדויק (זהה ל-count_bullseye)
  return code.filter((c, i) => c === guess[i]).length; // נוסף: סופר מקומות שבהם הקוד והניחוש שווים
} // נוסף: סוף הפונקציה

function cleanSettings(raw) { // נוסף: בודקת שההגדרות שהלקוח שלח חוקיות (מחזירה null אם לא)
  if (!raw || typeof raw !== "object") return null; // נוסף: חייב להיות אובייקט
  const s = { // נוסף: בונה אובייקט הגדרות נקי
    code_length: Number(raw.code_length), // נוסף: אורך הקוד
    num_tries: Number(raw.num_tries), // נוסף: מספר ניסיונות
    number_colors: Number(raw.number_colors), // נוסף: מספר צבעים
    allow_duplicates: Boolean(raw.allow_duplicates), // נוסף: האם מותר לחזור על צבע
  }; // נוסף: סוף האובייקט
  const inRange = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi; // נוסף: בודק מספר שלם בטווח
  if (!inRange(s.code_length, 1, 8) || !inRange(s.num_tries, 1, 20) || !inRange(s.number_colors, 1, 10)) return null; // נוסף: אותם טווחים כמו הסליידרים
  if (!s.allow_duplicates && s.code_length > s.number_colors) return null; // נוסף: בלי כפילויות צריך מספיק צבעים
  return s; // נוסף: ההגדרות תקינות
} // נוסף: סוף הפונקציה

function makeCode(s) { // נוסף: מגרילה קוד סודי לפי ההגדרות
  if (s.allow_duplicates) return Array.from({ length: s.code_length }, () => crypto.randomInt(s.number_colors)); // נוסף: כל מקום מוגרל בנפרד
  const colors = Array.from({ length: s.number_colors }, (_, i) => i); // נוסף: כל הצבעים האפשריים
  for (let i = colors.length - 1; i > 0; i--) { // נוסף: ערבוב (Fisher-Yates)
    const j = crypto.randomInt(i + 1); // נוסף: מקום אקראי
    [colors[i], colors[j]] = [colors[j], colors[i]]; // נוסף: מחליף בין שני מקומות
  } // נוסף: סוף הערבוב
  return colors.slice(0, s.code_length); // נוסף: לוקח את הצבעים הראשונים - בלי כפילויות
} // נוסף: סוף הפונקציה

function validMove(move, s) { // נוסף: בודקת שהניחוש הוא מערך תקין לפי ההגדרות
  return Array.isArray(move) && move.length === s.code_length && move.every((x) => Number.isInteger(x) && x >= 0 && x < s.number_colors); // נוסף: מערך באורך הקוד, וכל איבר הוא מספר צבע חוקי
} // נוסף: סוף הפונקציה

function gameResults(game) { // נוסף: מחזירה תוצאה לכל שחקן ([תוצאה, צבע]) או null אם המשחק ממשיך
  if (game.moves[0] !== game.moves[1]) return null; // נוסף: הסיבוב עוד לא נגמר - אחד השחקנים עוד לא שיחק
  const [a, b] = game.solved; // נוסף: מי ניחש את הקוד
  if (a && b) return [["drew", "blue"], ["drew", "blue"]]; // נוסף: שניים ניחשו באותו סיבוב - תיקו
  if (a) return [["win", "blue"], ["lose", "red"]]; // נוסף: רק שחקן 0 ניחש - הוא מנצח
  if (b) return [["lose", "red"], ["win", "blue"]]; // נוסף: רק שחקן 1 ניחש - הוא מנצח
  if (game.moves[0] === game.settings.num_tries) return [["drew", "red"], ["drew", "red"]]; // נוסף: נגמרו הניסיונות ואף אחד לא ניחש - תיקו
  return null; // נוסף: המשחק ממשיך
} // נוסף: סוף הפונקציה

module.exports = { countBull, countBullseye, cleanSettings, makeCode, validMove, gameResults }; // נוסף: מייצא את הפונקציות כדי ש-server.js יוכל להשתמש בהן
