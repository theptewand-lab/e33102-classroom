// ติดต่อหลังบ้าน: ส่งชื่อฟังก์ชันและค่าไปที่ doPost ใน apps-script/Api.gs
window.DEMO = !window.API_URL || new URLSearchParams(location.search).has('demo');
document.getElementById('demoBar').hidden = !window.DEMO;
window.API = async function (fn, args) {
  if (window.DEMO) return window.demoApi(fn, args);
  let reply;
  try {
    // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
    const res = await fetch(window.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn, args }) });
    reply = await res.json();
  } catch (e) { throw new Error('เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ต'); }
  if (!reply.ok) throw new Error(reply.error || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
  return reply.result;
};
