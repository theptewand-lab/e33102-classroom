// รับคำขอจากเว็บบน GitHub Pages เพิ่มเป็นไฟล์ใหม่ชื่อ Api ในโปรเจกต์เดิม โดยไม่ต้องแก้ WebApp.gs
// ต้องตั้ง TEACHER_CODE ในคุณสมบัติของสคริปต์ก่อน ถ้ายังไม่ตั้ง จะไม่ส่งข้อมูลใดๆ ออกไป
function doPost(e) {
  const allowed = {teacherLogin: teacherLogin, getAppData: getAppData, saveLesson: saveLesson, setLessonMaxScore: setLessonMaxScore, setLessonTask: setLessonTask, getReport: getReport};
  let reply;
  try {
    if (!expectedToken_()) throw new Error('ยังไม่ได้ตั้งรหัสครูในระบบ');
    const body = JSON.parse(e.postData.contents);
    if (!Object.prototype.hasOwnProperty.call(allowed, body.fn) || !Array.isArray(body.args)) throw new Error('ไม่รู้จักคำสั่ง');
    reply = {ok: true, result: allowed[body.fn].apply(null, body.args)};
  } catch (err) {
    reply = {ok: false, error: String(err && err.message || err)};
  }
  return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}
