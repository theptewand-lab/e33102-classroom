const APP_CONFIG = Object.freeze({
  SPREADSHEET_ID: 'ใส่ ID ของชีตที่นี่',
  DATA_START_ROW: 4,
  FIRST_ATTENDANCE_COLUMN: 8,
  LAST_ATTENDANCE_COLUMN: 46,
  ALLOWED_STATUSES: ['', 'มา', 'ขาด', 'ป่วย', 'ล', 'กิจกรรม', 'กิจ', 'ไม่ส่งงาน'],
  TERM_START_YEAR: 2026
});

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('เช็คชื่อและเช็คงาน | ภาษาอังกฤษ อ33102')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ---------- รหัสครู ----------
// ตั้งรหัสที่ การตั้งค่าโครงการ > คุณสมบัติของสคริปต์ > ชื่อ TEACHER_CODE
// ถ้ายังไม่ได้ตั้ง แอปจะเปิดใช้ได้ตามปกติโดยไม่ถามรหัส
// เปลี่ยนรหัสเมื่อไร ทุกเครื่องต้องกรอกใหม่ทันที
function expectedToken_() {
  const code = String(PropertiesService.getScriptProperties().getProperty('TEACHER_CODE') || '').trim();
  if (!code) return '';
  return Utilities.computeHmacSha256Signature('E33102-teacher', code)
    .map(function(b){ return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function requireTeacher_(token) {
  const expected = expectedToken_();
  if (expected && String(token || '') !== expected) throw new Error('AUTH_REQUIRED');
}
function teacherLogin(code) {
  const cache = CacheService.getScriptCache(), key = 'loginFails', fails = Number(cache.get(key)) || 0;
  if (fails >= 20) throw new Error('กรอกรหัสผิดหลายครั้งเกินไป กรุณารอ 10 นาที');
  const expected = expectedToken_();
  if (!expected) return '';
  const entered = String(code || '').trim();
  const real = String(PropertiesService.getScriptProperties().getProperty('TEACHER_CODE') || '').trim();
  if (entered !== real) {
    cache.put(key, String(fails + 1), 600);
    throw new Error('รหัสไม่ถูกต้อง');
  }
  return expected;
}

// ---------- โหลดและบันทึก ----------
function getAppData(room, lessonIndex, token) {
  requireTeacher_(token);
  const spreadsheet = SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID);
  const rooms = spreadsheet.getSheets().map(function(s){ return s.getName(); }).filter(isRoomName_).sort(compareRooms_);
  if (!rooms.length) throw new Error('ไม่พบชีตห้องเรียน');
  const selectedRoom = rooms.indexOf(room) >= 0 ? room : rooms[0];
  const sheet = spreadsheet.getSheetByName(selectedRoom);
  const lessons = getLessons_(sheet);
  if (!lessons.length) throw new Error('ไม่พบคอลัมน์เช็คชื่อและคะแนนในห้อง ' + selectedRoom);
  const requested = lessonIndex == null || lessonIndex === '' ? NaN : Number(lessonIndex);
  const selectedIndex = Number.isInteger(requested) && requested >= 0 && requested < lessons.length
    ? requested : getDefaultLessonIndex_(lessons, spreadsheet.getSpreadsheetTimeZone());
  return {
    appTitle: spreadsheet.getName(), rooms: rooms, room: selectedRoom, lessons: lessons.map(publicLesson_),
    lessonIndex: selectedIndex, students: getStudents_(sheet, lessons[selectedIndex]),
    locked: Boolean(expectedToken_()), updatedAt: stamp_(spreadsheet)
  };
}

// records มีเฉพาะนักเรียนที่ถูกแก้ และมีเฉพาะช่องที่ถูกแก้ (status และ/หรือ score)
// ครูสองคนจึงทำงานห้องเดียวกันพร้อมกันได้โดยไม่ทับข้อมูลกัน
function saveLesson(room, lessonIndex, records, token) {
  requireTeacher_(token);
  if (!Array.isArray(records) || records.length > 100) throw new Error('รูปแบบหรือจำนวนรายการไม่ถูกต้อง');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const spreadsheet = SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID);
    const sheet = getRoomSheet_(spreadsheet, room), lesson = pickLesson_(sheet, lessonIndex);
    const start = APP_CONFIG.DATA_START_ROW, lastRow = getLastStudentRow_(sheet);
    if (lastRow < start) return {saved: 0};
    const count = lastRow - start + 1;
    const identities = sheet.getRange(start, 1, count, 6).getDisplayValues();
    const values = sheet.getRange(start, lesson.attendanceColumn, count, 2).getValues();
    const shown = sheet.getRange(start, lesson.attendanceColumn, count, 2).getDisplayValues();
    const changed = {}, conflicts = [];
    records.forEach(function(record) {
      const row = Number(record.row), i = row - start;
      if (!Number.isInteger(row) || i < 0 || i >= count || !hasStudent_(identities[i])) throw new Error('พบแถวนักเรียนที่ไม่ถูกต้อง');
      if (record.id != null && String(record.id) !== studentIdOf_(identities[i])) throw new Error('รายชื่อในชีตมีการสลับแถว กรุณากดโหลดใหม่แล้วแก้อีกครั้ง');
      const next = values[i].slice();
      // มีคนแก้ช่องนี้ไปแล้วหลังจากที่หน้าจอนี้โหลด: ไม่ทับ แต่ส่งค่าล่าสุดกลับไปแสดง
      const taken = (record.status != null && record.wasStatus != null && !sameCell_(shown[i][0], record.wasStatus) && !sameCell_(shown[i][0], record.status)) ||
        (record.score != null && record.wasScore != null && !sameCell_(shown[i][1], record.wasScore) && !sameCell_(shown[i][1], record.score));
      if (taken) { conflicts.push({row: row, status: String(shown[i][0]).trim(), score: String(shown[i][1]).trim()}); return; }
      if (record.status != null) {
        const status = String(record.status).trim();
        if (APP_CONFIG.ALLOWED_STATUSES.indexOf(status) < 0) throw new Error('สถานะไม่ถูกต้อง');
        next[0] = status;
      }
      if (record.score != null) {
        let score = String(record.score).trim();
        if (score !== '') {
          score = Number(score);
          if (!Number.isInteger(score) || score < 0 || score > lesson.maxScore) throw new Error('คะแนนต้องอยู่ระหว่าง 0 ถึง ' + lesson.maxScore);
        }
        next[1] = score;
      }
      values[i] = next; changed[i] = true;
    });
    // เขียนเฉพาะช่วงแถวที่เปลี่ยน
    const rows = Object.keys(changed).map(Number).sort(function(a,b){ return a - b; });
    for (let from = 0; from < rows.length;) {
      let to = from;
      while (to + 1 < rows.length && rows[to + 1] === rows[to] + 1) to++;
      sheet.getRange(start + rows[from], lesson.attendanceColumn, to - from + 1, 2).setValues(values.slice(rows[from], rows[to] + 1));
      from = to + 1;
    }
    SpreadsheetApp.flush();
    return {saved: rows.length, conflicts: conflicts, summaries: getSummaries_(sheet, lastRow), room: room, lesson: lesson.label, updatedAt: stamp_(spreadsheet)};
  } finally { lock.releaseLock(); }
}

function setLessonMaxScore(room, lessonIndex, maxScore, token) {
  requireTeacher_(token);
  const value = Number(maxScore);
  if (!Number.isInteger(value) || value <= 0 || value > 100) throw new Error('คะแนนเต็มต้องเป็นจำนวนเต็ม 1 ถึง 100');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const spreadsheet = SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID), sheet = getRoomSheet_(spreadsheet, room);
    const lesson = pickLesson_(sheet, lessonIndex), start = APP_CONFIG.DATA_START_ROW, lastRow = getLastStudentRow_(sheet);
    if (lastRow >= start && sheet.getRange(start, lesson.scoreColumn, lastRow - start + 1, 1).getValues()
      .some(function(r){ return r[0] !== '' && Number(r[0]) > value; })) throw new Error('มีคะแนนเดิมมากกว่าคะแนนเต็มใหม่ กรุณาปรับคะแนนนักเรียนก่อน');
    sheet.getRange(1, lesson.scoreColumn).setValue(value); SpreadsheetApp.flush();
    return {maxScore: value, updatedAt: stamp_(spreadsheet)};
  } finally { lock.releaseLock(); }
}

function setLessonTask(room, lessonIndex, taskName, token) {
  requireTeacher_(token);
  const value = String(taskName || '').trim();
  if (!value) throw new Error('กรุณากรอกชื่องาน');
  if (value.length > 80) throw new Error('ชื่องานยาวเกิน 80 ตัวอักษร');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const spreadsheet = SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID), sheet = getRoomSheet_(spreadsheet, room);
    sheet.getRange(3, pickLesson_(sheet, lessonIndex).scoreColumn).setValue(value); SpreadsheetApp.flush();
    return {task: value, updatedAt: stamp_(spreadsheet)};
  } finally { lock.releaseLock(); }
}

// ---------- รายงานทุกห้อง ----------
// zero  = ได้ 0 หรือสถานะ "ไม่ส่งงาน"
// blank = ช่องคะแนนว่าง นับเฉพาะงานที่ห้องนั้นเริ่มลงคะแนนแล้ว
// absent = สถานะ "ขาด"
function getReport(token) {
  requireTeacher_(token);
  const spreadsheet = SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID), timeZone = spreadsheet.getSpreadsheetTimeZone();
  const today = dayKey_(new Date(), timeZone), start = APP_CONFIG.DATA_START_ROW, first = APP_CONFIG.FIRST_ATTENDANCE_COLUMN;
  const rooms = [], students = [];
  spreadsheet.getSheets().filter(function(s){ return isRoomName_(s.getName()); })
    .sort(function(a,b){ return compareRooms_(a.getName(), b.getName()); }).forEach(function(sheet) {
      const room = sheet.getName(); rooms.push(room);
      // อ่านทั้งห้องครั้งเดียวเพื่อความเร็ว
      const width = APP_CONFIG.LAST_ATTENDANCE_COLUMN + 1, height = Math.max(start, Math.min(sheet.getLastRow(), start + 119));
      const block = sheet.getRange(1, 1, height, width).getDisplayValues();
      let all = buildLessons_(block.slice(0, 3).map(function(row){ return row.slice(first - 1); }), []);
      if (all.some(function(l){ return !l.dateValue; })) all = getLessons_(sheet);
      const lessons = all.filter(function(l){ return l.dateValue instanceof Date && dayKey_(l.dateValue, timeZone) <= today; });
      if (!lessons.length) return;
      const identities = block.slice(start - 1).map(function(row){ return row.slice(0, 6); });
      const cells = block.slice(start - 1).map(function(row){ return row.slice(first - 1); });
      const gaps = findGaps_(identities, cells, lessons);
      identities.forEach(function(row, i) {
        if (!hasStudent_(row)) return;
        const item = {number: row[0], studentId: studentIdOf_(row), name: [row[3], row[4], row[5]].filter(Boolean).join(' '), room: room, zero: gaps[i].zero, blank: gaps[i].blank, absent: gaps[i].absent};
        if (item.zero.length || item.blank.length || item.absent.length) students.push(item);
      });
    });
  return {rooms: rooms, students: students, updatedAt: stamp_(spreadsheet)};
}

// หางานที่ขาดและวันที่ขาดเรียนของแต่ละแถว (identities และ cells เรียงแถวตรงกัน, cells เริ่มที่คอลัมน์เช็คชื่อแรก)
function findGaps_(identities, cells, lessons) {
  const first = APP_CONFIG.FIRST_ATTENDANCE_COLUMN;
  const scoreAt = function(i, l){ return String(cells[i][l.scoreColumn - first] || '').trim(); };
  const graded = lessons.map(function(l){ return identities.some(function(row, i){ return hasStudent_(row) && scoreAt(i, l) !== ''; }); });
  return identities.map(function(row, i) {
    const gap = {zero: [], blank: [], absent: []};
    if (!hasStudent_(row)) return gap;
    lessons.forEach(function(l, k) {
      const score = scoreAt(i, l), status = String(cells[i][l.attendanceColumn - first] || '').trim(), tag = {index: l.index, date: l.date, task: l.task, score: score};
      if ((score !== '' && Number(score) === 0) || (score === '' && status === 'ไม่ส่งงาน')) gap.zero.push(tag);
      else if (score === '' && graded[k]) gap.blank.push(tag);
      if (status === 'ขาด') gap.absent.push(tag);
    });
    return gap;
  });
}

// ---------- ฟังก์ชันช่วย ----------
function sameCell_(a, b) {
  const x = String(a == null ? '' : a).trim(), y = String(b == null ? '' : b).trim();
  return x === y || (x !== '' && y !== '' && Number(x) === Number(y));
}
function stamp_(spreadsheet) { return Utilities.formatDate(new Date(), spreadsheet.getSpreadsheetTimeZone(), 'd MMM yyyy HH:mm'); }
function dayKey_(date, timeZone) { return Utilities.formatDate(date, timeZone, 'yyyy-MM-dd'); }
function getRoomSheet_(spreadsheet, room) {
  if (!isRoomName_(room)) throw new Error('ชื่อห้องไม่ถูกต้อง');
  const sheet = spreadsheet.getSheetByName(room);
  if (!sheet) throw new Error('ไม่พบห้อง ' + room);
  return sheet;
}
function pickLesson_(sheet, lessonIndex) {
  const lessons = getLessons_(sheet), index = Number(lessonIndex);
  if (!Number.isInteger(index) || index < 0 || index >= lessons.length) throw new Error('คาบเรียนที่เลือกไม่ถูกต้อง');
  return lessons[index];
}
function getLessons_(sheet) {
  const first = APP_CONFIG.FIRST_ATTENDANCE_COLUMN, width = APP_CONFIG.LAST_ATTENDANCE_COLUMN - first + 2;
  const headers = sheet.getRange(1, first, 3, width).getDisplayValues();
  return buildLessons_(headers, sheet.getRange(1, first, 1, width).getValues()[0]);
}
// headers = 3 แถวบนสุดเริ่มจากคอลัมน์เช็คชื่อแรก, raw = ค่าจริงของแถวแรก (ถ้ามี)
function buildLessons_(headers, raw) {
  const first = APP_CONFIG.FIRST_ATTENDANCE_COLUMN, lessons = [];
  for (let col = first; col <= APP_CONFIG.LAST_ATTENDANCE_COLUMN; col += 2) {
    const scoreColumn = col + 1, a = col - first, b = scoreColumn - first;
    const date = headers[1][a] || headers[2][a] || ('ครั้งที่ ' + (lessons.length + 1));
    const dateValue = raw[a] instanceof Date ? raw[a] : parseThaiDate_(headers[1][a] || headers[2][a]);
    const task = headers[2][b] || ('งานครั้งที่ ' + (lessons.length + 1));
    const parsed = Number(raw.length ? raw[b] : headers[0][b]), maxScore = Number.isFinite(parsed) && parsed > 0 ? parsed : 2;
    lessons.push({index: lessons.length, date: date, dateValue: dateValue, task: task, label: date + ' · ' + task, maxScore: maxScore, attendanceColumn: col, scoreColumn: scoreColumn});
  }
  return lessons;
}
function getDefaultLessonIndex_(lessons, timeZone) {
  const today = dayKey_(new Date(), timeZone); let latest = null;
  lessons.forEach(function(l) {
    if (!(l.dateValue instanceof Date)) return;
    const key = dayKey_(l.dateValue, timeZone);
    if (key === today) { latest = l.index; return; }
    if (key < today && (latest === null || l.dateValue > lessons[latest].dateValue)) latest = l.index;
  });
  return latest === null ? 0 : latest;
}
function getStudents_(sheet, lesson) {
  const start = APP_CONFIG.DATA_START_ROW, last = getLastStudentRow_(sheet);
  if (last < start) return [];
  const count = last - start + 1, identities = sheet.getRange(start, 1, count, 6).getDisplayValues();
  const values = sheet.getRange(start, lesson.attendanceColumn, count, 2).getDisplayValues(), summaries = getSummaries_(sheet, last), students = [];
  identities.forEach(function(row, i) {
    if (!hasStudent_(row)) return;
    students.push({row: start + i, number: row[0], studentId: studentIdOf_(row), prefix: row[3], firstName: row[4], lastName: row[5],
      status: String(values[i][0] || '').trim(), score: String(values[i][1] || '').trim(), summary: summaries[start + i] || null});
  });
  return students;
}
function getLastStudentRow_(sheet) {
  const start = APP_CONFIG.DATA_START_ROW, last = Math.max(sheet.getLastRow(), start);
  const values = sheet.getRange(start, 1, last - start + 1, 6).getDisplayValues();
  for (let i = values.length - 1; i >= 0; i--) if (hasStudent_(values[i])) return start + i;
  return start - 1;
}
function hasStudent_(row) { return Boolean(row[0] || row[2] || row[4] || row[5]); }
function publicLesson_(lesson) { return {index: lesson.index, date: lesson.date, task: lesson.task, label: lesson.label, maxScore: lesson.maxScore}; }
function isRoomName_(name) { return /^6\/(?:[1-9]|1[0-5])$/.test(String(name || '')); }
function compareRooms_(a, b) { return Number(a.split('/')[1]) - Number(b.split('/')[1]); }
function studentIdOf_(row) {
  return [row[1], row[2]].map(function(v){ return String(v || '').trim(); }).filter(function(v){ return /\d{4,}/.test(v); })[0] || '';
}
// วันที่ในชีตเป็นข้อความ เช่น "19 ต.ค." เดือน ต.ค.-ธ.ค. เป็นปีที่เปิดเทอม นอกนั้นเป็นปีถัดไป
function parseThaiDate_(text) {
  const months = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const match = String(text || '').trim().match(/^(\d{1,2})\s*(\S+)/);
  if (!match) return null;
  const month = months.indexOf(match[2]);
  if (month < 0) return null;
  return new Date(APP_CONFIG.TERM_START_YEAR + (month >= 9 ? 0 : 1), month, Number(match[1]), 12);
}
// ค้นหาคอลัมน์สรุปจากชื่อหัวตาราง จึงย้ายคอลัมน์ในชีตได้โดยไม่ต้องแก้โค้ด
function getSummaries_(sheet, lastRow) {
  const result = {}, start = APP_CONFIG.DATA_START_ROW, width = sheet.getLastColumn();
  if (lastRow < start) return result;
  const first = APP_CONFIG.FIRST_ATTENDANCE_COLUMN, top = sheet.getRange(1, 1, 3, width).getDisplayValues(), headers = top[2];
  const timeZone = 'Asia/Bangkok', today = dayKey_(new Date(), timeZone);
  let all = buildLessons_(top.map(function(row){ return row.slice(first - 1); }), []);
  if (all.some(function(l){ return !l.dateValue; })) all = getLessons_(sheet);
  const lessons = all.filter(function(l){ return l.dateValue instanceof Date && dayKey_(l.dateValue, timeZone) <= today; });
  const find = function(text){ return headers.findIndex(function(h){ return String(h).trim().indexOf(text) === 0; }); };
  const columns = {work: find('คะแนนรายวันจริง'), level: find('ระดับประเมิน'), missing: find('งานที่ขาด'), attendance: find('ร้อยละเวลาเรียน')};
  const rows = sheet.getRange(start, 1, lastRow - start + 1, width).getDisplayValues();
  const gaps = findGaps_(rows.map(function(row){ return row.slice(0, 6); }), rows.map(function(row){ return row.slice(first - 1); }), lessons);
  rows.forEach(function(row, i) {
    const item = {zero: gaps[i].zero, blank: gaps[i].blank, absent: gaps[i].absent};
    Object.keys(columns).forEach(function(key){ item[key] = columns[key] < 0 ? '' : row[columns[key]]; });
    result[start + i] = item;
  });
  return result;
}
