// กดลิงก์จาก LINE หรือแอปแชตอื่น: เปิดในเบราว์เซอร์จริงของเครื่อง (Safari / Chrome) ให้เอง
(function () {
  var ua = navigator.userAgent, q = new URLSearchParams(location.search), K = 'openExternalBrowser';
  var line = /\bLine\//i.test(ua), android = /Android/i.test(ua), ios = /iPhone|iPad|iPod/.test(ua), tried = q.has(K), again = q.has('r');
  var other = /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|TikTok|musical_ly/i.test(ua) || (android && /; wv\)/.test(ua)) || (ios && !/Safari\//.test(ua) && !navigator.standalone);
  function link() { var s = q.toString(); return location.origin + location.pathname + (s ? '?' + s : '') + location.hash; }
  if (!line && !other) {                               // อยู่ในเบราว์เซอร์จริงแล้ว: ล้างพารามิเตอร์ให้ลิงก์สะอาด
    if (tried) { q.delete(K); q.delete('r'); history.replaceState(null, '', link()); }
    return;
  }
  var stay; window.inapp = new Promise(function (ok) { stay = ok; });   // app.js รอจนกว่าจะเลือกใช้ต่อในแอป รหัสในลิงก์จึงไม่หายระหว่างย้าย
  function go() {   // ถ้าลองทางของ LINE แล้วยังค้าง (again) ปุ่มจะเรียก Chrome/Safari โดยตรง
    if (line && !again) { q.set(K, '1'); if (tried) q.set('r', Date.now()); location.href = link(); return; }
    q.delete(K); q.delete('r');
    var k = new URLSearchParams(location.hash.slice(1)).get('k'); if (android && k) q.set('k', k);   // intent:// ส่งส่วนหลัง # ไม่ได้
    location.href = android ? 'intent://' + link().split('#')[0].replace(/^https?:\/\//, '') + '#Intent;scheme=' + location.protocol.slice(0, -1) + ';action=android.intent.action.VIEW;end' : 'x-safari-' + link();
  }
  if (line && !tried) { q.set(K, '1'); location.replace(link()); }   // LINE เปิดเบราว์เซอร์หลักเมื่อเห็นพารามิเตอร์นี้
  document.addEventListener('DOMContentLoaded', function () {
    var d = document.createElement('div'), app = line ? 'LINE' : 'แอปนี้', br = android ? 'Chrome' : 'Safari';
    d.className = 'inapp';
    d.innerHTML = '<div class="card"><img src="img/key.webp" alt="" width="170" height="170"><h2>เปิดในเบราว์เซอร์</h2><p>เว็บเช็คชื่อและเช็คงานกำลังเปิดใน ' + br + ' หรือเบราว์เซอร์หลักของเครื่อง</p><button class="main" id="ia-go">เปิดในเบราว์เซอร์</button><p class="hint">ถ้ากดแล้วไม่ไป แตะเมนู ⋮ หรือ ••• ของ ' + app + ' แล้วเลือกเปิดในเบราว์เซอร์อื่น</p><button id="ia-stay">ใช้ใน ' + app + ' ต่อ</button></div>';
    document.body.appendChild(d);
    document.getElementById('ia-go').onclick = go;
    document.getElementById('ia-stay').onclick = function () { d.remove(); stay(); };
    if (line ? tried && !again : true) setTimeout(go, 300);          // ยังค้างในแอป: ลองให้อีกหนึ่งครั้ง
  });
})();
