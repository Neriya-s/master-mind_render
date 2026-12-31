# גישה למסד הנתונים. אם יש משתנה סביבה DATABASE_URL - משתמשים ב-PostgreSQL של Render.
# אם אין - משתמשים בזיכרון (נמחק בכל הפעלה), כדי שאפשר יהיה לנסות את השרת במחשב בלי מסד נתונים.
import json
import os
import ssl
from datetime import datetime, timezone


def log(*args):
    print(*args, flush=True)


def _count(status):
    """asyncpg מחזיר טקסט כמו 'DELETE 1' או 'INSERT 0 1' - לוקחת את המספר האחרון"""
    return int(status.split()[-1])


# ---------- PostgreSQL ----------
class PostgresDB:
    def __init__(self, url):
        self.url = url
        self.pool = None

    async def init(self):
        """מתחברת למסד ויוצרת את הטבלאות אם הן עדיין לא קיימות"""
        import asyncpg  # נטענת רק כשבאמת צריך אותה

        if os.environ.get("DATABASE_SSL") == "false":
            ssl_option = False
        else:
            ssl_option = ssl.create_default_context()  # חיבור מוצפן (בלי בדיקת תעודה, כמו בגרסת ה-Node)
            ssl_option.check_hostname = False
            ssl_option.verify_mode = ssl.CERT_NONE

        async def setup_connection(conn):  # עמודות JSONB יומרו אוטומטית בין פייתון ל-JSON
            await conn.set_type_codec("jsonb", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")

        self.pool = await asyncpg.create_pool(self.url, ssl=ssl_option, min_size=1, max_size=10, init=setup_connection)

        # טבלאות ישנות (עם salt / hash / העמודה moves) נמחקות פעם אחת ונוצרות מחדש נקי; טבלאות חדשות נשארות עם הנתונים שלהן
        legacy = await self.pool.fetchval("""SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND ((table_name = 'users' AND column_name IN ('salt', 'hash')) OR (table_name = 'games' AND column_name = 'moves'))
        )""")
        if legacy:
            log("נמצאו טבלאות ישנות - מוחק אותן ויוצר מחדש (כל המשתמשים והמשחקים הקודמים נמחקים)")
            await self.pool.execute("DROP TABLE IF EXISTS games")
            await self.pool.execute("DROP TABLE IF EXISTS users")
        await self.pool.execute("""CREATE TABLE IF NOT EXISTS users (
            username   TEXT PRIMARY KEY,
            password   TEXT NOT NULL,
            wins       INTEGER NOT NULL DEFAULT 0,
            losses     INTEGER NOT NULL DEFAULT 0,
            draws      INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )""")  # username הוא PRIMARY KEY ולכן אי אפשר שיהיו שני משתמשים עם אותו שם; הסיסמה נשמרת כטקסט פשוט
        await self.pool.execute("""CREATE TABLE IF NOT EXISTS games (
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
        )""")  # הקוד הסודי, שחקן א' והמהלכים שלו, שחקן ב' והמהלכים שלו, מי ניצח, הגדרות וזמן

    async def close(self):
        if self.pool:
            await self.pool.close()

    async def get_user(self, name):
        """מחזירה משתמש לפי שם (או None)"""
        row = await self.pool.fetchrow("SELECT username, password FROM users WHERE username = $1", name)
        return dict(row) if row else None

    async def create_user(self, name, password):
        """יוצרת משתמש חדש עם סיסמה בטקסט פשוט (מחזירה False אם השם תפוס)"""
        status = await self.pool.execute("INSERT INTO users (username, password) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING", name, password)
        return _count(status) == 1

    async def record_game(self, g):
        """שומרת משחק שנגמר ומעדכנת נצחונות / הפסדים / תיקו (הכול בטרנזקציה אחת)"""
        async with self.pool.acquire() as conn:
            async with conn.transaction():  # או שהכול נשמר או שום דבר
                await conn.execute(
                    "INSERT INTO games (code, player1, moves1, player2, moves2, winner, reason, settings) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
                    g["code"], g["player1"], g["moves1"], g["player2"], g["moves2"], g["winner"], g["reason"], g["settings"])
                if g["winner"] is None:  # תיקו
                    await conn.execute("UPDATE users SET draws = draws + 1 WHERE username = ANY($1::text[])", [g["player1"], g["player2"]])
                else:
                    loser = g["player2"] if g["winner"] == g["player1"] else g["player1"]
                    await conn.execute("UPDATE users SET wins = wins + 1 WHERE username = $1", g["winner"])
                    await conn.execute("UPDATE users SET losses = losses + 1 WHERE username = $1", loser)

    async def get_stats(self, name):
        """מחזירה סטטיסטיקה אישית וטבלת מובילים"""
        me = await self.pool.fetchrow("SELECT wins, losses, draws FROM users WHERE username = $1", name)
        top = await self.pool.fetch("SELECT username, wins, losses, draws FROM users WHERE wins + losses + draws > 0 ORDER BY wins DESC, losses ASC, username ASC LIMIT 10")
        return {"me": dict(me) if me else {"wins": 0, "losses": 0, "draws": 0}, "top": [dict(r) for r in top]}

    async def get_user_games(self, name):
        """רשימת כל המשחקים ששחקן שיחק (החדשים ראשונים)"""
        rows = await self.pool.fetch("SELECT id, player1, player2, winner, to_char(played_at, 'YYYY-MM-DD HH24:MI') AS played_at FROM games WHERE player1 = $1 OR player2 = $1 ORDER BY id DESC LIMIT 100", name)
        return [dict(r) for r in rows]

    async def get_game(self, game_id, name, any_player):
        """מחזירה משחק אחד - רק אם השחקן השתתף בו; למנהל (any_player=True) - כל משחק"""
        row = await self.pool.fetchrow("SELECT id, code, player1, moves1, player2, moves2, winner, reason, settings, to_char(played_at, 'YYYY-MM-DD HH24:MI') AS played_at FROM games WHERE id = $1 AND ($3::boolean OR player1 = $2 OR player2 = $2)", game_id, name, any_player is True)
        return dict(row) if row else None

    async def get_all_users(self):
        """רשימת כל המשתמשים (למנהל) - כולל הסיסמה כפי שנשמרה"""
        rows = await self.pool.fetch("SELECT username, password, wins, losses, draws, to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at FROM users ORDER BY created_at DESC")
        return [dict(r) for r in rows]

    async def delete_user(self, name):
        """מוחקת משתמש מהמסד (המשחקים שלו נשארים בטבלת games)"""
        status = await self.pool.execute("DELETE FROM users WHERE username = $1", name)
        return _count(status) == 1

    async def set_password(self, name, password):
        """קובעת סיסמה חדשה (בטקסט פשוט) למשתמש קיים"""
        status = await self.pool.execute("UPDATE users SET password = $2 WHERE username = $1", name, password)
        return _count(status) == 1

    async def get_all_games(self):
        """רשימת המשחקים של כל השחקנים (למנהל), החדשים ראשונים"""
        rows = await self.pool.fetch("SELECT id, player1, player2, winner, to_char(played_at, 'YYYY-MM-DD HH24:MI') AS played_at FROM games ORDER BY id DESC LIMIT 200")
        return [dict(r) for r in rows]


# ---------- זיכרון (לבדיקות מקומיות) ----------
class MemoryDB:
    """אותו ממשק כמו PostgreSQL, אבל בזיכרון"""

    def __init__(self):
        self.users = {}  # משתמשים לפי שם
        self.games = []  # רשימת משחקים

    @staticmethod
    def _stamp():
        return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")

    async def init(self):
        print("אין DATABASE_URL - משתמשים במסד נתונים בזיכרון (הנתונים יימחקו כשהשרת נכבה)", flush=True)

    async def close(self):
        pass

    async def get_user(self, name):
        user = self.users.get(name)
        return dict(user) if user else None

    async def create_user(self, name, password):
        if name in self.users:
            return False  # השם תפוס
        self.users[name] = {"username": name, "password": password, "wins": 0, "losses": 0, "draws": 0, "created_at": self._stamp()}
        return True

    async def record_game(self, g):
        self.games.append({**g, "id": len(self.games) + 1, "played_at": self._stamp()})
        def bump(name, field):
            if name in self.users:
                self.users[name][field] += 1
        if g["winner"] is None:
            bump(g["player1"], "draws")
            if g["player2"] != g["player1"]:
                bump(g["player2"], "draws")
        else:
            loser = g["player2"] if g["winner"] == g["player1"] else g["player1"]
            bump(g["winner"], "wins")
            bump(loser, "losses")

    async def get_stats(self, name):
        u = self.users.get(name) or {"wins": 0, "losses": 0, "draws": 0}
        played = [x for x in self.users.values() if x["wins"] + x["losses"] + x["draws"] > 0]
        played.sort(key=lambda x: (-x["wins"], x["losses"], x["username"]))  # מיון כמו ב-SQL
        top = [{"username": x["username"], "wins": x["wins"], "losses": x["losses"], "draws": x["draws"]} for x in played[:10]]
        return {"me": {"wins": u["wins"], "losses": u["losses"], "draws": u["draws"]}, "top": top}

    @staticmethod
    def _summary(g):
        return {"id": g["id"], "player1": g["player1"], "player2": g["player2"], "winner": g["winner"], "played_at": g["played_at"]}

    async def get_user_games(self, name):
        mine = [g for g in self.games if g["player1"] == name or g["player2"] == name]
        return [self._summary(g) for g in reversed(mine)][:100]

    async def get_game(self, game_id, name, any_player):
        for g in self.games:
            if g["id"] == game_id and (any_player is True or g["player1"] == name or g["player2"] == name):
                return g
        return None

    async def get_all_users(self):
        return [{"username": u["username"], "password": u["password"], "wins": u["wins"], "losses": u["losses"], "draws": u["draws"], "created_at": u["created_at"]} for u in reversed(list(self.users.values()))]

    async def delete_user(self, name):
        return self.users.pop(name, None) is not None

    async def set_password(self, name, password):
        u = self.users.get(name)
        if not u:
            return False
        u["password"] = password
        return True

    async def get_all_games(self):
        return [self._summary(g) for g in reversed(self.games)][:200]


def create_db():
    """בוחרת PostgreSQL אם יש DATABASE_URL, אחרת זיכרון"""
    url = os.environ.get("DATABASE_URL")
    return PostgresDB(url) if url else MemoryDB()
