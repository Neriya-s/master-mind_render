# שרת המשחק (Python): מגיש את קבצי האתר ומנהל את משחקי ה-WebSocket (חדרים עם קוד, משחק חוזר, הרשמה / התחברות, סטטיסטיקות ומנהל).
# הרצה במחשב:  pip install -r requirements.txt   ואז:   python server.py   ואז לפתוח http://localhost:8080
# ב-Render:  Build Command = pip install -r requirements.txt   |   Start Command = python server.py
import asyncio
import hmac
import json
import os
import re
import secrets
from pathlib import Path

import db as database
import game_logic as logic

PORT = int(os.environ.get("PORT", 8080))  # Render קובע את הפורט במשתנה PORT
ADMIN_NAME = os.environ.get("ADMIN_USERNAME", "Neriya_s")  # משתמש עם השם הזה (נרשם ב-sign in) הוא המנהל
PUBLIC_DIR = Path(__file__).parent / "public"  # תיקיית קבצי האתר
GAME_PAGE = "HTML_Bullseye_project_claude.html"  # דף המשחק
NAME_RE = re.compile(r"^\w{2,20}$")  # שם משתמש: 2-20 אותיות, ספרות או _
ROOM_RE = re.compile(r"^[A-Z]{5}$")  # קוד חדר: בדיוק 5 אותיות גדולות באנגלית

db = database.create_db()
rooms = {}  # חדרים פתוחים שמחכים לשחקן שני - קוד החדר -> השחקן שיצר אותו
players = set()  # כל השחקנים המחוברים
background_tasks = set()  # שומר על משימות רקע (שמירת משחקים) כדי שלא ייעלמו באמצע


class Player:
    def __init__(self, ws):
        self.ws = ws
        self.name = None  # שם המשתמש (None = לא מחובר)
        self.game = None  # המשחק הנוכחי
        self.idx = None  # 0 או 1 במשחק
        self.settings = None  # ההגדרות של החדר שיצר
        self.room = None  # קוד החדר הפתוח שיצר


def log(*args):
    print(*args, flush=True)


def is_admin(p):
    return p.name is not None and p.name == ADMIN_NAME


async def send(p, data):
    """שולחת הודעת JSON לשחקן (אם החיבור עדיין פתוח)"""
    if not p.ws.closed:
        try:
            await p.ws.send_str(json.dumps(data))
        except Exception:
            pass  # החיבור נסגר באמצע - לא משנה


def same_text(a, b):
    return hmac.compare_digest(a.encode(), b.encode())  # השוואה בטוחה


def save_game(game, winner, reason):
    """שומרת משחק שנגמר במסד הנתונים (ברקע, בלי לעכב את המשחק)"""
    async def run():
        try:
            await db.record_game({"player1": game["players"][0].name, "player2": game["players"][1].name, "winner": winner, "reason": reason,
                                  "settings": game["settings"], "code": game["code"], "moves1": game["history"][0], "moves2": game["history"][1]})
        except Exception as err:
            log("שגיאת מסד נתונים:", err)
    task = asyncio.ensure_future(run())
    background_tasks.add(task)
    task.add_done_callback(background_tasks.discard)


async def end_game(p):
    """השחקן עוזב את המשחק / החדר שלו (גם בהתנתקות)"""
    game = p.game
    if not game:
        return
    opponent = game["players"][1 - p.idx]
    for x in game["players"]:  # מנתק את שני השחקנים מהמשחק
        x.game = None
        x.idx = None
    if not game["over"]:  # עזיבה באמצע משחק - היריב מנצח
        game["over"] = True
        await send(opponent, {"type": "game_over", "result": "win", "color": "blue", "code": game["code"], "reason": "opponent_left"})
        if game["moves"][0] + game["moves"][1] > 0:  # שומר רק אם כבר שוחקו ניחושים (כדי שאי אפשר "לחטוף" נצחון בעזיבה מיידית)
            save_game(game, opponent.name, "opponent_left")
    else:  # המשחק כבר נגמר והשחקן עוזב את החדר (גם אם לחץ קודם על play again)
        await send(opponent, {"type": "opponent_left_room"})


# ---------- הרשמה / התחברות ----------
async def read_credentials(p, msg):
    name = str(msg.get("username") or "").strip()
    password = str(msg.get("password") or "")
    if not NAME_RE.match(name):
        await send(p, {"type": "error", "message": "שם משתמש: 2-20 אותיות, ספרות או _"})
        return None
    if len(password) < 4 or len(password) > 100:
        await send(p, {"type": "error", "message": "הסיסמה חייבת להכיל 4-100 תווים"})
        return None
    return name, password


async def handle_signup(p, msg):
    """הרשמה - יוצרת חשבון חדש ומחברת אליו (נכשלת אם השם תפוס)"""
    creds = await read_credentials(p, msg)
    if not creds:
        return
    name, password = creds
    if not await db.create_user(name, password):
        return await send(p, {"type": "error", "message": "שם המשתמש כבר תפוס"})
    p.name = name
    await send(p, {"type": "auth_ok", "username": name, "admin": name == ADMIN_NAME})  # המשתמש Neriya_s הוא אוטומטית מנהל


async def handle_login(p, msg):
    """התחברות לחשבון קיים (נכשלת אם המשתמש לא קיים)"""
    creds = await read_credentials(p, msg)
    if not creds:
        return
    name, password = creds
    user = await db.get_user(name)
    if not user:
        return await send(p, {"type": "error", "message": "המשתמש לא קיים - אפשר להירשם עם sign in"})
    ok = same_text(password, user["password"])  # משווה לסיסמה השמורה
    if not ok:
        return await send(p, {"type": "error", "message": "סיסמה שגויה"})
    p.name = name
    await send(p, {"type": "auth_ok", "username": name, "admin": name == ADMIN_NAME})


async def handle_logout(p):
    """התנתקות מהחשבון (החיבור לשרת נשאר פתוח)"""
    close_room(p)
    await end_game(p)
    p.name = None
    await send(p, {"type": "logged_out"})


# ---------- חדרים ----------
def close_room(p):
    """סוגרת את החדר הפתוח של השחקן (אם יצר אחד)"""
    if p.room:
        rooms.pop(p.room, None)
        p.room = None


def make_room_code():
    """מגרילה קוד חדר חדש של 5 אותיות גדולות שעוד לא בשימוש"""
    while True:
        code = "".join(chr(65 + secrets.randbelow(26)) for _ in range(5))
        if code not in rooms:
            return code


async def handle_create_room(p, msg):
    if p.game:
        return await send(p, {"type": "error", "message": "אתה כבר במשחק"})
    settings = logic.clean_settings(msg.get("settings"))
    if not settings:
        return await send(p, {"type": "error", "message": "הגדרות משחק לא חוקיות"})
    close_room(p)  # לשחקן יש רק חדר אחד
    p.settings = settings
    p.room = make_room_code()
    rooms[p.room] = p
    await send(p, {"type": "room_created", "code": p.room})


async def handle_join_room(p, msg):
    if p.game:
        return await send(p, {"type": "error", "message": "אתה כבר במשחק"})
    code = str(msg.get("code") or "").strip().upper()  # אותיות קטנות נחשבות כגדולות
    if not ROOM_RE.match(code):
        return await send(p, {"type": "error", "message": "קוד חדר חייב להיות 5 אותיות באנגלית"})
    opponent = rooms.get(code)
    if not opponent:
        return await send(p, {"type": "error", "message": "החדר לא נמצא"})
    if opponent is p:
        return await send(p, {"type": "error", "message": "אי אפשר להצטרף לחדר של עצמך"})
    close_room(opponent)  # החדר נסגר - הוא כבר לא פתוח
    close_room(p)
    await start_game(opponent, p)


async def start_game(host, joiner):
    """מתחילה משחק בין יוצר החדר (host) למצטרף (joiner) - ההגדרות הן של יוצר החדר"""
    turn = secrets.randbelow(2)  # מי מתחיל (0 או 1)
    settings = host.settings
    game = {"players": [host, joiner], "turn": turn, "settings": settings, "code": logic.make_code(settings),
            "moves": [0, 0], "history": [[], []], "solved": [False, False], "over": False, "rematch": [False, False]}
    for i, player in enumerate(game["players"]):
        player.game = game
        player.idx = i
    log("משחק חדש: %s נגד %s | קוד: %s | הגדרות: %s" % (host.name, joiner.name, game["code"], settings))  # ב-Render: לשונית Logs
    for i, player in enumerate(game["players"]):
        await send(player, {"type": "match_start", "opponent": game["players"][1 - i].name, "your_turn": turn == i, "settings": settings})  # הקוד לא נשלח


async def handle_play_again(p):
    """שחקן לחץ על play again אחרי שהמשחק נגמר"""
    game = p.game
    if not game:
        return await send(p, {"type": "opponent_left_room"})  # אין משחק - היריב כבר עזב את החדר
    if not game["over"]:
        return await send(p, {"type": "error", "message": "המשחק עוד לא נגמר"})
    game["rematch"][p.idx] = True
    if game["rematch"][0] and game["rematch"][1]:
        return await start_game(game["players"][0], game["players"][1])  # שניהם מוכנים - משחק חדש באותו חדר עם אותן הגדרות
    await send(p, {"type": "rematch_waiting"})
    await send(game["players"][1 - p.idx], {"type": "opponent_wants_rematch"})


# ---------- משחק ----------
async def handle_move(p, msg):
    game = p.game
    if not game:
        return await send(p, {"type": "error", "message": "אתה לא במשחק"})
    if game["over"]:
        return await send(p, {"type": "error", "message": "המשחק נגמר"})
    if game["turn"] != p.idx:
        return await send(p, {"type": "error", "message": "זה לא התור שלך"})
    move = logic.clean_move(msg.get("move"), game["settings"])
    if move is None:
        return await send(p, {"type": "error", "message": "ניחוש לא תקין"})
    bulls = logic.count_bull(game["code"], move)
    bullseyes = logic.count_bullseye(game["code"], move)
    game["moves"][p.idx] += 1
    game["history"][p.idx].append(move)
    if bullseyes == game["settings"]["code_length"]:
        game["solved"][p.idx] = True
    results = logic.game_results(game)
    game["turn"] = 1 - p.idx
    opponent = game["players"][game["turn"]]
    await send(p, {"type": "move_ok", "your_turn": False, "bulls": bulls, "bullseyes": bullseyes})
    await send(opponent, {"type": "opponent_move", "move": move, "your_turn": results is None, "bulls": bulls, "bullseyes": bullseyes})
    if results:
        game["over"] = True
        for i, player in enumerate(game["players"]):
            await send(player, {"type": "game_over", "result": results[i][0], "color": results[i][1], "code": game["code"]})
        winner_index = next((i for i, r in enumerate(results) if r[0] == "win"), -1)
        save_game(game, None if winner_index == -1 else game["players"][winner_index].name, "finished")


# ---------- נתונים מהמסד ----------
async def db_error(p, err):
    log("שגיאת מסד נתונים:", err)
    await send(p, {"type": "error", "message": "שגיאה בקריאת הנתונים"})


async def handle_stats(p):
    try:
        await send(p, {"type": "stats", **(await db.get_stats(p.name))})
    except Exception as err:
        await db_error(p, err)


async def handle_my_games(p, msg):
    try:
        all_games = msg.get("all") is True
        if all_games and not is_admin(p):
            return await send(p, {"type": "error", "message": "אין הרשאה"})
        games = await (db.get_all_games() if all_games else db.get_user_games(p.name))
        await send(p, {"type": "my_games", "all": all_games, "games": games})
    except Exception as err:
        await db_error(p, err)


async def handle_game_view(p, msg):
    game_id = msg.get("id")
    if isinstance(game_id, float) and game_id.is_integer():
        game_id = int(game_id)
    if not isinstance(game_id, int) or isinstance(game_id, bool) or game_id < 1:
        return await send(p, {"type": "error", "message": "מספר משחק לא תקין"})
    try:
        g = await db.get_game(game_id, p.name, is_admin(p))
        if not g:
            return await send(p, {"type": "error", "message": "המשחק לא נמצא"})
        rows = lambda moves: [{"move": m, "bulls": logic.count_bull(g["code"], m), "bullseyes": logic.count_bullseye(g["code"], m)} for m in moves]
        await send(p, {"type": "game_view", "id": game_id, "player1": g["player1"], "player2": g["player2"], "winner": g["winner"], "played_at": g["played_at"],
                       "code": g["code"], "settings": g["settings"], "rows1": rows(g["moves1"]), "rows2": rows(g["moves2"])})
    except Exception as err:
        await db_error(p, err)


# ---------- מנהל ----------
async def handle_admin_users(p):
    if not is_admin(p):
        return await send(p, {"type": "error", "message": "אין הרשאה"})
    try:
        await send(p, {"type": "admin_users", "users": await db.get_all_users()})
    except Exception as err:
        await db_error(p, err)


async def handle_admin_delete(p, msg):
    if not is_admin(p):
        return await send(p, {"type": "error", "message": "אין הרשאה"})
    name = str(msg.get("username") or "")
    if name == ADMIN_NAME:
        return await send(p, {"type": "error", "message": "אי אפשר למחוק את חשבון המנהל"})
    try:
        if not await db.delete_user(name):
            return await send(p, {"type": "error", "message": "המשתמש לא נמצא"})
        for other in list(players):  # אם המשתמש המחוק מחובר כרגע - מנתקים אותו
            if other.name == name:
                await send(other, {"type": "error", "message": "החשבון שלך נמחק"})
                await other.ws.close()
        log("המנהל מחק את המשתמש", name)
        await send(p, {"type": "info", "message": "User deleted: " + name})
        await handle_admin_users(p)  # מרענן את הרשימה
    except Exception as err:
        log("שגיאת מסד נתונים:", err)
        await send(p, {"type": "error", "message": "שגיאה במחיקה"})


async def handle_admin_reset(p, msg):
    if not is_admin(p):
        return await send(p, {"type": "error", "message": "אין הרשאה"})
    name = str(msg.get("username") or "")
    password = str(msg.get("password") or "")
    if len(password) < 4 or len(password) > 100:
        return await send(p, {"type": "error", "message": "הסיסמה חייבת להכיל 4-100 תווים"})
    try:
        ok = await db.set_password(name, password)
        await send(p, {"type": "info", "message": "Password changed for " + name} if ok else {"type": "error", "message": "המשתמש לא נמצא"})
    except Exception as err:
        log("שגיאת מסד נתונים:", err)
        await send(p, {"type": "error", "message": "שגיאה בעדכון"})


# ---------- הודעות מהלקוח ----------
async def handle_message(p, raw):
    """מטפלת בהודעה אחת שהגיעה מהלקוח"""
    try:
        msg = json.loads(raw)
    except ValueError:
        return await send(p, {"type": "error", "message": "הודעה לא תקינה"})
    if not isinstance(msg, dict) or not isinstance(msg.get("type"), str):
        return await send(p, {"type": "error", "message": "הודעה לא תקינה"})
    kind = msg["type"]
    try:
        if kind == "login" and not p.name:
            await handle_login(p, msg)
        elif kind == "signup" and not p.name:
            await handle_signup(p, msg)
        elif not p.name:
            await send(p, {"type": "error", "message": "צריך להתחבר קודם"})
        elif kind == "create_room":
            await handle_create_room(p, msg)
        elif kind == "join_room":
            await handle_join_room(p, msg)
        elif kind == "play_again":
            await handle_play_again(p)
        elif kind == "move":
            await handle_move(p, msg)
        elif kind == "stats":
            await handle_stats(p)
        elif kind == "my_games":
            await handle_my_games(p, msg)
        elif kind == "game_view":
            await handle_game_view(p, msg)
        elif kind == "admin_users":
            await handle_admin_users(p)
        elif kind == "admin_delete_user":
            await handle_admin_delete(p, msg)
        elif kind == "admin_reset_password":
            await handle_admin_reset(p, msg)
        elif kind == "logout":
            await handle_logout(p)
        elif kind == "leave":
            close_room(p)
            await end_game(p)
            await send(p, {"type": "left"})
        else:
            await send(p, {"type": "error", "message": "פעולה לא מוכרת: " + kind})
    except Exception as err:
        log("שגיאה:", repr(err))
        await send(p, {"type": "error", "message": "שגיאת שרת"})


async def disconnect(p):
    """השחקן התנתק - סוגרת את החדר שלו ועוזבת את המשחק"""
    players.discard(p)
    close_room(p)
    await end_game(p)


# ---------- שרת האינטרנט ----------
def create_app():
    from aiohttp import web, WSMsgType  # נטענת כאן כדי שאפשר יהיה לבדוק את הלוגיקה גם בלי aiohttp

    async def index(request):
        ws = web.WebSocketResponse(heartbeat=30, max_msg_size=64 * 1024)
        if not ws.can_prepare(request).ok:  # בקשה רגילה של דפדפן - מחזירים את דף המשחק
            return web.FileResponse(PUBLIC_DIR / GAME_PAGE)
        await ws.prepare(request)  # בקשת WebSocket - מתחברים לשחקן
        p = Player(ws)
        players.add(p)
        try:
            async for message in ws:
                if message.type == WSMsgType.TEXT:
                    await handle_message(p, message.data)
                elif message.type == WSMsgType.ERROR:
                    break
        finally:
            await disconnect(p)
        return ws

    async def static_file(request):  # שאר קבצי האתר (JS, תמונות) - רק מתוך תיקיית public
        path = (PUBLIC_DIR / request.match_info["filename"]).resolve()
        if PUBLIC_DIR.resolve() not in path.parents or not path.is_file():
            raise web.HTTPNotFound()
        return web.FileResponse(path)

    async def on_startup(app):
        try:
            await db.init()
        except Exception as err:
            log("שגיאה בהתחברות למסד הנתונים:", err)
            raise

    async def on_cleanup(app):
        await db.close()

    app = web.Application()
    app.router.add_get("/", index)
    app.router.add_get("/{filename:.+}", static_file)
    app.on_startup.append(on_startup)
    app.on_cleanup.append(on_cleanup)
    return app


if __name__ == "__main__":
    from aiohttp import web

    web.run_app(create_app(), host="0.0.0.0", port=PORT, print=lambda text: log("השרת רץ על פורט", PORT))
