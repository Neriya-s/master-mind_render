// נוסף: שרת Node.js שמחליף את שרת הפייתון. מגיש את דף המשחק, מנהל משחקי WebSocket ושומר נתונים ב-SQL.
const http = require("http"); // נוסף: שרת HTTP מובנה של Node
const path = require("path"); // נוסף: עבודה עם נתיבי קבצים
const crypto = require("crypto"); // נוסף: הצפנת סיסמאות והגרלת מי מתחיל
const express = require("express"); // נוסף: ספרייה שמגישה את קבצי המשחק לדפדפן
const { WebSocketServer } = require("ws"); // נוסף: ספריית WebSocket
const db = require("./db"); // נוסף: הגישה למסד הנתונים (SQL)
const logic = require("./game-logic"); // נוסף: לוגיקת המשחק

const PORT = process.env.PORT || 3000; // נוסף: Render קובע את הפורט במשתנה PORT (במחשב שלך - 3000)
const ADMIN_NAME = process.env.ADMIN_USERNAME || "Neriya_s"; // נוסף: שם המשתמש של המנהל (אפשר לשנות במשתנה סביבה ADMIN_USERNAME ב-Render) - רק לו מותר לראות משתמשים, למחוק חשבונות ולראות את כל המשחקים
const PUBLIC_DIR = path.join(__dirname, "public"); // נוסף: התיקייה עם דף המשחק, ה-JS והתמונות
const GAME_PAGE = "HTML_Bullseye_project_claude.html"; // נוסף: קובץ המשחק שמוגש בכתובת הראשית (/)
const NAME_RE = /^[\p{L}\p{N}_]{2,20}$/u; // נוסף: שם משתמש: 2-20 אותיות / ספרות / קו תחתון (מונע תווים מסוכנים)

const app = express(); // נוסף: אפליקציית האינטרנט
app.use(express.static(PUBLIC_DIR)); // נוסף: מגיש את כל הקבצים שבתיקיית public (JS, תמונות)
app.get("/", (req, res) => res.sendFile(path.join(PUBLIC_DIR, GAME_PAGE))); // נוסף: הכתובת הראשית מגישה את דף המשחק - בלי שם קובץ

const server = http.createServer(app); // נוסף: שרת HTTP אחד גם לדף וגם ל-WebSocket (Render נותן פורט אחד)
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 }); // נוסף: שרת ה-WebSocket (הודעות עד 64KB)
const rooms = new Map(); // נוסף: חדרים פתוחים שמחכים לשחקן שני - קוד החדר (5 אותיות גדולות) -> השחקן שיצר אותו
const ROOM_RE = /^[A-Z]{5}$/; // נוסף: קוד חדר תקין: בדיוק 5 אותיות גדולות באנגלית
function isAdmin(p) { return p.name !== null && p.name === ADMIN_NAME; } // נוסף: האם השחקן הוא המנהל (השם נקבע רק אחרי שהסיסמה אומתה)


function send(p, data) { // נוסף: שולחת הודעת JSON לשחקן
  if (p.ws.readyState === 1) p.ws.send(JSON.stringify(data)); // נוסף: רק אם החיבור פתוח (1 = OPEN)
} // נוסף: סוף הפונקציה

function sameText(a, b) { // נוסף: משווה שני טקסטים בצורה שלא חושפת (לפי זמן ההשוואה) כמה תווים היו נכונים
  const x = Buffer.from(a), y = Buffer.from(b); // נוסף: ממיר לבתים
  return x.length === y.length && crypto.timingSafeEqual(x, y); // נוסף: שווים רק אם באותו אורך ובאותו תוכן
} // נוסף: סוף הפונקציה

function hashPassword(password, salt) { // נוסף: משמשת רק לבדיקת חשבונות ישנים שנוצרו כשהסיסמאות עוד נשמרו מוצפנות (חשבונות חדשים שומרים טקסט פשוט)
  return new Promise((resolve, reject) => crypto.scrypt(password, salt, 32, (err, key) => (err ? reject(err) : resolve(key.toString("hex"))))); // נוסף: מחזירה את ההצפנה כטקסט
} // נוסף: סוף הפונקציה

function saveGame(game, winner, reason) { // נוסף: שומרת משחק שנגמר במסד הנתונים (ברקע)
  db.recordGame({ player1: game.players[0].name, player2: game.players[1].name, winner, reason, settings: game.settings, code: game.code, moves1: game.history[0], moves2: game.history[1] }) // נוסף: שולח למסד הנתונים את הקוד ואת המהלכים של כל שחקן (מערך של מערכים)
    .catch((err) => console.error("שגיאת מסד נתונים:", err.message)); // נוסף: אם נכשל - רק מדפיסים, המשחק לא נפגע
} // נוסף: סוף הפונקציה

function endGame(p) { // נוסף: מסיימת משחק כששחקן עוזב או מתנתק
  const game = p.game; // נוסף: המשחק של השחקן
  if (!game) return; // נוסף: אין משחק
  const opponent = game.players[1 - p.idx]; // נוסף: היריב
  game.players.forEach((x) => { x.game = null; x.idx = null; }); // נוסף: מנתק את שני השחקנים מהמשחק
  if (!game.over) { // נוסף: אם המשחק עוד לא נגמר - היריב מנצח בגלל עזיבה
    game.over = true; // נוסף: מסמן שנגמר
    send(opponent, { type: "game_over", result: "win", color: "blue", code: game.code, reason: "opponent_left" }); // נוסף: מודיע ליריב שניצח וחושף את הקוד
    if (game.moves[0] + game.moves[1] > 0) saveGame(game, opponent.name, "opponent_left"); // נוסף: שומר רק אם כבר שוחקו ניחושים (כדי שאי אפשר "לחטוף" נצחון בעזיבה מיידית)
  } else { // נוסף: המשחק כבר נגמר והשחקן עוזב את החדר (גם אם לחץ קודם על play again)
    send(opponent, { type: "opponent_left_room" }); // נוסף: מודיע ליריב שהחדר נסגר
  } // נוסף: סוף ה-if
} // נוסף: סוף הפונקציה

function readCredentials(p, msg) { // נוסף: קוראת ובודקת שם משתמש וסיסמה מההודעה (מחזירה null ושולחת שגיאה אם לא תקינים)
  const name = String(msg.username ?? "").trim(); // נוסף: שם המשתמש
  const password = String(msg.password ?? ""); // נוסף: הסיסמה
  if (!NAME_RE.test(name)) { send(p, { type: "error", message: "שם משתמש: 2-20 אותיות, ספרות או _" }); return null; } // נוסף: בדיקת שם
  if (password.length < 4 || password.length > 100) { send(p, { type: "error", message: "הסיסמה חייבת להכיל 4-100 תווים" }); return null; } // נוסף: בדיקת סיסמה
  return { name, password }; // נוסף: הפרטים תקינים
} // נוסף: סוף הפונקציה

async function handleSignup(p, msg) { // נוסף: הרשמה - יוצרת חשבון חדש ומחברת אליו (נכשלת אם השם תפוס)
  const c = readCredentials(p, msg); // נוסף: שם וסיסמה
  if (!c) return; // נוסף: לא תקינים - כבר נשלחה שגיאה
  if (!(await db.createUser(c.name, c.password))) return send(p, { type: "error", message: "שם המשתמש כבר תפוס" }); // נוסף: השם קיים - אי אפשר להירשם
  p.name = c.name; // נוסף: נרשם ומחובר
  send(p, { type: "auth_ok", username: c.name, admin: c.name === ADMIN_NAME }); // נוסף: מודיע ללקוח (ואם הוא המנהל)
} // נוסף: סוף הפונקציה

async function handleLogin(p, msg) { // נוסף: התחברות לחשבון קיים - הסיסמה נבדקת כטקסט פשוט (נכשלת אם המשתמש לא קיים)
  const c = readCredentials(p, msg); // נוסף: שם וסיסמה
  if (!c) return; // נוסף: לא תקינים - כבר נשלחה שגיאה
  const name = c.name, password = c.password; // נוסף: קיצור
  const user = await db.getUser(name); // נוסף: מחפש את המשתמש במסד הנתונים
  if (!user) return send(p, { type: "error", message: "המשתמש לא קיים - אפשר להירשם עם sign in" }); // נוסף: אין חשבון כזה
  let ok; // נוסף: האם הסיסמה נכונה
  if (user.password !== null && user.password !== undefined) ok = sameText(password, user.password); // נוסף: חשבון רגיל - משווה לסיסמה השמורה
  else { // נוסף: חשבון ישן שנוצר כשהסיסמאות עוד נשמרו מוצפנות
    ok = Boolean(user.salt && user.hash) && sameText(await hashPassword(password, user.salt), user.hash); // נוסף: בודק מול ההצפנה הישנה
    if (ok) await db.setPassword(name, password); // נוסף: אם נכונה - שומר אותה כטקסט פשוט, וכך היא תופיע אצל המנהל מעכשיו
  } // נוסף: סוף ה-else
  if (!ok) return send(p, { type: "error", message: "סיסמה שגויה" }); // נוסף: סיסמה שגויה
  p.name = name; // נוסף: מחובר
  send(p, { type: "auth_ok", username: name, admin: name === ADMIN_NAME }); // נוסף: מודיע ללקוח (ואם הוא המנהל)
} // נוסף: סוף הפונקציה

function handleLogout(p) { // נוסף: התנתקות מהחשבון (החיבור לשרת נשאר פתוח)
  closeRoom(p); // נוסף: סוגר חדר פתוח אם יצר
  endGame(p); // נוסף: אם באמצע משחק / בסוף משחק - עוזב אותו (והיריב מקבל הודעה)
  p.name = null; // נוסף: כבר לא מחובר
  send(p, { type: "logged_out" }); // נוסף: מאשר ללקוח
} // נוסף: סוף הפונקציה

function closeRoom(p) { // נוסף: סוגרת את החדר הפתוח של השחקן (אם יצר אחד)
  if (p.room) { rooms.delete(p.room); p.room = null; } // נוסף: מוחק את החדר מהרשימה
} // נוסף: סוף הפונקציה

function makeRoomCode() { // נוסף: מגרילה קוד חדר חדש של 5 אותיות גדולות שעוד לא בשימוש
  let code; // נוסף: הקוד
  do { // נוסף: חוזר עד שמוצאים קוד פנוי
    code = Array.from({ length: 5 }, () => String.fromCharCode(65 + crypto.randomInt(26))).join(""); // נוסף: 5 אותיות אקראיות בין A ל-Z
  } while (rooms.has(code)); // נוסף: אם הקוד כבר קיים - מגרילים שוב
  return code; // נוסף: מחזיר את הקוד
} // נוסף: סוף הפונקציה

function handleCreateRoom(p, msg) { // נוסף: יצירת חדר חדש והחזרת הקוד שלו
  if (p.game) return send(p, { type: "error", message: "אתה כבר במשחק" }); // נוסף: כבר במשחק
  const settings = logic.cleanSettings(msg.settings); // נוסף: בודק את ההגדרות שהלקוח שלח
  if (!settings) return send(p, { type: "error", message: "הגדרות משחק לא חוקיות" }); // נוסף: הגדרות לא חוקיות
  closeRoom(p); // נוסף: אם כבר יצר חדר קודם - סוגר אותו (לשחקן יש רק חדר אחד)
  p.settings = settings; // נוסף: שומר את ההגדרות של השחקן
  p.room = makeRoomCode(); // נוסף: מגריל קוד
  rooms.set(p.room, p); // נוסף: רושם את החדר
  send(p, { type: "room_created", code: p.room }); // נוסף: שולח ללקוח את הקוד כדי שיציג אותו
} // נוסף: סוף הפונקציה

function handleJoinRoom(p, msg) { // נוסף: הצטרפות לחדר לפי קוד
  if (p.game) return send(p, { type: "error", message: "אתה כבר במשחק" }); // נוסף: כבר במשחק
  const code = String(msg.code ?? "").trim().toUpperCase(); // נוסף: אותיות קטנות הופכות לגדולות
  if (!ROOM_RE.test(code)) return send(p, { type: "error", message: "קוד חדר חייב להיות 5 אותיות באנגלית" }); // נוסף: בדיקת פורמט
  const opponent = rooms.get(code); // נוסף: מי יצר את החדר
  if (!opponent) return send(p, { type: "error", message: "החדר לא נמצא" }); // נוסף: אין חדר כזה
  if (opponent === p) return send(p, { type: "error", message: "אי אפשר להצטרף לחדר של עצמך" }); // נוסף: לא מצטרפים לחדר של עצמנו
  closeRoom(opponent); // נוסף: החדר נסגר - הוא כבר לא פתוח
  closeRoom(p); // נוסף: אם גם המצטרף יצר חדר - סוגרים אותו
  startGame(opponent, p); // נוסף: מתחילים משחק
} // נוסף: סוף הפונקציה

function startGame(opponent, p) { // נוסף: מתחילה משחק בין יוצר החדר (opponent) למצטרף (p)
  const turn = crypto.randomInt(2); // נוסף: מי מתחיל (0 או 1)
  const players = [opponent, p]; // נוסף: שני השחקנים
  const settingsUsed = opponent.settings; // נוסף: ההגדרות הן של מי שיצר את החדר
  const game = { players, turn, settings: settingsUsed, code: logic.makeCode(settingsUsed), moves: [0, 0], history: [[], []], solved: [false, false], over: false, rematch: [false, false] }; // נוסף: מצב המשחק - הקוד הסודי נשמר רק כאן // נוסף: history = רשימת הניחושים של כל שחקן (נשמרת במסד הנתונים בסוף המשחק)
  players.forEach((player, i) => { player.game = game; player.idx = i; }); // נוסף: מחבר כל שחקן למשחק
  console.log(`משחק חדש: ${opponent.name} נגד ${p.name} | קוד: ${JSON.stringify(game.code)} | הגדרות: ${JSON.stringify(game.settings)}`); // נוסף: מדפיס ביומן השרת (ב-Render: לשונית Logs) מי נגד מי ומה הקוד
  players.forEach((player, i) => send(player, { type: "match_start", opponent: players[1 - i].name, your_turn: game.turn === i, settings: game.settings })); // נוסף: מודיע לשניהם (הקוד לא נשלח)
} // נוסף: סוף הפונקציה

function handlePlayAgain(p) { // נוסף: שחקן לחץ על play again אחרי שהמשחק נגמר
  const game = p.game; // נוסף: המשחק האחרון של השחקן
  if (!game) return send(p, { type: "opponent_left_room" }); // נוסף: אין משחק - היריב כבר עזב את החדר
  if (!game.over) return send(p, { type: "error", message: "המשחק עוד לא נגמר" }); // נוסף: אפשר לבקש משחק חוזר רק אחרי שנגמר
  game.rematch[p.idx] = true; // נוסף: השחקן מוכן למשחק נוסף
  if (game.rematch[0] && game.rematch[1]) return startGame(game.players[0], game.players[1]); // נוסף: שניהם מוכנים - משחק חדש באותו חדר עם אותן הגדרות (יוצר החדר נשאר ראשון)
  send(p, { type: "rematch_waiting" }); // נוסף: אומר לשחקן שמחכים ליריב
  send(game.players[1 - p.idx], { type: "opponent_wants_rematch" }); // נוסף: מודיע ליריב שהשחקן רוצה לשחק שוב
} // נוסף: סוף הפונקציה

function handleMove(p, msg) { // נוסף: ניחוש של שחקן
  const game = p.game; // נוסף: המשחק של השחקן
  if (!game) return send(p, { type: "error", message: "אתה לא במשחק" }); // נוסף: לא במשחק
  if (game.over) return send(p, { type: "error", message: "המשחק נגמר" }); // נוסף: המשחק נגמר
  if (game.turn !== p.idx) return send(p, { type: "error", message: "זה לא התור שלך" }); // נוסף: לא התור שלו
  if (!logic.validMove(msg.move, game.settings)) return send(p, { type: "error", message: "ניחוש לא תקין" }); // נוסף: ניחוש לא תקין
  const move = msg.move; // נוסף: הניחוש
  const bulls = logic.countBull(game.code, move); // נוסף: השרת מחשב כמה "בול"
  const bullseyes = logic.countBullseye(game.code, move); // נוסף: השרת מחשב כמה "בול פגיעה"
  game.moves[p.idx] += 1; // נוסף: סופר את הניחוש
  game.history[p.idx].push(move); // נוסף: שומר את הניחוש ברשימת המהלכים של השחקן
  if (bullseyes === game.settings.code_length) game.solved[p.idx] = true; // נוסף: השחקן ניחש את הקוד
  const results = logic.gameResults(game); // נוסף: בודק אם המשחק נגמר
  game.turn = 1 - p.idx; // נוסף: התור עובר ליריב
  const opponent = game.players[game.turn]; // נוסף: היריב
  send(p, { type: "move_ok", your_turn: false, bulls, bullseyes }); // נוסף: שולח לשחקן את התשובה של השרת
  send(opponent, { type: "opponent_move", move, your_turn: results === null, bulls, bullseyes }); // נוסף: שולח ליריב את הניחוש והתשובה (אין תור אם המשחק נגמר)
  if (results) { // נוסף: המשחק נגמר
    game.over = true; // נוסף: מסמן שנגמר
    game.players.forEach((player, i) => send(player, { type: "game_over", result: results[i][0], color: results[i][1], code: game.code })); // נוסף: שולח לכל אחד תוצאה וחושף את הקוד
    const winnerIndex = results.findIndex((r) => r[0] === "win"); // נוסף: אינדקס המנצח (או -1 בתיקו)
    saveGame(game, winnerIndex === -1 ? null : game.players[winnerIndex].name, "finished"); // נוסף: שומר במסד הנתונים
  } // נוסף: סוף ה-if
} // נוסף: סוף הפונקציה

async function handleStats(p) { // נוסף: מחזירה ללקוח נתונים מהמסד (סטטיסטיקה, מובילים, היסטוריה)
  try { // נוסף: מנסה
    send(p, { type: "stats", ...(await db.getStats(p.name)) }); // נוסף: שולף מ-SQL ושולח ללקוח
  } catch (err) { // נוסף: אם נכשל
    console.error("שגיאת מסד נתונים:", err.message); // נוסף: מדפיס ביומן
    send(p, { type: "error", message: "שגיאה בקריאת הנתונים" }); // נוסף: מודיע ללקוח
  } // נוסף: סוף try
} // נוסף: סוף הפונקציה

async function handleMyGames(p, msg) { // נוסף: מחזירה ללקוח את רשימת המשחקים של השחקן (למנהל: msg.all=true מחזיר את המשחקים של כולם)
  try { // נוסף: מנסה
    const all = msg.all === true; // נוסף: האם ביקשו את המשחקים של כולם
    if (all && !isAdmin(p)) return send(p, { type: "error", message: "אין הרשאה" }); // נוסף: רק המנהל מורשה
    send(p, { type: "my_games", all, games: all ? await db.getAllGames() : await db.getUserGames(p.name) }); // נוסף: שולף מ-SQL את המשחקים ושולח ללקוח
  } catch (err) { // נוסף: אם נכשל
    console.error("שגיאת מסד נתונים:", err.message); // נוסף: מדפיס ביומן
    send(p, { type: "error", message: "שגיאה בקריאת הנתונים" }); // נוסף: מודיע ללקוח
  } // נוסף: סוף try
} // נוסף: סוף הפונקציה

async function handleGameView(p, msg) { // נוסף: מחזירה את הלוח הסופי של משחק אחד (רק לשחקן שהשתתף בו)
  const id = Number(msg.id); // נוסף: מספר המשחק שהלקוח ביקש
  if (!Number.isInteger(id) || id < 1) return send(p, { type: "error", message: "מספר משחק לא תקין" }); // נוסף: בודק שזה מספר שלם חיובי
  try { // נוסף: מנסה
    const g = await db.getGame(id, p.name, isAdmin(p)); // נוסף: שולף את המשחק - שחקן רגיל רק אם השתתף בו, המנהל כל משחק
    if (!g) return send(p, { type: "error", message: "המשחק לא נמצא" }); // נוסף: לא קיים או לא שלו
    const rows = (moves) => moves.map((m) => ({ move: m, bulls: logic.countBull(g.code, m), bullseyes: logic.countBullseye(g.code, m) })); // נוסף: מחשב מחדש את הבול והפגיעה לכל ניחוש לפי הקוד השמור
    send(p, { type: "game_view", id, player1: g.player1, player2: g.player2, winner: g.winner, played_at: g.played_at, code: g.code, settings: g.settings, rows1: rows(g.moves1), rows2: rows(g.moves2) }); // נוסף: שולח את הלוח הסופי: הקוד ושתי רשימות הניחושים עם התשובות
  } catch (err) { // נוסף: אם נכשל
    console.error("שגיאת מסד נתונים:", err.message); // נוסף: מדפיס ביומן
    send(p, { type: "error", message: "שגיאה בקריאת הנתונים" }); // נוסף: מודיע ללקוח
  } // נוסף: סוף try
} // נוסף: סוף הפונקציה

async function handleAdminUsers(p) { // נוסף: המנהל מבקש את רשימת כל המשתמשים
  if (!isAdmin(p)) return send(p, { type: "error", message: "אין הרשאה" }); // נוסף: רק המנהל מורשה
  try { // נוסף: מנסה
    send(p, { type: "admin_users", users: await db.getAllUsers() }); // נוסף: שולח את כל המשתמשים כולל הסיסמאות כפי שנשמרו
  } catch (err) { // נוסף: אם נכשל
    console.error("שגיאת מסד נתונים:", err.message); // נוסף: מדפיס ביומן
    send(p, { type: "error", message: "שגיאה בקריאת הנתונים" }); // נוסף: מודיע ללקוח
  } // נוסף: סוף try
} // נוסף: סוף הפונקציה

async function handleAdminDelete(p, msg) { // נוסף: המנהל מוחק חשבון של משתמש
  if (!isAdmin(p)) return send(p, { type: "error", message: "אין הרשאה" }); // נוסף: רק המנהל מורשה
  const name = String(msg.username ?? ""); // נוסף: שם המשתמש למחיקה
  if (name === ADMIN_NAME) return send(p, { type: "error", message: "אי אפשר למחוק את חשבון המנהל" }); // נוסף: הגנה מפני מחיקה בטעות של החשבון שלך
  try { // נוסף: מנסה
    const deleted = await db.deleteUser(name); // נוסף: מוחק מהמסד
    if (!deleted) return send(p, { type: "error", message: "המשתמש לא נמצא" }); // נוסף: לא קיים
    wss.clients.forEach((c) => { if (c.player && c.player.name === name) { send(c.player, { type: "error", message: "החשבון שלך נמחק" }); c.close(); } }); // נוסף: אם המשתמש מחובר כרגע - מנתקים אותו (וכל משחק שלו מסתיים)
    console.log(`המנהל מחק את המשתמש ${name}`); // נוסף: רושם ביומן
    send(p, { type: "info", message: "User deleted: " + name }); // נוסף: מודיע למנהל
    await handleAdminUsers(p); // נוסף: שולח רשימה מעודכנת
  } catch (err) { // נוסף: אם נכשל
    console.error("שגיאת מסד נתונים:", err.message); // נוסף: מדפיס ביומן
    send(p, { type: "error", message: "שגיאה במחיקה" }); // נוסף: מודיע ללקוח
  } // נוסף: סוף try
} // נוסף: סוף הפונקציה

async function handleAdminReset(p, msg) { // נוסף: המנהל קובע סיסמה חדשה למשתמש (במקום לראות את הישנה, שאי אפשר לשחזר)
  if (!isAdmin(p)) return send(p, { type: "error", message: "אין הרשאה" }); // נוסף: רק המנהל מורשה
  const name = String(msg.username ?? ""); // נוסף: שם המשתמש
  const password = String(msg.password ?? ""); // נוסף: הסיסמה החדשה
  if (password.length < 4 || password.length > 100) return send(p, { type: "error", message: "הסיסמה חייבת להכיל 4-100 תווים" }); // נוסף: בדיקת אורך
  try { // נוסף: מנסה
    const ok = await db.setPassword(name, password); // נוסף: שומר את הסיסמה החדשה כטקסט פשוט
    send(p, ok ? { type: "info", message: "Password changed for " + name } : { type: "error", message: "המשתמש לא נמצא" }); // נוסף: מודיע למנהל
  } catch (err) { // נוסף: אם נכשל
    console.error("שגיאת מסד נתונים:", err.message); // נוסף: מדפיס ביומן
    send(p, { type: "error", message: "שגיאה בעדכון" }); // נוסף: מודיע ללקוח
  } // נוסף: סוף try
} // נוסף: סוף הפונקציה

wss.on("connection", (ws) => { // נוסף: בכל פעם שדפדפן מתחבר
  const p = { ws, name: null, game: null, idx: null, settings: null, room: null }; // נוסף: אובייקט השחקן
  ws.player = p; // נוסף: קושר את אובייקט השחקן לחיבור (כדי שאפשר יהיה לנתק משתמש שנמחק)
  ws.isAlive = true; // נוסף: מסמן שהחיבור חי (לבדיקת הלב)
  ws.on("pong", () => { ws.isAlive = true; }); // נוסף: הדפדפן ענה ל-ping - החיבור חי

  ws.on("message", async (raw) => { // נוסף: בכל הודעה מהדפדפן
    let msg; // נוסף: ההודעה אחרי פענוח
    try { msg = JSON.parse(raw.toString()); } catch { return send(p, { type: "error", message: "הודעה לא תקינה" }); } // נוסף: מפענח JSON
    if (!msg || typeof msg.type !== "string") return send(p, { type: "error", message: "הודעה לא תקינה" }); // נוסף: חייב להיות שדה type
    try { // נוסף: מנסה לטפל בהודעה
      if (msg.type === "login" && !p.name) await handleLogin(p, msg); // נוסף: התחברות
      else if (msg.type === "signup" && !p.name) await handleSignup(p, msg); // נוסף: הרשמה
      else if (!p.name) send(p, { type: "error", message: "צריך להתחבר קודם" }); // נוסף: כל השאר דורש התחברות
      else if (msg.type === "create_room") handleCreateRoom(p, msg); // נוסף: יצירת חדר
      else if (msg.type === "join_room") handleJoinRoom(p, msg); // נוסף: הצטרפות לחדר
      else if (msg.type === "play_again") handlePlayAgain(p); // נוסף: בקשה למשחק חוזר באותו חדר
      else if (msg.type === "move") handleMove(p, msg); // נוסף: ניחוש
      else if (msg.type === "stats") await handleStats(p); // נוסף: בקשת נתונים מהמסד
      else if (msg.type === "my_games") await handleMyGames(p, msg); // נוסף: בקשת רשימת המשחקים (שלי, או של כולם למנהל)
      else if (msg.type === "game_view") await handleGameView(p, msg); // נוסף: בקשת הלוח הסופי של משחק מסוים
      else if (msg.type === "admin_users") await handleAdminUsers(p); // נוסף: (מנהל) רשימת כל המשתמשים
      else if (msg.type === "admin_delete_user") await handleAdminDelete(p, msg); // נוסף: (מנהל) מחיקת משתמש
      else if (msg.type === "admin_reset_password") await handleAdminReset(p, msg); // נוסף: (מנהל) סיסמה חדשה למשתמש
      else if (msg.type === "logout") handleLogout(p); // נוסף: התנתקות מהחשבון
      else if (msg.type === "leave") { closeRoom(p); endGame(p); send(p, { type: "left" }); } // נוסף: עזיבת משחק / ביטול חיפוש
      else send(p, { type: "error", message: `פעולה לא מוכרת: ${msg.type}` }); // נוסף: סוג הודעה לא מוכר
    } catch (err) { // נוסף: שגיאה לא צפויה
      console.error(err); // נוסף: מדפיס ביומן
      send(p, { type: "error", message: "שגיאת שרת" }); // נוסף: מודיע ללקוח
    } // נוסף: סוף try
  }); // נוסף: סוף message

  ws.on("close", () => { // נוסף: כשהחיבור נסגר
    closeRoom(p); // נוסף: אם יצר חדר שמחכה - סוגרים אותו
    endGame(p); // נוסף: מסיים משחק פעיל
  }); // נוסף: סוף close
}); // נוסף: סוף connection

setInterval(() => { // נוסף: כל 30 שניות
  wss.clients.forEach((c) => { // נוסף: עובר על כל החיבורים
    if (!c.isAlive) return c.terminate(); // נוסף: לא ענה בפעם הקודמת - סוגר
    c.isAlive = false; // נוסף: מסמן "ממתין לתשובה"
    c.ping(); // נוסף: שולח ping (גם שומר שהחיבור לא ייסגר בגלל חוסר פעילות)
  }); // נוסף: סוף forEach
}, 30000); // נוסף: 30 שניות

db.init() // נוסף: יוצר טבלאות אם צריך
  .then(() => server.listen(PORT, () => console.log(`השרת רץ על פורט ${PORT}`))) // נוסף: מפעיל את השרת
  .catch((err) => { console.error("שגיאה בהתחברות למסד הנתונים:", err.message); process.exit(1); }); // נוסף: אם אין חיבור למסד - מדפיס ויוצא
