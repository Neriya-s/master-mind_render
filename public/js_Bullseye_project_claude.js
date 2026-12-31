
const title_div = document.getElementById("title");
const input_div = document.getElementById("input");
const start_button_div = document.getElementById("start_button_container");
const container_div = document.getElementById("container");
const the_code_div = document.getElementById("the_code")
const back_button_div = document.getElementById("back_button");
const end_overlay_div = document.getElementById("end_overlay");
const end_overlay_main_div = document.getElementById("end_overlay_main");

const duplicates_checkbox = document.getElementById("allow_duplicates_checkbox")
const tries_slide = document.getElementById("tries_range")
const length_slide = document.getElementById("length_range")
const number_colors_slide = document.getElementById("number_colors_range")

const genesis_code_display = 200;
const genesis_player_ansewrs = 1000;
const genesis_color_selection = 10000;
const genesis_bot_answers = 20000;
const genesis_bot_guesses = 30000;

let code_length = Number(length_slide.value);
let num_tries = Number(tries_slide.value);
let number_colors = Number(number_colors_slide.value);
let allow_duplicates = false;
let array_bord;
let color = ["red", "orange", "yellow", "green", "blue", "cyan", "purple", "rgb(255,125,125)", "#7f3f00", "white"];
let array_code;
let temp_code;
let array_guess;
let try_counter = 0;
let color_selected_num = 0;
let idnum = 0;
let is_bot_mode = false;
let is_competition = false;////////


const WS_URL = location.protocol === "file:" ? "ws://localhost:8080" : (location.protocol === "https:" ? "wss://" : "ws://") + location.host; // נוסף: כשהדף מוגש מהשרת - מתחבר לאותה כתובת (wss ב-Render); כשפותחים את קובץ ה-HTML ישירות מהמחשב - מתחבר לשרת המקומי (python server.py) בפורט 8080
const online_container_div = document.getElementById("online_container"); // נוסף: מסך ההתחברות וההמתנה ליריב
const online_status_div = document.getElementById("online_status"); // נוסף: שורת ההודעות במסך ההתחברות
const online_turn_div = document.getElementById("online_turn"); // נוסף: חיווי התור הקבוע בזמן המשחק
const online_go_button = document.getElementById("online_go_button"); // נוסף: כפתור האישור (log in / sign in)
const online_choice_div = document.getElementById("online_choice"); // נוסף: מסך הבחירה בין sign in ל-log in
const online_logout_button = document.getElementById("online_logout_button"); // נוסף: כפתור log out
let online_auth_mode = null; // נוסף: null = מסך הבחירה, "signup" = הרשמה, "login" = התחברות
const online_create_room_button = document.getElementById("online_create_room_button"); // נוסף: כפתור יצירת חדר
const online_join_room_button = document.getElementById("online_join_room_button"); // נוסף: כפתור הצטרפות לחדר
const online_join_box = document.getElementById("online_join_box"); // נוסף: אזור הזנת קוד החדר
const online_stats_div = document.getElementById("online_stats"); // נוסף: אזור שבו מוצגים נתונים מהמסד (סטטיסטיקה, מובילים, היסטוריה)
const online_stats_button = document.getElementById("online_stats_button"); // נוסף: כפתור leaderboard
const online_games_button = document.getElementById("online_games_button"); // נוסף: כפתור my games (רשימת המשחקים שלי)
const online_admin_users_button = document.getElementById("online_admin_users_button"); // נוסף: כפתור all users (מנהל בלבד)
const online_admin_games_button = document.getElementById("online_admin_games_button"); // נוסף: כפתור all games (מנהל בלבד)
let is_online_mode = false; // נוסף: האם אנחנו במצב אונליין
let ws = null; // נוסף: חיבור ה-WebSocket לשרת (null כשאין חיבור)
let online_logged_in = false; // נוסף: האם כבר התחברנו עם שם משתמש וסיסמה
let online_my_turn = false; // נוסף: האם עכשיו התור שלי
let online_opponent_name = ""; // נוסף: שם היריב
let online_my_name = ""; // נוסף: שם המשתמש שלי (כדי לדעת איזה צד בלוח השמור הוא שלי)
let online_is_admin = false; // נוסף: האם אני המנהל (השרת קובע ושולח בהתחברות)
let online_games_all = false; // נוסף: האם רשימת המשחקים שמוצגת היא של כל השחקנים (מנהל בלבד)
let online_end_result = ""; // נוסף: התוצאה שלי במשחק שנגמר (win / lose / drew) - להצגה ליד הכפתורים
let online_waiting_rematch = false; // נוסף: האם לחצתי על play again ואני מחכה ליריב
let online_opponent_rematch = false; // נוסף: האם היריב לחץ על play again
let online_opponent_gone = false; // נוסף: האם היריב עזב את החדר
let online_my_settings = null; // נוסף: ההגדרות שלי (נשלחות לשרת; אם אני מתחיל - משתמשים בהן)

function update_slider_display(range,display_num) {
    display_num.innerHTML = range.value;
}
function build_home() {
    online_exit(); // נוסף: אם היינו במצב אונליין - עוזבים את המשחק ומסתירים את מסך האונליין

    title_div.style.display = "";
    start_button_div.style.display = "";
    settings_container.style.display = "";

    back_button_div.style.display = "none";
    the_code_div.innerHTML = "";
    input_div.innerHTML = "";
    input_div.style.display = "none";
    container_div.innerHTML = "";//מוחק את הלוח הקודם
    container_div.style.display = "none";

}


function build_bord() {

    code_length = Number(length_slide.value);
    num_tries = Number(tries_slide.value);
    number_colors = Number(number_colors_slide.value);
    allow_duplicates = duplicates_checkbox.checked;

    is_bot_mode = false;
    is_competition = true;

    if (!allow_duplicates && code_length > number_colors) {
        show_error("Not enough colors to fill the code")
        return;
    }

    try_counter = 0;

    temp_code = new Array(code_length);

    //מגלה את כפתור החזור
    back_button_div.style.display = "";

    //יוצר מערך ללוח המשחק

    array_bord = new Array(num_tries);//מגדיר מערך לגודל המשחק

    for (let r = 0; r < array_bord.length; r++) {
        array_bord[r] = new Array(code_length)
        for (let c = 0; c < array_bord[r].length; c++) {
            array_bord[r][c] = null;
        }
    }

    container_div.innerHTML = "";//מוחק את הלוח הקודם
    //יוצר את הכפתורים ללוח המשחק
    for (let i = 0; i < num_tries; i++) {
        create_row(i);
    }
    container_div.style.display = "";

    //יוצר מערך לקוד
    array_code = new Array(code_length);

    // בחירה אם הקוד יהיה רנדומלי או ידני על ידי כפתורים
    let choose = "<button onclick='choose_random()' class='random_button'>";
    choose += "random";
    choose += "</button>";
    choose += "<button onclick='manual_code()' class='manual_button'>";
    choose += "manual";
    choose += "</button>";
    the_code_div.innerHTML = choose;


    //מוחק את הכותרת הכפתור וההגדרות
    title_div.style.display = "none";
    start_button_div.style.display = "none";
    settings_container.style.display = "none";

    //יוצר את בחירת הצבע
    create_color_selection(number_colors);
    input_div.style = "";

    set_color(0, document.getElementById(genesis_color_selection));
}

//מקבל מספר ויוצר את השורה של המספר
function create_row(row_num) {

    let button_color = "<div id='row" + row_num + "' class='row_container'>";

    //יוצר את הכפתורים לתשובות
    button_color += create_row_answers(row_num,false);

    //יוצר את הכפתורים ללוח המשחק
    button_color += create_row_guesses(row_num,false);

    //יוצר את הכפתור להגשה
    button_color += create_row_submit(row_num,false);

    button_color += "</div>";//לסגור את הדיב שמכיל את השורה

    container_div.innerHTML += button_color;

}

//יוצר את הכפתורים לתשובות
function create_row_answers(row_num,is_bot_row) {

    let answer_buttons = "";

    if (is_bot_row)
        idnum = genesis_bot_answers + (row_num * code_length);
    else
        idnum = genesis_player_ansewrs + (row_num * code_length);

    answer_buttons += "<div id='row_answers" + row_num + "' class='row_answers'>";
    if (row_num < 9)//מוסיף תווים בלתי נראה כדאי שהשורות יהיו מסודרות
        answer_buttons += "<span>\u00A0\u00A0</span>";
    answer_buttons += (row_num + 1);
    answer_buttons += ".";

    for (let i = 0; i < code_length; i++) {
        answer_buttons += "<button id='" + idnum.toString() + "'; class='button_answer'>";
        answer_buttons += "</button>";

        if (i == Math.ceil(code_length / 2) - 1) {
            answer_buttons += "<br />";
            answer_buttons += "<span>\u00A0\u00A0\u00A0\u00A0\u00A0</span>";
        }

        idnum++;
    }
        answer_buttons += "</div>";

    return answer_buttons
}

//יוצר את הכפתורים ללוח המשחק
function create_row_guesses(row_num, is_bot_row) {

    let guess_buttons = "";

    if (is_bot_row)
        idnum = genesis_bot_guesses + (row_num * code_length);
    else
        idnum = (row_num * code_length);

    guess_buttons += "<div id='row_guesses" + row_num + "' class='row_guesses'>";
    if (row_num < 9)//מוסיף תווים בלתי נראה כדאי שהשורות יהיו מסודרות
        guess_buttons += "<span>\u00A0\u00A0</span>";
    guess_buttons += (row_num + 1);
    guess_buttons += ".";


    for (let c = 0; c < code_length; c++) {
        if(is_competition)
            guess_buttons += "<button id='" + idnum.toString() + "'onclick='change_array(this)'; class='button_color_disabled' disabled>";
        else
            guess_buttons += "<button id='" + idnum.toString() + "'onclick='change_array(this)'; class='the_code' disabled>";

        guess_buttons += " ";
        guess_buttons += "</button>";
        idnum++;
    }
    if (is_bot_row)
        guess_buttons += "</div>";

    return guess_buttons
}

function create_row_submit(row_num,is_bot_only) {

    let submit_button = "";

    idnum = 500 + row_num;

     if(!is_bot_only)
        submit_button += "<button id='" + idnum.toString() + "' onclick='submit(this)' class='button_submit_disabled' disabled>";
    else
         submit_button += "<button id='" + idnum.toString() + "' onclick='submit_bot(this)' class='button_submit' disabled>";

    submit_button += "submit";
    submit_button += "</button>";
    submit_button += "</div>";//לסגור את הדיב של הכפתור של ההגשה וכפתורי הניחוש


    return submit_button;
}

function create_color_selection(number_of_colors) {
    let color_pick = "";
    if (is_competition)
        color_pick = "<button id='"+genesis_color_selection+"' onclick='set_color(0,this)' class='selected_color' style='background-color: red;' >";
    else
    color_pick = "<button id='"+genesis_color_selection+"' class='select_color' style='background-color: red;' >";

    for (let i = 1; i < number_of_colors; i++) {
        color_pick += "<button id='" + (genesis_color_selection +i)+"' onclick='set_color("+i+",this)' class='select_color' style='background-color: "+color[i]+";' >";
    }
    input_div.innerHTML = color_pick;
}

function disable_color_selection(number_of_colors) {
    for (i = 0; i < number_of_colors; i++)
        document.getElementById(genesis_color_selection + i).style.pointerEvents = "none";
}

//משנה את צבע הכפתור לפי המספר שהמשתמש בוחר
let corrant_button = genesis_color_selection;
let pre_button = genesis_color_selection;
function set_color(num_select, selected_button) {
    color_selected_num = num_select;
    corrant_button = selected_button.id;
    let this_id = corrant_button;
    if (pre_button != corrant_button) {
        document.getElementById(pre_button).className = "select_color";
        document.getElementById(this_id).className = "selected_color";
        pre_button = this_id;
    }
}

//משנה את מערך לוח המשחק בכל פעם שלוחצים על כפתור ניחוש(שחור)
function change_array(button) {
    let co = color_selected_num;
    document.getElementById(button.id).style.backgroundColor = color[co];
    document.getElementById(button.id).style.border = "2px solid black";

    // let r = Math.floor(button.id / code_length);//איזה שורה/איפה בטור
    let c = button.id % code_length;//איזה טור/איפה בשורה

    array_bord[try_counter][c] = co;
}

//מקבל מערך נכון ומערך של ניחוש ומחזיר כמה "בול" יש
function count_bull(arr_code_org,arr_code_guess) {

    let temp_bull_code = new Array(code_length);
    for (let i = 0; i < arr_code_org.length; i++) {
        temp_bull_code[i] = arr_code_org[i];
    }

    let bull = 0;
    for (let i = 0; i < code_length; i++) {
        if (temp_bull_code[i] != arr_code_guess[i]) {
            for (let w = 0; w < code_length; w++) {
                if (temp_bull_code[w] == arr_code_guess[i] &&
                    temp_bull_code[w] != arr_code_guess[w]) {
                    bull++;
                    temp_bull_code[w] = null;
                    break;
                }
            }
        }
    }
    return bull;
}

//מקבל מערך נכון ומערך של ניחוש ומחזיר כמה "בול פגיעה" יש
function count_bullseye(arr_code_org, arr_code_guess) {

    let bullseye = 0;
    for (let i = 0; i < code_length; i++) {
        if (arr_code_org[i] == arr_code_guess[i]) {
            bullseye++;
        }
    }
    return bullseye;
}


function submit(button_submit) {
    let submit_id = Number(button_submit.id);
    let try_num = submit_id - 500;

    if (is_array_full(array_bord[try_num])) {//בודק אם המשתמש מילא את כל הקוד
        if (is_online_mode) { // נוסף: במצב אונליין הקוד נמצא רק בשרת, לכן לא מחשבים תשובה כאן
            online_my_move(try_num); // נוסף: שולח את הניחוש לשרת (התשובה תגיע ממנו)
            return; // נוסף: מדלגים על שאר הקוד של submit שמחשב תשובות מקומית
        } // נוסף: סוף ה-if של מצב אונליין

        let bull = count_bull(array_code, array_bord[try_num])
        let bullseye = count_bullseye(array_code, array_bord[try_num])

        disable_row(try_num);//מבטל את השורה הנוכחית

        //משנה את הצבע של הכפתורים של התשובות לפי "בול" ו"בול פגיעה"
        let first = genesis_player_ansewrs + code_length * try_num;
        fill_answers(first, bull, bullseye);


        if (is_bot_mode)
            bot_turn();

        if (!is_end(bullseye))
            activate_row(try_num + 1);//מפעיל את השורה הבאה
        else if (is_bot_mode)
            reveal_moves();

        try_counter++;
    }
}

//משנה את הצבע של הכפתורים של התשובות לפי "בול" ו"בול פגיעה"
function fill_answers(first_id, bulls, bullseyes) {

    for (let i = 0; i < code_length; i++) {
        let button_answer_id = first_id + i;
        let button_answer = document.getElementById(button_answer_id);
        if (bullseyes > 0) {
            button_answer.style.backgroundColor = "red";
            bullseyes--;
        }
        else {
            if (bulls > 0) {
                button_answer.style.backgroundColor = "yellow";
                bulls--;
            }
        }
    }
}

function is_end(bullseye) {

    if (bullseye == code_length && count_bullseye(array_code, currrent_guess_array) == code_length) {
        end_screen("drew", "blue");
        return true;
    }
    if (try_counter == num_tries - 1) {
        if (bullseye < code_length && count_bullseye(array_code, currrent_guess_array) < code_length) {
            end_screen("drew", "red");
            return true;
        }
        if (bullseye == code_length) {
            end_screen("win", "blue");
            return true;
        }
        end_screen("lose", "red");
        return true;
    }
    if (bullseye == code_length) {
        end_screen("win", "blue");
        return true;
    }
    if (count_bullseye(array_code, currrent_guess_array) == code_length) {
        end_screen("lose", "red");
        return true;
    }
    return false;
}
function end_screen(result, end_color) {

    if (is_competition)
        reveal_code(genesis_code_display, array_code);

    let the_result = "you " + result + "!";
    let the_fanction = "";

    if (is_bot_mode) {
        if (!is_competition)
            the_result = "the bot " + result.slice(4);

        the_fanction = "create_bot_array() , bot_build_bord(" + is_competition + ")";
    }
    else if (is_online_mode)  // נוסף: במצב אונליין כפתור play again מחפש יריב חדש
        the_fanction = "online_play_again()";
    else
        the_fanction = "build_bord()";

    input_div.innerHTML = the_result + "<button class='button_play_again' onclick='" + the_fanction + "'>play again?</button > ";

    if (is_online_mode) { // נוסף: במצב אונליין מציגים את כפתורי play again ו-leave room (משחק חוזר באותו חדר)
        online_end_result = result; online_waiting_rematch = false; online_opponent_rematch = false; online_opponent_gone = false; // נוסף: מאפס את מצב המשחק החוזר
        online_render_end_buttons(); // נוסף: מציג את הכפתורים לפי המצב
    }

    if (result == "bot_win")
        end_overlay_main_div.innerHTML = "bot <br />win!";
    else if (result == "bot_lose")
        end_overlay_main_div.innerHTML = "bot <br />lose!";
    else
        end_overlay_main_div.innerHTML = "you <br />" + result + "!";

    end_overlay_main_div.style.color = end_color;

    end_overlay_div.style.display = "block";
}
function hide() {
    end_overlay_div.style.display = "none";
}

function choose_random() {//
    if (allow_duplicates)
        random_code_duplicates();
    else
        random_code_unique();

    //מפעיל את השורה הראשונה
    if (is_competition)
        activate_row(0);
}

function random_code_unique() {
    //יוצר מערך של האינדקסים של הצבעים
    let num_for_colors = new Array(number_colors);
    for (let i = 0; i < num_for_colors.length; i++) {
        num_for_colors[i] = i;
    }
    //מערבב את המערך
    scramble_array(num_for_colors);

    //משווה את הקוד לספרות הראשונות של המערך המעורבב
    for (let i = 0; i < code_length; i++) {
        array_code[i] = num_for_colors[i];
    }

    //יוצר ייצוג של הקוד
    create_code_template()

    //console.log(array_code)
}

function random_code_duplicates() {
    //מגדיר קוד רנדומלי במערך

    let color_code_num;
    for (let i = 0; i < code_length; i++) {
        color_code_num = random_int(0,number_colors-1);
        array_code[i] = color_code_num;
    }

    //יוצר ייצוג של הקוד
    create_code_template()

    //console.log(array_code)
}

function manual_code() {

    //יוצר כפתור שהמשתמש מזין בו את הקוד
    idnum = genesis_code_display;
    let button_color_code = "enter code:";
    for (let c = 0; c < code_length; c++) {
        button_color_code = button_color_code + "<button id='" + idnum.toString() + "'onclick='manual_color_pick(this)' class='the_code_manual'>";
        button_color_code = button_color_code + "";
        button_color_code = button_color_code + "</button>";
        idnum++;
    }
    button_color_code = button_color_code + "<button id='" + idnum.toString() + "' onclick='manual_color_pick_submit()' class='submit_code'>";
    button_color_code = button_color_code + "submit code";
    button_color_code = button_color_code + "</button>";
    the_code_div.innerHTML = button_color_code;

}

function manual_color_pick(button_code) {

    let co = color_selected_num;
    document.getElementById(button_code.id).style.backgroundColor = color[co];
    document.getElementById(button_code.id).style.border = "2px solid black";
    ///
    let button_index = button_code.id - genesis_code_display;
    button_index = Number(button_index);
    temp_code[button_index] = co
    ///
}

function manual_color_pick_submit() {

    if (is_array_full(temp_code) && (allow_duplicates || is_unique_array(temp_code))) {

        for (let i = 0; i < code_length; i++) {
            array_code[i] = temp_code[i]
        }

        //יוצר תצוגה של אורך הקוד
        create_code_template();

        //מפעיל את השורה הראשונה
        activate_row(0)

        set_color(0, document.getElementById(genesis_color_selection));

        //console.log(array_code)
    }
    else
        show_error("cannot use duplicates with current settings");
}


//////////////////////////////////////////
//////////////////////////////////////////

//מערבב מערך
function scramble_array(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]]; // Swap elements
    }
}

//מחזיר מספר שלם בין מינימום למקסימום כולל הקצוות
function random_int(min,max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

//בודק אם מערך מלא
function is_array_full(array_to_check) {
    for (let i = 0; i < array_to_check.length; i++) {
        if (array_to_check[i] == null)
            return false;
    }
    return true;
}

//מפעיל שורה של ניחוש
function activate_row(num_of_row) {
    let current_submit = document.getElementById(500 + num_of_row);
    current_submit.className = "button_submit";
    current_submit.disabled = false;

    let current_button_id = code_length * num_of_row;

    let button_disable = "";

    for (let i = 0; i < code_length; i++) {
        current_button = current_button_id + i;
        button_disable = document.getElementById(current_button);

        button_disable.className = "button_color";
        button_disable.style.cursor = "default";
        button_disable.disabled = false;
    }
}

//מבטל שורה של ניחוש
function disable_row(num_of_row) {
    let current_submit = document.getElementById(500 + num_of_row);
    current_submit.className = "button_submit_disabled";
    current_submit.disabled = true;

    let current_button_id = code_length * num_of_row;

    let button_disable = "";

    for (let i = 0; i < code_length; i++) {
        current_button = current_button_id + i;
        button_disable = document.getElementById(current_button);

        button_disable.className = "button_color_used";
        button_disable.disabled = true;
    }
}

//יוצר תצוגה של אורך הקוד
function create_code_template() {
    idnum = genesis_code_display;
    let button_color_code = "the code:";
    for (let c = 0; c < code_length; c++) {
        button_color_code = button_color_code + "<button id='" + idnum.toString() + "'; class='the_code'>";
        button_color_code = button_color_code + "?";
        button_color_code = button_color_code + "</button>";
        idnum++;
    }
    the_code_div.innerHTML = button_color_code;
}

//מציג את הקוד הנכון
function reveal_code(start_id,array) {
    for (let i = 0; i < array.length; i++) {
        let code_id = i + start_id;
        code_button = document.getElementById(code_id);
        code_button.innerHTML = "";
        code_button.style.backgroundColor = color[array[i]]
    }
}

function is_unique_array(array) {

    let index_array = new Array(number_colors).fill(1);
    for (let i = 0; i < array.length; i++) {
        if (index_array[array[i]] == 0)
            return false;
        index_array[array[i]] = 0;
    }
    return true;
}

function hide_guesses(row_num) {

    idnum = genesis_bot_guesses
    for (let i = 0; i < code_length; i++) {
        current_hidden_guess_id = idnum + (code_length * row_num) + i;
        current_hidden_guess = document.getElementById(current_hidden_guess_id);
        current_hidden_guess.className = "the_code";
        current_hidden_guess.innerHTML = "?";
    }
}

function show_error(error_string) {
    alert(error_string);
    console.error(error_string);
}

///////////////////////////////////////////////////////////////////////
////////////////////////////////////////////////////////////////////////////////
//////////////bot/////////////////////////////////////////////////////////////////
///////////////////////////////////////////////////////////////////////////////////
////////////////////////////////////////////////////////////bot//////////////////
////////////////////////////////////bot///////////////////////////////////////////
///////////////////////////////////////////////////////////////////////////////////
/////////////////////////bot//////////////////////////////////////////////////////
///////////////////////////////////////////////////////////////////////////////////
///////////////////////////////////////////////////////////////bot////////////
//////////////////////////////////////////////////////////////////////

let bot_array

let num_color_bot;//(n <= 9) for dup// בכמה צבעים שונים הבוט יכול להשתמש
// code_length <= 7 for dup// מה אורך הקוד
let bot_moves_array;

let bulls_bot;
let bullseyes_bot;


function choose_bot() {

    code_length = Number(length_slide.value);
    num_tries = Number(tries_slide.value);
    number_colors = Number(number_colors_slide.value);
    allow_duplicates = duplicates_checkbox.checked;

    num_color_bot = number_colors;

    if (!create_bot_array())
        return;

    //מגלה את כפתור החזור
    back_button_div.style.display = "";

    //מוחק את הכותרת הכפתור וההגדרות
    title_div.style.display = "none";
    start_button_div.style.display = "none";
    settings_container.style.display = "none";

    let choose_bot_button = "";///הדיב של the code
    choose_bot_button +="<button class='random_button' onclick='bot_build_bord(false)'>play as code-master</button>"
    choose_bot_button +="<button class='random_button' onclick='bot_build_bord(true)'>play against bot</button>"
    the_code_div.innerHTML = choose_bot_button;
}

function create_bot_array() {
    if (allow_duplicates) {
        if (code_length >= 8 && num_color_bot >= 9) {
            show_error("too many colors")
            return false;
        }
        bot_create_array_duplicates();
    }
    else
        bot_create_array_uniqe();

    if (!allow_duplicates && code_length > number_colors) {
        show_error("Not enough colors to fill the code")
        return false;
    }
    return true;
}

function bot_build_bord(is_game_competition) {

    bot_moves_array = [];
    is_bot_mode = true;
    is_competition = is_game_competition;

    //מוחק את הכפתורים של הבחירה
    the_code_div.innerHTML = "";

    //מוחק את הלוח הקודם
    container_div.innerHTML = "";

    //מגלה את הדיב של הלוח
    container_div.style.display = "";

    try_counter = 0;

    //יוצר את בחירת הצבע
    create_color_selection(number_colors);
    input_div.style = "";

    ////יוצר מערך זמני להזנת המערך
    //temp_code = new Array(code_length);


    if (is_competition) {

        //יוצר מערך לקוד
        array_code = new Array(code_length);

        //יוצר מערך ללוח המשחק
        array_bord = new Array(num_tries);//מגדיר מערך לגודל המשחק

        for (let r = 0; r < array_bord.length; r++) {
            array_bord[r] = new Array(code_length)
            for (let c = 0; c < array_bord[r].length; c++) {
                array_bord[r][c] = null;
            }
        }

        //יוצר את הכפתורים ללוח המשחק
        for (let i = 0; i < num_tries; i++) {
            competition_create_row(i);
        }

        //בחירת קוד רנדומלי
        choose_random()

        set_color(0, document.getElementById(genesis_color_selection));
    }
    else {

        //יוצר את הכפתורים ללוח המשחק
        for (let i = 0; i < num_tries; i++)
            bot_create_row(i);
        activate_row_bot(0);

        disable_color_selection(num_color_bot);

        bot_turn_blind();
    }
}

function bot_create_row(row_num) {

    let button_color = "<div id='row" + row_num + "' class='row_container'>";

    //יוצר את הזנת התשובות לבוט
    button_color += create_row_bot_answers(row_num);

    //יוצר את הכפתור להגשה
    button_color += create_row_submit(row_num,true);

    //יוצר את הכפתורים של הבוט
    button_color += create_row_guesses(row_num, true);

    //יוצר את הכפתורים לתשובות של הבוט
    button_color += create_row_answers(row_num, true);

    button_color += "</div>";//לסגור את הדיב שמכיל את השורה

    container_div.innerHTML += button_color;
}

function competition_create_row(row_num) {

    let button_color = "<div id='row" + row_num + "' class='row_container'>";

    //יוצר את הכפתורים לתשובות של השחקן
    button_color += create_row_answers(row_num, false);

    //יוצר את הכפתורים לשחקן
    button_color += create_row_guesses(row_num, false);

    //יוצר את הכפתור להגשה
    button_color += create_row_submit(row_num,false);


    //יוצר את הכפתורים של הבוט
    button_color += create_row_guesses(row_num, true);

    //יוצר את הכפתורים לתשובות של הבוט
    button_color += create_row_answers(row_num, true);


    button_color += "</div>";//לסגור את הדיב שמכיל את השורה

    container_div.innerHTML += button_color;
}

function submit_bot(button_submit) {

    if (currrent_guess_array == null) {
        show_error("you made a mistake!\nplease restart");
        return;
    }

    let submit_id = Number(button_submit.id);
    let try_num = submit_id - 500;

    bulls_bot = Number(document.getElementById(40000 + (try_num * 2)).value);
    bullseyes_bot = Number(document.getElementById(40000 + (try_num * 2) + 1).value);

    if (!is_valid_answer(bulls_bot, bullseyes_bot)) {
        show_error("invalid input");
        return;
    }

    let bot_first_id = genesis_bot_answers + (code_length * try_counter);
    fill_answers(bot_first_id, bulls_bot, bullseyes_bot);

    if (bullseyes_bot == code_length) {
        end_screen("bot_win", "black");
        disable_row_bot(try_counter);
        return;
    }

    if (try_counter == num_tries - 1) {
        end_screen("bot_lose", "black");
        disable_row_bot(try_counter);
        return;
    }
    try_counter++;

    bot_turn_blind();

    if (currrent_guess_array != null) {
        disable_row_bot(try_counter - 1);
        activate_row_bot(try_counter);
    }
}

function is_valid_answer(bulls,bullseyes) {
    return bulls + bullseyes <= code_length;
}

function create_row_bot_answers(row_num) {

    let bot_answers = "";
    idnum = 40000 + row_num * 2;

    bot_answers += "<div id='bot_answers" + row_num + "' class='row_answers' style='opacity:0'>";

    bot_answers += "How many bulls?";
    bot_answers += "<input type='number' id='" + idnum.toString() + "' min='0' max='"+code_length+"' disabled>";
    bot_answers += "<br />";
    idnum++;
    bot_answers += "How many bullseyes?";
    bot_answers += "<input type='number' id='" + idnum.toString() + "' min='0' max='" + code_length +"'disabled>";

    return bot_answers
}

function activate_row_bot(row_num) {
    let submit_id = 500 + row_num;
    let submit_button = document.getElementById(submit_id);
    submit_button.disabled = false;

    let number_input_id = 40000 + (row_num * 2);
    let number_input = document.getElementById(number_input_id);
    number_input.disabled = false;

    number_input_id++;
    number_input = document.getElementById(number_input_id);
    number_input.disabled = false;

    let numer_input_div = document.getElementById("bot_answers" + row_num);
    numer_input_div.style.opacity = "1";
}

function disable_row_bot(row_num) {
    let submit_id = 500 + row_num;
    let submit_button = document.getElementById(submit_id);
    submit_button.disabled = true;

    let number_input_id = 40000 + (row_num * 2);
    let number_input = document.getElementById(number_input_id);
    number_input.disabled = true;

    number_input_id++;
    number_input = document.getElementById(number_input_id);
    number_input.disabled = true;

    let numer_input_div = document.getElementById("bot_answers" + row_num);
    numer_input_div.style.opacity = "0";
}


function bot_turn() {
    if (try_counter == 0) {
        if (allow_duplicates)
            guess_duplicates();
        else
            guess_unique();
    }
    else
        currrent_guess_array = choose_new_guess(bot_array);
    bot_guess(bot_array);
}

function bot_turn_blind() {
    if (try_counter == 0) {
        if (allow_duplicates)
            guess_duplicates();
        else
            guess_unique();
    }
    else {
        update_bot_array(bot_array, currrent_guess_array, bulls_bot, bullseyes_bot);
        currrent_guess_array = choose_new_guess(bot_array);
    }
    if (currrent_guess_array != null)//אם המשתמש טעה בתשובות שהזין לבוט
        reveal_code(genesis_bot_guesses + (try_counter * code_length), currrent_guess_array);
}

function reveal_moves() {

    idnum = genesis_bot_guesses;
    let current_bot_button_id;

    for (let i = 0; i < bot_moves_array.length; i++)
        for (let j = 0; j < code_length; j++) {
            current_bot_button_id = idnum + (code_length * i) + j;
            current_bot_button = document.getElementById(current_bot_button_id)
            current_bot_button.className = "button_color_used";
            current_bot_button.style.backgroundColor = color[bot_moves_array[i][j]];
            current_bot_button.innerHTML = "";
        }
}

//////////////////////////////////////////

//function bot_full_guess_uniqe() {

//    bot_create_array_uniqe();
//    guess_unique();
//}
//function bot_full_guess_duplicates() {

//    bot_create_array_duplicates();
//    guess_duplicates();
//}
////////////////////////////////////////////
function bot_create_array_uniqe() {

    bot_array = [];
    let free_colors_array = new Array(num_color_bot).fill(1);
    let current_code_array = new Array(0);
    bot_possabilities_array_uniqe(bot_array, current_code_array, free_colors_array)
}

function bot_possabilities_array_uniqe(bot_array, current_array, free_colors_array) {
    if (current_array.length < code_length) {
        for (let i = 0; i < free_colors_array.length; i++)
            if (free_colors_array[i] == 1) {
                current_array.push(i);
                let new_free_colors_array = [...free_colors_array.slice(0, i), 0, ...free_colors_array.slice(i + 1)]
                bot_possabilities_array_uniqe(bot_array, current_array, new_free_colors_array)
                current_array.pop();
            }
    }
    else
        bot_array.push(current_array.slice());
}


//פונקציה שמנחשת את הניחוש הראשון כשאין צבעים שחוזרים על עצמם
function guess_unique() {
    let bot_guess_array = new Array(code_length);
    for (let i = 0; i < bot_guess_array.length; i++)
        bot_guess_array[i] = i;

    currrent_guess_array = bot_guess_array;
}
/////////////////////////////////////////////////////////



function bot_create_array_duplicates() {

    let num_possabilities = Math.pow(num_color_bot, code_length);
    bot_array = new Array(num_possabilities);
    bot_possabilities_array_duplicates(bot_array);
}

function bot_possabilities_array_duplicates(bot_array) {

    let corrent_code_array = new Array(code_length).fill(0);

    for (let i = 0; i < bot_array.length; i++) {
        bot_array[i] = corrent_code_array.slice();
        array_increase(corrent_code_array);
    }
}

function array_increase(array) {

    for (let i = 0; i <array.length; i++) {
        if (array[i] != num_color_bot - 1) {//ה-1 בגלל שהצבעים הם לפי אינדקס שמתחיל מ0 והמשתנה מייצג את אורך מערך אפשרויות הצבעים
            array[i]++;
            break;
        }
        else {
            array[i] = 0;
        }
    }
}

//פונקציה שמנחשת את הניחוש הראשון כשאין צבעים שחוזרים על עצמם
function guess_duplicates() {
    let bot_guess_array = new Array(code_length);
    let i = 0;
    for (; i < code_length / 2; i++)
        bot_guess_array[i] = 0;
    for (; i < code_length; i++)
        bot_guess_array[i] = 1;

    currrent_guess_array = bot_guess_array;
}
//////////////////////////////////////////////////////

let currrent_guess_array = new Array(code_length);
function bot_guess(bot_array) {

        bulls_bot = count_bull(array_code, currrent_guess_array)
        bullseyes_bot = count_bullseye(array_code, currrent_guess_array)

    let bot_first_id = genesis_bot_answers + (code_length * try_counter);
        fill_answers(bot_first_id, bulls_bot, bullseyes_bot);

        hide_guesses(try_counter)

    bot_moves_array.push(currrent_guess_array.slice())
    //console.log('[' + currrent_guess_array + ']' + " ,bulls: " + bulls_bot + " ,bullseys: " + bullseyes_bot);///////

    update_bot_array(bot_array, currrent_guess_array, bulls_bot, bullseyes_bot)

}

let nulls = 0;

function update_bot_array(bot_array, array_guess, bulls_bot, bullseyes_bot) {

    for (let i = 0; i < bot_array.length; i++) {
        if (bot_array[i] != null) {
            if (count_bull(bot_array[i], array_guess) != bulls_bot ||
                count_bullseye(bot_array[i], array_guess) != bullseyes_bot) {
                bot_array[i] = null;
                nulls++;
            }
        }
    }
}


function choose_new_guess(bot_array) {

    let n = 0;
    while (bot_array[n] == null && n < bot_array.length-1)
        n++;
    return bot_array[n]
}

///////////////////////////////////////////
function get_correct_code_index(bot_array) {//for debaging
    for (let i = 0; i < bot_array.length; i++) {
        if (bot_array[i] != null) {
            console.log(bot_array[i])
            return i;
        }
    }
}

//////////////////////////////////////////////////////////////////
/////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////
/////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////
// נוסף: ===== כל הקוד של מצב Online מתחיל כאן =====
// נוסף: הקוד הסודי, חישוב הבול/פגיעה וקביעת המנצח נמצאים רק בשרת
//////////////////////////////////////////////////////////////////
///////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////

function build_online() { // נוסף: נקראת בלחיצה על כפתור Online
    is_bot_mode = false; // נוסף: מבטיח שלא נשאר מצב בוט מהמשחק הקודם
    is_online_mode = true; // נוסף: מסמן שאנחנו במצב אונליין
    back_button_div.style.display = ""; // נוסף: מציג את כפתור החזרה לתפריט
    start_button_div.style.display = "none"; // נוסף: מסתיר את כפתורי בחירת המצב
    online_container_div.style.display = ""; // נוסף: מציג את מסך ההתחברות
    online_refresh_lobby(); // נוסף: מעדכן את הכפתור והשדות לפי מצב ההתחברות
    if (!online_logged_in) online_set_status(online_auth_status()); // נוסף: הודעת הדרכה
    connect_online(); // נוסף: פותח חיבור לשרת
    if (online_logged_in) online_set_status("Logged in as " + online_my_name + ". Press create room or join room."); // נוסף: אם כבר מחוברים - מחכים ללחיצה על create room / join room
} // נוסף: סוף הפונקציה

function connect_online() { // נוסף: פותחת חיבור WebSocket לשרת אם עדיין אין
    if (ws) return; // נוסף: כבר יש חיבור פתוח או בתהליך פתיחה
    ws = new WebSocket(WS_URL); // נוסף: יוצר את החיבור לשרת
    online_set_status("Connecting to the server... (a sleeping server can take up to a minute to wake up)"); // נוסף: שרת חינמי ב-Render נרדם אחרי 15 דקות ללא פעילות והתעוררות לוקחת כדקה
    ws.onopen = () => { if (!online_logged_in) online_set_status("Connected. " + online_auth_status()); } // נוסף: כשהחיבור נפתח מעדכן את המשתמש
    ws.onmessage = (e) => online_handle(JSON.parse(e.data)); // נוסף: כל הודעה מהשרת עוברת לפונקציית הטיפול
    ws.onclose = () => { // נוסף: מה קורה כשהחיבור נסגר או נכשל
        ws = null; // נוסף: מאפס כדי שאפשר יהיה להתחבר מחדש
        online_logged_in = false; // נוסף: אחרי ניתוק צריך להתחבר מחדש
        online_is_admin = false; // נוסף: אחרי ניתוק גם ההרשאה מתאפסת
        online_set_status("Cannot reach the server at " + WS_URL + " - is it running?"); // נוסף: מודיע למשתמש לאיזו כתובת ניסינו להתחבר
        online_refresh_lobby(); // נוסף: מחזיר את שדות ההתחברות
    }; // נוסף: סוף ה-onclose
} // נוסף: סוף הפונקציה

function online_send(obj) { // נוסף: שולחת הודעת JSON לשרת (ממתינה אם החיבור עדיין נפתח)
    if (!ws) return; // נוסף: אין חיבור - אין למי לשלוח
    let socket = ws; // נוסף: שומר את החיבור הנוכחי במשתנה מקומי
    let text = JSON.stringify(obj); // נוסף: ממיר את האובייקט לטקסט JSON
    if (socket.readyState === WebSocket.OPEN) socket.send(text); // נוסף: אם החיבור פתוח - שולחים מיד
    else socket.addEventListener("open", () => socket.send(text), { once: true }); // נוסף: אחרת שולחים ברגע שהחיבור נפתח
} // נוסף: סוף הפונקציה

function online_auth_status() { // נוסף: הודעת הדרכה לפי מסך ההתחברות
    if (online_auth_mode === "signup") return "Sign in: choose a new username and password"; // נוסף: הרשמה
    if (online_auth_mode === "login") return "Log in with your username and password"; // נוסף: התחברות
    return "Choose sign in (new account) or log in (existing account)"; // נוסף: מסך הבחירה
} // נוסף: סוף הפונקציה

function online_choose_auth(mode) { // נוסף: נקראת מכפתורי sign in / log in / back
    online_auth_mode = mode; // נוסף: זוכר מה נבחר
    document.getElementById("online_password").value = ""; // נוסף: מנקה סיסמה קודמת
    online_refresh_lobby(); // נוסף: מעדכן את המסך
    online_set_status(online_auth_status()); // נוסף: הודעה מתאימה
} // נוסף: סוף הפונקציה

function online_logout() { // נוסף: נקראת מכפתור log out
    online_send({ type: "logout" }); // נוסף: מודיע לשרת (סוגר חדר / עוזב משחק)
    online_logged_in = false; // נוסף: כבר לא מחוברים
    online_is_admin = false; // נוסף: ההרשאה מתאפסת
    online_my_name = ""; // נוסף: מוחק את השם
    online_auth_mode = null; // נוסף: חוזרים למסך הבחירה
    document.getElementById("online_username").value = ""; // נוסף: מנקה שם משתמש
    document.getElementById("online_password").value = ""; // נוסף: מנקה סיסמה
    online_refresh_lobby(); // נוסף: מציג את מסך הבחירה
    online_set_status("Logged out. " + online_auth_status()); // נוסף: הודעה למשתמש
} // נוסף: סוף הפונקציה

function online_go() { // נוסף: נקראת מכפתור login
    connect_online(); // נוסף: מוודא שיש חיבור לשרת
    if (!online_logged_in && online_auth_mode !== null) online_send({ type: online_auth_mode, username: document.getElementById("online_username").value, password: document.getElementById("online_password").value }); // נוסף: אחרת שולח שם משתמש וסיסמה (לפי הבחירה: הרשמה או התחברות)
} // נוסף: סוף הפונקציה

function online_refresh_lobby() { // נוסף: מעדכנת את מסך ההתחברות לפי האם כבר מחוברים
    let show_fields = !online_logged_in && online_auth_mode !== null; // נוסף: שדות שם וסיסמה מוצגים רק אחרי שבחרו sign in / log in ובטרם התחברו
    online_choice_div.style.display = !online_logged_in && online_auth_mode === null ? "" : "none"; // נוסף: מסך הבחירה מוצג רק לפני שבחרו
    document.getElementById("online_login").style.display = show_fields ? "" : "none"; // נוסף: שדות שם וסיסמה
    online_go_button.textContent = online_auth_mode === "signup" ? "sign in" : "log in"; // נוסף: הכיתוב של כפתור האישור לפי הבחירה
    online_logout_button.style.display = online_logged_in ? "" : "none"; // נוסף: כפתור log out רק למחוברים
    online_go_button.style.display = show_fields ? "" : "none"; // נוסף: כפתור האישור מוצג רק כשהשדות מוצגים
    online_create_room_button.style.display = online_logged_in ? "" : "none"; // נוסף: כפתור יצירת חדר מוצג רק אחרי התחברות
    online_join_room_button.style.display = online_logged_in ? "" : "none"; // נוסף: כפתור הצטרפות לחדר מוצג רק אחרי התחברות
    if (!online_logged_in) online_join_box.style.display = "none"; // נוסף: אחרי ניתוק מסתירים את שדה הקוד
    online_stats_button.style.display = online_logged_in ? "" : "none"; // נוסף: כפתור הנתונים מוצג רק למי שמחובר
    online_games_button.style.display = online_logged_in ? "" : "none"; // נוסף: גם כפתור המשחקים מוצג רק למי שמחובר
    online_admin_users_button.style.display = online_logged_in && online_is_admin ? "" : "none"; // נוסף: כפתור המשתמשים מוצג רק למנהל
    online_admin_games_button.style.display = online_logged_in && online_is_admin ? "" : "none"; // נוסף: כפתור כל המשחקים מוצג רק למנהל
    if (!online_logged_in) online_stats_div.innerHTML = ""; // נוסף: מנקה נתונים ישנים אחרי ניתוק
} // נוסף: סוף הפונקציה

function online_read_settings() { // נוסף: קוראת את ההגדרות מהסליידרים ובודקת שהן חוקיות (מחזירה null אם לא)
    let settings = { // נוסף: אובייקט עם כל הגדרות המשחק
        code_length: Number(length_slide.value), // נוסף: אורך הקוד
        num_tries: Number(tries_slide.value), // נוסף: מספר ניסיונות
        number_colors: Number(number_colors_slide.value), // נוסף: מספר צבעים
        allow_duplicates: duplicates_checkbox.checked // נוסף: האם מותר לחזור על צבע
    }; // נוסף: סוף האובייקט
    if (!settings.allow_duplicates && settings.code_length > settings.number_colors) { // נוסף: אותה בדיקה כמו ב-build_bord
        show_error("Not enough colors to fill the code"); // נוסף: מציג שגיאה (פונקציה קיימת)
        return null; // נוסף: מסמן שההגדרות לא חוקיות
    } // נוסף: סוף ה-if
    return settings; // נוסף: מחזיר את ההגדרות
} // נוסף: סוף הפונקציה

function online_create_room() { // נוסף: מבקשת מהשרת ליצור חדר חדש (השרת יחזיר קוד)
    online_my_settings = online_read_settings(); // נוסף: קורא את ההגדרות מהסליידרים - הן ההגדרות של המשחק
    if (!online_my_settings) return; // נוסף: הגדרות לא חוקיות - לא יוצרים חדר
    online_join_box.style.display = "none"; // נוסף: מסתיר את שדה הקוד אם היה פתוח
    online_set_status("Creating a room..."); // נוסף: הודעה למשתמש
    online_send({ type: "create_room", settings: online_my_settings }); // נוסף: בקשת יצירת חדר + ההגדרות שלי
} // נוסף: סוף הפונקציה

function online_show_join() { // נוסף: נקראת מכפתור join room - מציגה את שדה הקוד
    online_join_box.style.display = ""; // נוסף: מציג את השדה
    document.getElementById("online_room_code").value = ""; // נוסף: מנקה קוד קודם
    document.getElementById("online_room_code").focus(); // נוסף: מעביר את הסמן לשדה
    online_set_status("Enter the 5-letter room code"); // נוסף: הודעה למשתמש
} // נוסף: סוף הפונקציה

function online_join_room() { // נוסף: שולחת לשרת את קוד החדר שהוזן
    let code = document.getElementById("online_room_code").value.trim().toUpperCase(); // נוסף: אותיות קטנות נחשבות כגדולות
    if (!/^[A-Z]{5}$/.test(code)) { online_set_status("Room code must be 5 letters (A-Z)"); return; } // נוסף: בדיקה מקדימה
    online_set_status("Joining room " + code + "..."); // נוסף: הודעה למשתמש
    online_send({ type: "join_room", code: code }); // נוסף: בקשת הצטרפות
} // נוסף: סוף הפונקציה

function online_set_status(text) { // נוסף: מציגה הודעה למשתמש
    online_status_div.textContent = text; // נוסף: במסך ההתחברות
    online_turn_div.textContent = text; // נוסף: ובחיווי הקבוע בזמן משחק
} // נוסף: סוף הפונקציה

function online_update_turn() { // נוסף: מציגה של מי התור
    online_set_status("vs " + online_opponent_name + " - " + (online_my_turn ? "YOUR TURN" : "opponent's turn")); // נוסף: שם היריב ומי בתור
} // נוסף: סוף הפונקציה

function online_handle(d) { // נוסף: מטפלת בכל הודעה שמגיעה מהשרת
    if (d.type == "auth_ok") online_logged_in = true; // נוסף: ההתחברות הצליחה - זוכרים את זה
    if (!is_online_mode) return; // נוסף: אם יצאנו ממצב אונליין - מתעלמים משאר ההודעות
    if (d.type == "auth_ok") { online_my_name = d.username; online_is_admin = d.admin === true; online_refresh_lobby(); online_set_status("Logged in as " + d.username + ". Press create room or join room."); } // נוסף: אחרי התחברות רק מעדכנים את המסך - המשחק מתחיל רק אחרי יצירת חדר או הצטרפות לחדר
    else if (d.type == "room_created") online_set_status("Room code: " + d.code + " - share it with your friend and wait for them to join"); // נוסף: החדר נוצר - מציג את הקוד
    else if (d.type == "match_start") online_match_start(d); // נוסף: נמצא יריב
    else if (d.type == "rematch_waiting") online_set_status("Waiting for your opponent to play again..."); // נוסף: לחצתי על play again - מחכים ליריב
    else if (d.type == "opponent_wants_rematch") { online_opponent_rematch = true; online_set_status("Your opponent wants to play again!"); online_render_end_buttons(); } // נוסף: היריב לחץ על play again
    else if (d.type == "opponent_left_room") online_opponent_left_room(); // נוסף: היריב יצא מהחדר
    else if (d.type == "move_ok") online_my_result(d); // נוסף: השרת החזיר תשובה על הניחוש שלי
    else if (d.type == "opponent_move") online_opponent_move(d); // נוסף: היריב ניחש והשרת שלח את הניחוש והתשובה
    else if (d.type == "game_over") online_game_end(d); // נוסף: המשחק נגמר - השרת שלח תוצאה וחושף את הקוד
    else if (d.type == "stats") online_stats_received(d); // נוסף: השרת שלח נתונים מהמסד
    else if (d.type == "my_games") online_games_received(d); // נוסף: השרת שלח את רשימת המשחקים שלי
    else if (d.type == "game_view") online_game_view_received(d); // נוסף: השרת שלח את הלוח הסופי של משחק
    else if (d.type == "admin_users") online_admin_users_received(d); // נוסף: (מנהל) השרת שלח את רשימת המשתמשים
    else if (d.type == "info") online_set_status(d.message); // נוסף: הודעת מידע מהשרת (למשל "הסיסמה שונתה")
    else if (d.type == "error") online_set_status("Error: " + d.message); // נוסף: שגיאה מהשרת (סיסמה שגויה, לא התור שלך וכו')
} // נוסף: סוף הפונקציה

function online_match_start(d) { // נוסף: נקראת כשנמצא יריב (d.opponent, d.your_turn, d.settings)
    online_waiting_rematch = false; online_opponent_rematch = false; online_opponent_gone = false; // נוסף: מאפס את מצב המשחק החוזר
    hide(); // נוסף: אם מסך הסיום של המשחק הקודם עוד מוצג - מסתיר אותו
    online_my_turn = d.your_turn; // נוסף: השרת קובע מי מתחיל
    online_opponent_name = d.opponent; // נוסף: שם היריב
    online_build_bord(d.settings); // נוסף: בונה לוח לפי ההגדרות שהשרת שלח
    create_code_template(); // נוסף: מציג את שורת הקוד עם סימני שאלה (פונקציה קיימת) - הקוד עצמו לא ידוע לנו
    if (d.your_turn) activate_row(0); // נוסף: אם אני מתחיל - מפעיל את השורה הראשונה
    online_update_turn(); // נוסף: מציג של מי התור
} // נוסף: סוף הפונקציה

function online_build_bord(settings) { // נוסף: בונה את לוח המשחק לפי הגדרות (בדומה ל-bot_build_bord)
    is_competition = true; // נוסף: לוח אונליין הוא לוח של משחק תחרותי (כמו אצלך במצב competition)
    code_length = settings.code_length; // נוסף: מעדכן את אורך הקוד
    num_tries = settings.num_tries; // נוסף: מעדכן את מספר הניסיונות
    number_colors = settings.number_colors; // נוסף: מעדכן את מספר הצבעים
    allow_duplicates = settings.allow_duplicates; // נוסף: מעדכן האם מותר לחזור על צבע
    try_counter = 0; // נוסף: מתחילים מהניסיון הראשון
    bot_moves_array = []; // נוסף: כאן נשמרים הניחושים של היריב (אותו משתנה שבו הבוט משתמש)
    array_code = new Array(code_length); // נוסף: מערך הקוד - נשאר ריק עד סוף המשחק (השרת חושף אותו רק בסוף)
    temp_code = new Array(code_length); // נוסף: מערך עזר לקוד ידני (כמו במצבים האחרים)
    array_bord = Array.from({ length: num_tries }, () => new Array(code_length).fill(null)); // נוסף: לוח ניחושים ריק
    container_div.innerHTML = ""; // נוסף: מנקה את הלוח הקודם
    for (let i = 0; i < num_tries; i++) competition_create_row(i); // נוסף: בונה שורות עם עמודת היריב (פונקציה קיימת של מצב הבוט)
    container_div.style.display = ""; // נוסף: מציג את הלוח
    title_div.style.display = "none"; // נוסף: מסתיר את הכותרת
    online_container_div.style.display = "none"; // נוסף: מסתיר את מסך ההתחברות
    settings_container.style.display = "none"; // נוסף: מסתיר את ההגדרות
    online_turn_div.style.display = ""; // נוסף: מציג את חיווי התור
    create_color_selection(number_colors); // נוסף: בונה את פלטת הצבעים
    input_div.style = ""; // נוסף: מציג את אזור הפלטה
    pre_button = genesis_color_selection; // נוסף: מאפס את הכפתור שנבחר קודם (אולי כבר לא קיים בפלטה החדשה)
    set_color(0, document.getElementById(genesis_color_selection)); // נוסף: בוחר את הצבע הראשון
} // נוסף: סוף הפונקציה

function online_my_move(try_num) { // נוסף: נקראת מ-submit אחרי שלחצתי על שליחת ניחוש
    disable_row(try_num); // נוסף: נועל את השורה שלי (פונקציה קיימת)
    online_send({ type: "move", move: array_bord[try_num] }); // נוסף: שולח לשרת את מערך הניחוש שלי
    try_counter++; // נוסף: עוברים לשורה הבאה שלי (כמו ב-submit המקורי)
    online_my_turn = false; // נוסף: עכשיו התור של היריב
    online_update_turn(); // נוסף: מעדכן את חיווי התור
} // נוסף: סוף הפונקציה

function online_my_result(d) { // נוסף: השרת החזיר את התשובה (d.bulls, d.bullseyes) לניחוש האחרון שלי
    fill_answers(genesis_player_ansewrs + code_length * (try_counter - 1), d.bulls, d.bullseyes); // נוסף: מציג את התשובה בשורה שזה עתה שלחתי (פונקציה קיימת)
} // נוסף: סוף הפונקציה

function online_opponent_move(d) { // נוסף: נקראת כשמגיע הניחוש של היריב (d.move, d.bulls, d.bullseyes, d.your_turn)
    let row = bot_moves_array.length; // נוסף: מספר השורה של היריב
    bot_moves_array.push(d.move.slice()); // נוסף: שומר את הניחוש כדי לחשוף אותו בסוף המשחק
    fill_answers(genesis_bot_answers + code_length * row, d.bulls, d.bullseyes); // נוסף: מציג את התשובות של הניחוש של היריב (שהשרת חישב)
    hide_guesses(row); // נוסף: מציג את הניחוש שלו כסימני שאלה (פונקציה קיימת)
    online_my_turn = d.your_turn; // נוסף: השרת קובע אם עכשיו התור שלי (false אם המשחק נגמר)
    online_update_turn(); // נוסף: מעדכן את חיווי התור
    if (d.your_turn) activate_row(try_counter); // נוסף: אם המשחק נמשך - מפעיל את השורה הבאה שלי
} // נוסף: סוף הפונקציה

function online_game_end(d) { // נוסף: המשחק נגמר (d.result, d.color, d.code, אולי d.reason)
    array_code = d.code.slice(); // נוסף: עכשיו השרת חושף את הקוד, כדי ש-end_screen יציג אותו
    end_screen(d.result, d.color); // נוסף: מציג את מסך הסיום (פונקציה קיימת) - win / lose / drew
    reveal_moves(); // נוסף: חושף את הניחושים של היריב (פונקציה קיימת)
    online_set_status(d.reason == "opponent_left" ? "Opponent left the game" : "Game over"); // נוסף: הודעה למשתמש
} // נוסף: סוף הפונקציה

function online_render_end_buttons() { // נוסף: מציגה את הכפתורים בסוף משחק אונליין לפי המצב (מחכה ליריב / היריב עזב / רגיל)
    let leave = "<button class='button_play_again' onclick='online_leave_room()'>leave room</button>"; // נוסף: כפתור יציאה מהחדר - תמיד זמין
    if (online_opponent_gone) input_div.innerHTML = "you " + online_end_result + "! Your opponent left the room. " + leave.replace("leave room", "back to lobby"); // נוסף: היריב עזב - אין עם מי לשחק שוב
    else if (online_waiting_rematch) input_div.innerHTML = "you " + online_end_result + "! Waiting for your opponent... " + leave; // נוסף: לחצתי על play again - אפשר עדיין לצאת מהחדר
    else input_div.innerHTML = "you " + online_end_result + "! " + (online_opponent_rematch ? "Your opponent wants to play again! " : "") + "<button class='button_play_again' onclick='online_play_again()'>play again?</button> " + leave; // נוסף: מצב רגיל
} // נוסף: סוף הפונקציה

function online_play_again() { // נוסף: נקראת מכפתור play again - מבקשת משחק חוזר באותו חדר ומחכה ליריב
    online_waiting_rematch = true; // נוסף: זוכר שלחצתי
    online_send({ type: "play_again" }); // נוסף: מודיע לשרת (והשרת ליריב)
    online_render_end_buttons(); // נוסף: מציג "מחכה ליריב" + כפתור leave room
} // נוסף: סוף הפונקציה

function online_opponent_left_room() { // נוסף: השרת הודיע שהיריב יצא מהחדר
    if (online_waiting_rematch) online_back_to_lobby("Your opponent left the room"); // נוסף: חיכיתי לו - יוצאים מהחדר
    else { online_opponent_gone = true; online_set_status("Your opponent left the room"); online_render_end_buttons(); } // נוסף: עוד לא לחצתי - משאירים את הלוח על המסך ומציעים לחזור ללובי
} // נוסף: סוף הפונקציה

function online_leave_room() { // נוסף: נקראת מכפתור leave room / back to lobby
    online_send({ type: "leave" }); // נוסף: עוזב בשרת (והיריב מקבל הודעה)
    online_back_to_lobby("You left the room. Press create room or join room."); // נוסף: חוזר ללובי
} // נוסף: סוף הפונקציה

function online_back_to_lobby(message) { // נוסף: מנקה את הלוח וחוזרת למסך create room / join room
    container_div.innerHTML = ""; // נוסף: מנקה את הלוח
    the_code_div.innerHTML = ""; // נוסף: מנקה את שורת הקוד
    input_div.innerHTML = ""; // נוסף: מנקה את הפלטה ואת הכפתורים
    hide(); // נוסף: מסתיר את מסך הסיום אם הוא מוצג
    online_turn_div.style.display = "none"; // נוסף: מסתיר את חיווי התור
    title_div.style.display = ""; // נוסף: מציג שוב את הכותרת
    settings_container.style.display = ""; // נוסף: מציג את ההגדרות (אפשר לשנות לפני החדר הבא)
    online_container_div.style.display = ""; // נוסף: מציג את מסך הלובי
    online_waiting_rematch = false; online_opponent_rematch = false; online_opponent_gone = false; // נוסף: מאפס מצב
    online_refresh_lobby(); // נוסף: מציג את כפתורי create room / join room
    online_set_status(message); // נוסף: הודעה למשתמש
} // נוסף: סוף הפונקציה

function online_exit() { // נוסף: נקראת מ-build_home - יוצאת ממצב אונליין
    if (!is_online_mode) return; // נוסף: אם לא היינו באונליין אין מה לעשות
    if (online_logged_in) online_send({ type: "leave" }); // נוסף: מבטל חיפוש / עוזב משחק בשרת
    else online_auth_mode = null; // נוסף: אם לא מחוברים - בכניסה הבאה חוזרים למסך הבחירה בין sign in ל-log in
    is_online_mode = false; // נוסף: יוצאים ממצב אונליין
    online_container_div.style.display = "none"; // נוסף: מסתיר את מסך ההתחברות
    online_turn_div.style.display = "none"; // נוסף: מסתיר את חיווי התור
} // נוסף: סוף הפונקציה

function online_show_stats() { // נוסף: נקראת מכפתור leaderboard
    online_set_status("Loading data..."); // נוסף: הודעה למשתמש
    online_send({ type: "stats" }); // נוסף: מבקש מהשרת נתונים מה-SQL
} // נוסף: סוף הפונקציה

function online_stats_received(d) { // נוסף: מציגה את הנתונים שהגיעו מהמסד (d.me, d.top, d.history)
    let html = "<b>Your record:</b> " + d.me.wins + " wins / " + d.me.losses + " losses / " + d.me.draws + " draws<br><br>"; // נוסף: הסטטיסטיקה האישית
    html += "<b>Top players</b><br>"; // נוסף: כותרת טבלת המובילים
    d.top.forEach((u, i) => { html += (i + 1) + ". " + u.username + " - " + u.wins + "W " + u.losses + "L " + u.draws + "D<br>"; }); // נוסף: שורה לכל שחקן מוביל (שמות המשתמשים מוגבלים בשרת לאותיות וספרות בלבד, לכן בטוח להציג)
    online_stats_div.innerHTML = html; // נוסף: מציג את הכול בדף
    online_set_status("Data loaded"); // נוסף: הודעה למשתמש
} // נוסף: סוף הפונקציה

function online_show_games(all) { // נוסף: נקראת מכפתור my games (או מכפתור all games של המנהל עם true)
    online_set_status("Loading your games..."); // נוסף: הודעה למשתמש
    online_games_all = all === true; // נוסף: זוכר אם מבקשים את המשחקים של כולם
    online_send({ type: "my_games", all: online_games_all }); // נוסף: מבקש מהשרת את רשימת המשחקים מה-SQL (שלי, או של כולם למנהל)
} // נוסף: סוף הפונקציה

function online_games_received(d) { // נוסף: מציגה את רשימת המשחקים (d.games)
    let html = (d.all ? "<b>All games (all players)</b>" : "<b>Your games</b>") + " (click a game to see its final board)<br>"; // נוסף: כותרת הרשימה (שונה אצל המנהל כשמציג את כולם)
    if (d.games.length == 0) html += "No games yet<br>"; // נוסף: עוד לא שיחקת
    d.games.forEach((g) => { html += "<a href='#' onclick='online_view_game(" + g.id + "); return false;' style='color:cyan'>" + g.played_at + " | " + g.player1 + " vs " + g.player2 + " | " + (g.winner ? g.winner + " won" : "draw") + "</a><br>"; }); // נוסף: שורה לכל משחק - לחיצה עליה מבקשת את הלוח הסופי (שמות המשתמשים מוגבלים בשרת לאותיות וספרות, לכן בטוח להציג)
    online_stats_div.innerHTML = html; // נוסף: מציג את הרשימה בדף
    online_set_status("Games loaded"); // נוסף: הודעה למשתמש
} // נוסף: סוף הפונקציה

function online_view_game(id) { // נוסף: נקראת בלחיצה על משחק ברשימה
    online_set_status("Loading game..."); // נוסף: הודעה למשתמש
    online_send({ type: "game_view", id: id }); // נוסף: מבקש מהשרת את הלוח הסופי של המשחק
} // נוסף: סוף הפונקציה

function online_game_view_received(d) { // נוסף: מציגה משחק שמור באותו לוח שבו משחקים (d.code, d.rows1, d.rows2, d.settings)
    let mine1 = (d.player1 == online_my_name) || (d.player2 != online_my_name); // נוסף: אם אני שחקן ב' - הצד שלי הוא שחקן ב'; אחרת (גם מנהל שצופה במשחק של אחרים) - שחקן א' בצד שמאל
    let myRows = mine1 ? d.rows1 : d.rows2; // נוסף: הניחושים שלי (עם הבול והפגיעה)
    let oppRows = mine1 ? d.rows2 : d.rows1; // נוסף: הניחושים של היריב
    online_build_bord(d.settings); // נוסף: בונה את אותו לוח שבונים במשחק (פונקציה קיימת למעלה)
    array_code = d.code.slice(); // נוסף: הקוד הסודי של המשחק
    create_code_template(); // נוסף: בונה את שורת הקוד (פונקציה קיימת)
    reveal_code(genesis_code_display, array_code); // נוסף: חושף את הקוד (פונקציה קיימת)
    myRows.forEach((r, i) => { // נוסף: עובר על הניחושים שלי, שורה אחרי שורה
        for (let c = 0; c < code_length; c++) { // נוסף: עובר על העיגולים בשורה
            let b = document.getElementById(i * code_length + c); // נוסף: העיגול של הניחוש שלי (אותו מספר מזהה כמו במשחק)
            b.className = "button_color_used"; // נוסף: מראה של שורה שכבר שוחקה (כמו disable_row)
            b.style.backgroundColor = color[r.move[c]]; // נוסף: צובע בצבע שנבחר
            b.style.border = "2px solid black"; // נוסף: אותה מסגרת כמו בזמן המשחק (כמו change_array)
        } // נוסף: סוף הלולאה הפנימית
        fill_answers(genesis_player_ansewrs + code_length * i, r.bulls, r.bullseyes); // נוסף: צובע את התשובות שלי - אדום לפגיעה, צהוב לבול (פונקציה קיימת)
    }); // נוסף: סוף forEach
    bot_moves_array = oppRows.map((r) => r.move); // נוסף: הניחושים של היריב (reveal_moves קורא אותם מהמשתנה הזה)
    reveal_moves(); // נוסף: חושף את הניחושים של היריב בעמודה שלו (פונקציה קיימת)
    oppRows.forEach((r, i) => fill_answers(genesis_bot_answers + code_length * i, r.bulls, r.bullseyes)); // נוסף: צובע את התשובות של היריב
    input_div.innerHTML = "<button class='button_play_again' style='width:260px' onclick='online_close_view()'>back to my games</button>"; // נוסף: כפתור חזרה לרשימה במקום פלטת הצבעים
    online_set_status(d.player1 + " vs " + d.player2 + " | " + d.played_at + " | " + (d.winner ? d.winner + " won" : "draw")); // נוסף: מי שיחק, מתי ומי ניצח
} // נוסף: סוף הפונקציה

function online_close_view() { // נוסף: נקראת מכפתור back to my games - סוגרת את הלוח השמור וחוזרת לרשימה
    container_div.innerHTML = ""; // נוסף: מנקה את הלוח
    the_code_div.innerHTML = ""; // נוסף: מנקה את שורת הקוד
    input_div.innerHTML = ""; // נוסף: מנקה את כפתור החזרה
    online_turn_div.style.display = "none"; // נוסף: מסתיר את שורת הסטטוס הקבועה
    title_div.style.display = ""; // נוסף: מציג שוב את הכותרת
    settings_container.style.display = ""; // נוסף: מציג שוב את ההגדרות
    online_container_div.style.display = ""; // נוסף: מציג שוב את מסך האונליין
    online_show_games(online_games_all); // נוסף: טוען מחדש את אותה רשימה שהייתה מוצגת (שלי או של כולם)
} // נוסף: סוף הפונקציה

function online_admin_users() { // נוסף: (מנהל) נקראת מכפתור all users
    online_set_status("Loading users..."); // נוסף: הודעה למשתמש
    online_send({ type: "admin_users" }); // נוסף: מבקש מהשרת את רשימת המשתמשים
} // נוסף: סוף הפונקציה

function online_escape(text) { // נוסף: הופכת תווים מיוחדים של HTML לטקסט רגיל - חובה, כי הסיסמאות הן טקסט חופשי שהשחקנים בוחרים ואחרת אפשר להכניס קוד זדוני לדף של המנהל
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); // נוסף: מחליף & < > " ' בקודים בטוחים
} // נוסף: סוף הפונקציה

function online_admin_users_received(d) { // נוסף: (מנהל) מציגה את רשימת המשתמשים והסיסמאות (d.users)
    let html = "<b>All users (" + d.users.length + ")</b><br>Passwords are shown exactly as stored. An old account shows (not saved yet) until its owner logs in once, or you can use [reset password].<br><br>"; // נוסף: כותרת + הסבר
    d.users.forEach((u) => { html += online_escape(u.username) + " | password: <b>" + (u.password === null ? "(not saved yet)" : online_escape(u.password)) + "</b> | " + u.wins + "W " + u.losses + "L " + u.draws + "D | " + online_escape(u.created_at) + " <a href='#' onclick=\"online_admin_reset('" + u.username + "'); return false;\" style='color:cyan'>[reset password]</a> <a href='#' onclick=\"online_admin_delete('" + u.username + "'); return false;\" style='color:salmon'>[delete]</a><br>"; }); // נוסף: שורה לכל משתמש: שם, סיסמה (אחרי escape), סטטיסטיקה ותאריך, וקישורי איפוס ומחיקה (שמות משתמשים מוגבלים בשרת לאותיות וספרות, לכן בטוח לשלב אותם בקוד)
    online_stats_div.innerHTML = html; // נוסף: מציג את הרשימה
    if (online_status_div.textContent == "Loading users...") online_set_status("Users loaded"); // נוסף: לא דורס הודעה חשובה יותר (למשל "User deleted")
} // נוסף: סוף הפונקציה

function online_admin_delete(name) { // נוסף: (מנהל) נקראת בלחיצה על [delete]
    if (confirm("Delete the account '" + name + "'? This cannot be undone.")) online_send({ type: "admin_delete_user", username: name }); // נוסף: שואל אישור ואז מבקש מהשרת למחוק
} // נוסף: סוף הפונקציה

function online_admin_reset(name) { // נוסף: (מנהל) נקראת בלחיצה על [reset password]
    let pw = prompt("New password for '" + name + "' (at least 4 characters):"); // נוסף: שואל איזו סיסמה חדשה לקבוע
    if (pw) online_send({ type: "admin_reset_password", username: name, password: pw }); // נוסף: אם הוקלדה סיסמה - שולח לשרת
} // נוסף: סוף הפונקציה
