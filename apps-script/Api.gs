// รับคำขอจากเว็บบน GitHub Pages ใช้คู่กับ WebApp.gs ในโปรเจกต์ Apps Script แยกของตัวเอง
// เข้าได้เฉพาะคนที่เปิดเว็บด้วยลิงก์ส่วนตัวของครู ถ้ายังไม่ได้รัน setup จะไม่ส่งข้อมูลใดๆ ออกไป
const SITE_URL = 'https://theptewand-lab.github.io/e33102-classroom/';

// รันครั้งแรกครั้งเดียว แล้วคัดลอกลิงก์ของครูจากบันทึกการดำเนินการ (รันซ้ำได้ ลิงก์เดิมไม่เปลี่ยน)
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('LINK_KEY')) props.setProperty('LINK_KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  console.log('เชื่อมกับชีต: ' + SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID).getName());
  console.log('ลิงก์ของครู (ส่งให้เฉพาะครู): ' + SITE_URL + '?openExternalBrowser=1#k=' + props.getProperty('LINK_KEY'));
}
// ถ้าลิงก์หลุด ให้รันฟังก์ชันนี้ ลิงก์เก่าจะใช้ไม่ได้ทันที
function changeLink() {
  PropertiesService.getScriptProperties().deleteProperty('LINK_KEY');
  setup();
}
function requireTeacher_(key) {
  const real = PropertiesService.getScriptProperties().getProperty('LINK_KEY');
  if (!real || String(key || '') !== real) throw new Error('AUTH_REQUIRED');
}
function checkKey(key) { requireTeacher_(key); return true; }

function doPost(e) {
  const allowed = {checkKey: checkKey, getAppData: getAppData, saveLesson: saveLesson, setLessonMaxScore: setLessonMaxScore, setLessonTask: setLessonTask, getReport: getReport};
  let reply;
  try {
    const body = JSON.parse(e.postData.contents);
    if (!Object.prototype.hasOwnProperty.call(allowed, body.fn) || !Array.isArray(body.args)) throw new Error('ไม่รู้จักคำสั่ง');
    reply = {ok: true, result: allowed[body.fn].apply(null, body.args)};
  } catch (err) {
    reply = {ok: false, error: String(err && err.message || err)};
  }
  return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}
