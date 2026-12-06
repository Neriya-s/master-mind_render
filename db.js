// נוסף: גישה למסד הנתונים. אם יש משתנה סביבה DATABASE_URL - משתמשים ב-PostgreSQL (SQL) של Render.
// נוסף: אם אין - משתמשים בזיכרון (נמחק בכל הפעלה), כדי שאפשר יהיה לנסות את השרת במחשב בלי מסד נתונים.

// ---------- נוסף: PostgreSQL ----------
function createPostgres() { // נוסף: בונה את אובייקט הגישה ל-PostgreSQL
  const { Pool } = require("pg"); // נוסף: ספריית PostgreSQL (נטענת רק כשבאמת צריך אותה)
  const pool = new Pool({ // נוסף: "בריכת" חיבורים למסד הנתונים
    connectionString: process.env.DATABASE_URL, // נוסף: כתובת המסד (מ-Render)
    ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false }, // נוסף: חיבור מוצפן (אפשר לכבות עם DATABASE_SSL=false)
  }); // נוסף: סוף ההגדרות

  return { // נוסף: הפונקציות שהשרת משתמש בהן
    async init() { // נוסף: יוצרת את הטבלאות אם הן עדיין לא קיימות
      await pool.query(`CREATE TABLE IF NOT EXISTS users (
        username   TEXT PRIMARY KEY,
        password   TEXT,
        salt       TEXT,
        hash       TEXT,
        wins       INTEGER NOT NULL DEFAULT 0,
        losses     INTEGER NOT NULL DEFAULT 0,
        draws      INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`); // נוסף: טבלת משתמשים - username הוא PRIMARY KEY ולכן אי אפשר שיהיו שני משתמשים עם אותו שם; הסיסמה נשמרת כטקסט פשוט בעמודה password (salt ו-hash נשארו רק בשביל חשבונות ישנים שנוצרו כשהסיסמאות עוד הוצפנו)
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS password TEXT"); // נוסף: אם הטבלה נוצרה בגרסה קודמת - מוסיף את עמודת הסיסמה הפשוטה
      await pool.query("ALTER TABLE users ALTER COLUMN salt DROP NOT NULL"); // נוסף: משתמשים חדשים לא צריכים salt
      await pool.query("ALTER TABLE users ALTER COLUMN hash DROP NOT NULL"); // נוסף: ולא hash
      await pool.query(`CREATE TABLE IF NOT EXISTS games (
        id        SERIAL PRIMARY KEY,
        code      JSONB NOT NULL,
        player1   TEXT NOT NULL,
        moves1    JSONB NOT NULL DEFAULT '[]',
        player2   TEXT NOT NULL,
        moves2    JSONB NOT NULL DEFAULT '[]',
        winner    TEXT,
        reason    TEXT NOT NULL,
        settings  JSONB NOT NULL,
        played_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`); // נוסף: טבלת משחקים - הקוד הסודי, שחקן א' והמהלכים שלו (מערך של מערכים), שחקן ב' והמהלכים שלו, ובנוסף מי ניצח, הגדרות וזמן
      await pool.query("ALTER TABLE games ADD COLUMN IF NOT EXISTS moves1 JSONB NOT NULL DEFAULT '[]'"); // נוסף: אם הטבלה נוצרה בגרסה קודמת - מוסיף את עמודת המהלכים של שחקן א'
      await pool.query("ALTER TABLE games ADD COLUMN IF NOT EXISTS moves2 JSONB NOT NULL DEFAULT '[]'"); // נוסף: אותו דבר לשחקן ב'
      await pool.query("ALTER TABLE games DROP COLUMN IF EXISTS moves"); // נוסף: מוחק את העמודה הישנה moves (מספר המהלכים) שכבר לא צריך
    }, // נוסף: סוף init

    async getUser(name) { // נוסף: מחזירה משתמש לפי שם (או undefined)
      const r = await pool.query("SELECT username, password, salt, hash FROM users WHERE username = $1", [name]); // נוסף: שאילתת SQL עם פרמטר (בטוח מפני SQL injection) - מחזירה גם את הסיסמה
      return r.rows[0]; // נוסף: השורה הראשונה או undefined
    }, // נוסף: סוף getUser

    async createUser(name, password) { // נוסף: יוצרת משתמש חדש עם סיסמה בטקסט פשוט (מחזירה false אם השם תפוס)
      const r = await pool.query("INSERT INTO users (username, password) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING", [name, password]); // נוסף: מוסיף שורה, ואם השם קיים לא עושה כלום
      return r.rowCount === 1; // נוסף: true אם נוסף משתמש
    }, // נוסף: סוף createUser

    async recordGame(g) { // נוסף: שומרת משחק שנגמר ומעדכנת נצחונות / הפסדים / תיקו
      const client = await pool.connect(); // נוסף: לוקח חיבור אחד מהבריכה (כדי לבצע טרנזקציה)
      try { // נוסף: מנסה
        await client.query("BEGIN"); // נוסף: מתחיל טרנזקציה - או שהכול נשמר או שום דבר
        await client.query("INSERT INTO games (code, player1, moves1, player2, moves2, winner, reason, settings) VALUES ($1::jsonb, $2, $3::jsonb, $4, $5::jsonb, $6, $7, $8::jsonb)", [JSON.stringify(g.code), g.player1, JSON.stringify(g.moves1), g.player2, JSON.stringify(g.moves2), g.winner, g.reason, JSON.stringify(g.settings)]); // נוסף: שומר את המשחק: הקוד, שחקן א' ומהלכיו, שחקן ב' ומהלכיו (מערכים הופכים לטקסט JSON)
        if (g.winner === null) { // נוסף: תיקו
          await client.query("UPDATE users SET draws = draws + 1 WHERE username = ANY($1)", [[g.player1, g.player2]]); // נוסף: מוסיף תיקו לשני השחקנים
        } else { // נוסף: יש מנצח
          const loser = g.winner === g.player1 ? g.player2 : g.player1; // נוסף: המפסיד הוא השחקן השני
          await client.query("UPDATE users SET wins = wins + 1 WHERE username = $1", [g.winner]); // נוסף: מוסיף נצחון למנצח
          await client.query("UPDATE users SET losses = losses + 1 WHERE username = $1", [loser]); // נוסף: מוסיף הפסד למפסיד
        } // נוסף: סוף ה-else
        await client.query("COMMIT"); // נוסף: מאשר את הטרנזקציה
      } catch (err) { // נוסף: אם משהו נכשל
        await client.query("ROLLBACK"); // נוסף: מבטל את כל מה שנעשה בטרנזקציה
        throw err; // נוסף: מעביר את השגיאה הלאה
      } finally { // נוסף: תמיד
        client.release(); // נוסף: מחזיר את החיבור לבריכה
      } // נוסף: סוף try
    }, // נוסף: סוף recordGame

    async getStats(name) { // נוסף: מחזירה סטטיסטיקה אישית וטבלת מובילים
      const me = await pool.query("SELECT wins, losses, draws FROM users WHERE username = $1", [name]); // נוסף: הסטטיסטיקה שלי
      const top = await pool.query("SELECT username, wins, losses, draws FROM users WHERE wins + losses + draws > 0 ORDER BY wins DESC, losses ASC, username ASC LIMIT 10"); // נוסף: 10 השחקנים המובילים
      return { me: me.rows[0] || { wins: 0, losses: 0, draws: 0 }, top: top.rows }; // נוסף: מחזיר את שניהם
    }, // נוסף: סוף getStats

    async getUserGames(name) { // נוסף: רשימת כל המשחקים ששחקן שיחק (החדשים ראשונים)
      const r = await pool.query("SELECT id, player1, player2, winner, to_char(played_at, 'YYYY-MM-DD HH24:MI') AS played_at FROM games WHERE player1 = $1 OR player2 = $1 ORDER BY id DESC LIMIT 100", [name]); // נוסף: משחקים שבהם השחקן היה שחקן א' או ב' (עד 100)
      return r.rows; // נוסף: מחזיר את השורות
    }, // נוסף: סוף getUserGames

    async getGame(id, name, anyPlayer) { // נוסף: מחזירה משחק אחד (הלוח הסופי) - רק אם השחקן השתתף בו; למנהל (anyPlayer=true) - כל משחק
      const r = await pool.query("SELECT id, code, player1, moves1, player2, moves2, winner, reason, settings, to_char(played_at, 'YYYY-MM-DD HH24:MI') AS played_at FROM games WHERE id = $1 AND ($3 OR player1 = $2 OR player2 = $2)", [id, name, anyPlayer === true]); // נוסף: התנאי על השם מונע מאחד לראות משחקים של אחרים, אלא אם זה המנהל ($3 = true)
      return r.rows[0]; // נוסף: המשחק או undefined (עמודות JSONB חוזרות כבר כמערכים)
    }, // נוסף: סוף getGame

    async getAllUsers() { // נוסף: רשימת כל המשתמשים (למנהל) - כולל הסיסמה כפי שנשמרה
      const r = await pool.query("SELECT username, password, wins, losses, draws, to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at FROM users ORDER BY created_at DESC"); // נוסף: שולף שם, סיסמה, סטטיסטיקה ותאריך הרשמה (חשבון ישן שעדיין מוצפן יחזור עם password ריק)
      return r.rows; // נוסף: מחזיר את השורות
    }, // נוסף: סוף getAllUsers

    async deleteUser(name) { // נוסף: מוחקת משתמש מהמסד (המשחקים שלו נשארים בטבלת games)
      const r = await pool.query("DELETE FROM users WHERE username = $1", [name]); // נוסף: מוחק את השורה של המשתמש
      return r.rowCount === 1; // נוסף: true אם נמחק משתמש
    }, // נוסף: סוף deleteUser

    async setPassword(name, password) { // נוסף: קובעת סיסמה חדשה (בטקסט פשוט) למשתמש קיים - ומנקה salt ו-hash ישנים
      const r = await pool.query("UPDATE users SET password = $2, salt = NULL, hash = NULL WHERE username = $1", [name, password]); // נוסף: שומר את הסיסמה החדשה ומוחק את ההצפנה הישנה
      return r.rowCount === 1; // נוסף: true אם המשתמש קיים ועודכן
    }, // נוסף: סוף setPassword

    async getAllGames() { // נוסף: רשימת המשחקים של כל השחקנים (למנהל), החדשים ראשונים
      const r = await pool.query("SELECT id, player1, player2, winner, to_char(played_at, 'YYYY-MM-DD HH24:MI') AS played_at FROM games ORDER BY id DESC LIMIT 200"); // נוסף: עד 200 משחקים אחרונים
      return r.rows; // נוסף: מחזיר את השורות
    }, // נוסף: סוף getAllGames
  }; // נוסף: סוף האובייקט
} // נוסף: סוף createPostgres

// ---------- נוסף: זיכרון (לבדיקות מקומיות) ----------
function createMemory() { // נוסף: אותה ממשק כמו PostgreSQL, אבל בזיכרון
  const users = new Map(); // נוסף: משתמשים לפי שם
  const games = []; // נוסף: רשימת משחקים
  const stamp = () => new Date().toISOString().slice(0, 16).replace("T", " "); // נוסף: זמן בפורמט קריא
  return { // נוסף: הפונקציות
    async init() { console.log("אין DATABASE_URL - משתמשים במסד נתונים בזיכרון (הנתונים יימחקו כשהשרת נכבה)"); }, // נוסף: אין מה ליצור
    async getUser(name) { return users.get(name); }, // נוסף: מחזיר משתמש
    async createUser(name, password) { // נוסף: יוצר משתמש עם סיסמה בטקסט פשוט
      if (users.has(name)) return false; // נוסף: השם תפוס
      users.set(name, { username: name, password, salt: null, hash: null, wins: 0, losses: 0, draws: 0 }); // נוסף: שומר
      return true; // נוסף: הצליח
    }, // נוסף: סוף createUser
    async recordGame(g) { // נוסף: שומר משחק ומעדכן סטטיסטיקה
      games.push({ ...g, id: games.length + 1, played_at: stamp() }); // נוסף: מוסיף לרשימה עם מספר וזמן
      const loser = g.winner === g.player1 ? g.player2 : g.player1; // נוסף: המפסיד
      const bump = (name, field) => { const u = users.get(name); if (u) u[field]++; }; // נוסף: מגדיל מונה אצל משתמש
      if (g.winner === null) { bump(g.player1, "draws"); if (g.player2 !== g.player1) bump(g.player2, "draws"); } // נוסף: תיקו לשניים
      else { bump(g.winner, "wins"); bump(loser, "losses"); } // נוסף: נצחון והפסד
    }, // נוסף: סוף recordGame
    async getStats(name) { // נוסף: סטטיסטיקה
      const u = users.get(name) || { wins: 0, losses: 0, draws: 0 }; // נוסף: הסטטיסטיקה שלי
      const top = [...users.values()].filter((x) => x.wins + x.losses + x.draws > 0) // נוסף: רק מי ששיחק
        .sort((a, b) => b.wins - a.wins || a.losses - b.losses || a.username.localeCompare(b.username)) // נוסף: מיון כמו ב-SQL
        .slice(0, 10).map(({ username, wins, losses, draws }) => ({ username, wins, losses, draws })); // נוסף: 10 ראשונים
      return { me: { wins: u.wins, losses: u.losses, draws: u.draws }, top }; // נוסף: מחזיר הכול
    }, // נוסף: סוף getStats
    async getUserGames(name) { // נוסף: רשימת המשחקים של שחקן
      return games.filter((g) => g.player1 === name || g.player2 === name).reverse().slice(0, 100) // נוסף: החדשים ראשונים
        .map(({ id, player1, player2, winner, played_at }) => ({ id, player1, player2, winner, played_at })); // נוסף: רק השדות לרשימה
    }, // נוסף: סוף getUserGames
    async getGame(id, name, anyPlayer) { // נוסף: משחק אחד, רק אם השחקן השתתף בו (או שהמבקש הוא המנהל)
      return games.find((g) => g.id === id && (anyPlayer === true || g.player1 === name || g.player2 === name)); // נוסף: מחפש לפי מספר ושם (המנהל רואה הכול)
    }, // נוסף: סוף getGame
    async getAllUsers() { // נוסף: רשימת כל המשתמשים (כולל הסיסמה)
      return [...users.values()].map(({ username, password, wins, losses, draws }) => ({ username, password, wins, losses, draws, created_at: "-" })); // נוסף: שדות להצגה
    }, // נוסף: סוף getAllUsers
    async deleteUser(name) { return users.delete(name); }, // נוסף: מוחק משתמש (true אם היה קיים)
    async setPassword(name, password) { // נוסף: סיסמה חדשה למשתמש (טקסט פשוט)
      const u = users.get(name); // נוסף: מחפש את המשתמש
      if (!u) return false; // נוסף: לא קיים
      u.password = password; u.salt = null; u.hash = null; // נוסף: מחליף את הסיסמה ומנקה הצפנה ישנה
      return true; // נוסף: עודכן
    }, // נוסף: סוף setPassword
    async getAllGames() { // נוסף: כל המשחקים של כל השחקנים
      return [...games].reverse().slice(0, 200).map(({ id, player1, player2, winner, played_at }) => ({ id, player1, player2, winner, played_at })); // נוסף: החדשים ראשונים
    }, // נוסף: סוף getAllGames
  }; // נוסף: סוף האובייקט
} // נוסף: סוף createMemory

module.exports = process.env.DATABASE_URL ? createPostgres() : createMemory(); // נוסף: בוחר PostgreSQL אם יש DATABASE_URL, אחרת זיכרון
