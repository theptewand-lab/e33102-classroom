(function(){
var STATUS=[['มา','✓ มา'],['ขาด','✕ ขาด'],['ป่วย','ป่วย'],['ล','ลา'],['กิจกรรม','กิจกรรม'],['กิจ','ลากิจ'],['ไม่ส่งงาน','📭 ไม่ส่งงาน']];
var LEVELS=['ดีเยี่ยม','ดี','ผ่าน','ไม่ผ่าน'];
var ICONS=['🐰','🐻','🐱','🐶','🦊','🐼','🐨','🐯','🐹','🐸','🐧','🐥','🦄','🐙','🦋','🌻','🍓','🍒','🌈','⭐'];
var RETRY=[3,8,20,40,60];
// now = ค่าบนหน้าจอ, saved = ค่าที่อยู่ในชีตแล้ว ส่วนต่างคือสิ่งที่ยังต้องบันทึก
var S={data:null,now:{},saved:{},loading:false,saving:false,seq:0,saveId:0,fails:0,timer:null,after:null,undo:null,filter:'all',query:''};
var TOKEN_KEY=window.DEMO?'e33102-demo':'e33102-teacher',memToken='';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function getToken(){try{return localStorage.getItem(TOKEN_KEY)||memToken;}catch(e){return memToken;}}
// ลิงก์ของครูมีกุญแจต่อท้าย (#k=...) จำไว้ในเครื่องแล้วลบออกจากแถบที่อยู่
function readLink(){
  var q=new URLSearchParams(location.search),k=new URLSearchParams(location.hash.slice(1)).get('k')||q.get('k');
  if(!k||window.DEMO)return;setToken(k);
  if(window.inapp)return; // ยังอยู่ใน LINE: คงลิงก์ไว้ให้เบราว์เซอร์ที่จะเปิดต่อ
  q.delete('k');var s=q.toString();history.replaceState(null,'',location.pathname+(s?'?'+s:''));
}
function setToken(v){memToken=v;try{if(v)localStorage.setItem(TOKEN_KEY,v);else localStorage.removeItem(TOKEN_KEY);}catch(e){}}
// เรียกเซิร์ฟเวอร์พร้อมจำกัดเวลา 60 วินาที เผื่อเน็ตหลุดแล้วไม่มีคำตอบกลับ
function call(name,args,ok,bad){
  var done=false,timer=setTimeout(function(){finish(bad,{message:'เซิร์ฟเวอร์ไม่ตอบ กรุณาตรวจอินเทอร์เน็ต'});},60000);
  function finish(fn,value){if(done)return;done=true;clearTimeout(timer);fn(value);}
  window.API(name,args.concat([getToken()])).then(function(r){finish(ok,r);},function(e){finish(function(err){if(isAuth(err)){setToken('');showLogin();}bad(err);},e);});
}
function pic(name,cls){return '<img class="pic '+(cls||'')+'" src="img/'+name+'.webp" alt="">';}
function isAuth(e){return String(e&&e.message||'').indexOf('AUTH_REQUIRED')>=0;}
function message(e){return isAuth(e)?'กรุณาเปิดด้วยลิงก์ของครู':String(e&&e.message||'เกิดข้อผิดพลาด กรุณาลองใหม่').replace(/^(Script)?Error:\s*/,'');}
var toastTimer;
function toast(text,bad){var el=$('toast');el.textContent=text;el.classList.toggle('error',!!bad);el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.classList.remove('show');},bad?5000:2600);}

// ---------- โหลด ----------
function load(room,index){
  var seq=++S.seq;S.loading=true;clearTimeout(S.timer);S.after=null;lockControls();
  $('students').innerHTML='<div class="empty">'+pic('read','bob')+'<p>กำลังโหลดข้อมูลจากชีต</p></div>';
  call('getAppData',[room||'',index==null?null:Number(index)],function(data){
    if(seq!==S.seq)return;
    S.data=data;S.now={};S.saved={};S.undo=null;S.fails=0;S.loading=false;S.query='';S.filter='all';$('search').value='';
    data.students.forEach(function(s){S.now[s.row]={status:s.status,score:s.score};S.saved[s.row]={status:s.status,score:s.score};});
    render();
  },function(e){
    if(seq!==S.seq)return;
    S.loading=false;lockControls();
    $('students').innerHTML='<div class="empty">'+pic('mailbox')+'<p>'+esc(message(e))+'</p><button type="button" class="main" id="retryLoad">ลองใหม่</button></div>';
    $('retryLoad').onclick=function(){load(room,index);};
    if(!isAuth(e))toast(message(e),true);
  });
}
function lockControls(){
  var off=S.loading||!S.data,i=S.data?S.data.lessonIndex:0;
  ['room','lessonSelect','openReport'].forEach(function(id){$(id).disabled=off;});
  $('prev').disabled=off||i<=0;$('next').disabled=off||i>=S.data.lessons.length-1;$('reload').disabled=S.loading;
  document.querySelectorAll('[data-bulk]').forEach(function(b){b.disabled=off;});
  updateBar();
}
function lesson(){return S.data.lessons[S.data.lessonIndex];}
function fullName(s){return [s.prefix,s.firstName,s.lastName].filter(Boolean).join(' ');}
function render(){
  var d=S.data,l=lesson();
  $('room').innerHTML=d.rooms.map(function(r){return '<option value="'+esc(r)+'">ห้อง '+esc(r)+'</option>';}).join('');
  $('lessonSelect').innerHTML=d.lessons.map(function(x){return '<option value="'+x.index+'">'+esc(x.label)+'</option>';}).join('');
  resetSelects();$('logout').hidden=!d.locked;
  $('lessonCard').hidden=false;
  $('lessonCard').innerHTML='<p>ห้อง <b>'+esc(d.room)+'</b> · วันที่ <b>'+esc(l.date)+'</b> · นักเรียน '+d.students.length+' คน</p>'
    +'<form class="field task" id="taskForm"><label>ชื่องาน<input id="taskName" maxlength="80" value="'+esc(l.task)+'"></label><button type="submit">บันทึกชื่อ</button></form>'
    +'<form class="field max" id="maxForm"><label>คะแนนเต็ม<input id="maxScore" type="number" inputmode="numeric" min="1" max="100" value="'+esc(l.maxScore)+'"></label><button type="submit">ตั้งค่า</button></form>';
  $('fullText').textContent='ให้ '+l.maxScore+' ทั้งห้อง';
  $('updated').textContent='โหลดล่าสุด '+d.updatedAt;
  $('students').innerHTML=d.students.length?d.students.map(cardHtml).join('')+'<div class="empty" id="noMatch" hidden>'+pic('read')+'<p>ไม่พบนักเรียนที่ตรงกับตัวกรอง</p></div>':'<div class="empty">ไม่พบรายชื่อนักเรียนในห้องนี้</div>';
  updateStats();updateLevels();lockControls();
}
function resetSelects(){$('room').value=S.data.room;$('lessonSelect').value=String(S.data.lessonIndex);}
function scoreHtml(max,score){
  var list=[];for(var v=0;v<=max;v++)list.push(String(v));
  if(score!==''&&list.indexOf(score)<0)list.push(score);
  return '<button type="button" class="scorePick none'+(score===''?' on':'')+'" data-score="" aria-pressed="'+(score==='')+'">📭 ยังไม่ส่ง</button>'
    +list.map(function(v){return '<button type="button" class="scorePick'+(v===score?' on':'')+'" data-score="'+esc(v)+'" aria-pressed="'+(v===score)+'">'+esc(v)+'</button>';}).join('');
}
function cardHtml(s){
  var v=S.now[s.row],name=fullName(s);
  return '<article class="student" data-row="'+s.row+'"><div class="who"><div class="avatar"><span>'+ICONS[Math.max(0,(Number(s.number)||1)-1)%ICONS.length]+'</span><small>'+esc(s.number||'–')+'</small></div><div><button type="button" class="name" data-work aria-label="ดูงานที่ขาดของ '+esc(name)+'">'+esc(name)+'</button><div class="meta">'+esc(s.studentId||'ไม่มีรหัส')+'</div><div class="chips">'+chipsHtml(s.summary)+'</div></div></div>'
    +'<div class="statuses" role="group" aria-label="สถานะ '+esc(name)+'">'+STATUS.map(function(x){return '<button type="button" class="status'+(v.status===x[0]?' on':'')+'" data-value="'+x[0]+'" aria-pressed="'+(v.status===x[0])+'">'+x[1]+'</button>';}).join('')+'</div>'
    +'<div class="scorePicker" role="group" aria-label="คะแนน '+esc(name)+'">'+scoreHtml(lesson().maxScore,v.score)+'</div></article>';
}
function levelClass(level){var i=LEVELS.indexOf(level);return i<0?'':' lv'+i;}
// อ่านจากคอลัมน์ "งานที่ขาด" ในชีต เช่น "ขาด 2 งาน" หรือ "ครบ"
function missCount(m){var t=String(m&&m.missing||'').trim(),x=t.match(/ขาด\s*(\d+)/);return x?Number(x[1]):t.indexOf('ครบ')===0?0:null;}
function chipsHtml(m){
  if(!m)return '';var h='',n=missCount(m);
  if(n!==null)h+='<div class="missLine"><button type="button" data-work class="chip miss'+(n?'':' ok')+'">'+(n?'📭 ขาด '+n+' งาน ›':'✅ ส่งงานครบ')+'</button></div>';
  if(m.level)h+='<span class="chip'+levelClass(m.level)+'">'+esc(m.level)+'</span>';
  if(m.work)h+='<span class="chip">งาน '+esc(m.work)+'</span>';
  if(m.attendance)h+='<span class="chip">เวลาเรียน '+esc(m.attendance)+'%</span>';
  return h;
}
function updateLevels(){
  var n={},any=false;S.data.students.forEach(function(s){var l=s.summary&&s.summary.level;if(l){n[l]=(n[l]||0)+1;any=true;}});
  $('levels').hidden=!any;
  $('levels').innerHTML=LEVELS.map(function(l){return '<div class="level'+levelClass(l)+'"><b>'+(n[l]||0)+'</b> '+l+'</div>';}).join('');
}

// ---------- ค้นหาและกรอง ----------
var FILTERS=[['all','ทั้งหมด',function(){return true;}],['nostatus','ยังไม่เช็คชื่อ',function(v){return v.status==='';}],['noscore','ยังไม่ลงคะแนน',function(v){return v.score==='';}],['missing','ขาดงาน',function(v,s){return missCount(s.summary)>0;}],['away','ขาดเรียน/ลา',function(v){return ['ขาด','ป่วย','ล','กิจ'].indexOf(v.status)>=0;}]];
function count(test){return S.data.students.filter(function(s){return test(S.now[s.row],s);}).length;}
function updateStats(){
  var is=function(){var list=[].slice.call(arguments);return count(function(v){return list.indexOf(v.status)>=0;});};
  $('summary').innerHTML=[['นักเรียน',S.data.students.length],['มา/กิจกรรม',is('มา','กิจกรรม')],['ขาด',is('ขาด')],['ลา/ป่วย',is('ล','ป่วย','กิจ')],['ลงคะแนนแล้ว',count(function(v){return v.score!=='';})],['ขาดงาน (คน)',count(function(v,s){return missCount(s.summary)>0;})]].map(function(x){return '<div class="stat"><b>'+x[1]+'</b>'+x[0]+'</div>';}).join('');
  $('filters').innerHTML=FILTERS.map(function(f){return '<button type="button" class="pill" data-filter="'+f[0]+'" aria-pressed="'+(S.filter===f[0])+'">'+f[1]+' '+count(f[2])+'</button>';}).join('');
}
// คนที่เพิ่งกดจะยังไม่หายไปทันที จนกว่าจะเลือกตัวกรองหรือค้นหาใหม่
function applyFilter(){
  if(!S.data||S.loading)return;
  var test=FILTERS.filter(function(f){return f[0]===S.filter;})[0][2],q=S.query,shown=0;
  S.data.students.forEach(function(s){
    var hit=test(S.now[s.row],s)&&(!q||(/^\d{1,2}$/.test(q)?String(s.number)===q:(fullName(s)+' '+s.studentId).toLowerCase().indexOf(q)>=0));
    card(s.row).hidden=!hit;if(hit)shown++;
  });
  if($('noMatch'))$('noMatch').hidden=shown>0;
}
$('filters').onclick=function(e){var b=e.target.closest('[data-filter]');if(!b)return;S.filter=b.dataset.filter;updateStats();applyFilter();};
$('search').oninput=function(){S.query=this.value.trim().toLowerCase();applyFilter();};

// ---------- แก้ไข ----------
function card(row){return document.querySelector('.student[data-row="'+row+'"]');}
function isDirty(row){var a=S.now[row],b=S.saved[row];return a.status!==b.status||a.score!==b.score;}
function dirtyRows(){return S.data?Object.keys(S.now).filter(isDirty):[];}
function paint(row){
  var el=card(row),v=S.now[row];if(!el)return;
  el.querySelectorAll('.status').forEach(function(b){var on=b.dataset.value===v.status;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  el.querySelectorAll('.scorePick').forEach(function(b){var on=b.dataset.score===v.score;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  el.classList.toggle('dirty',isDirty(row));
}
function changed(rows){rows.forEach(paint);updateStats();S.fails=0;schedule(900);updateBar();}
$('students').onclick=function(e){
  var w=e.target.closest('[data-work]');if(w&&!S.loading){openWork(w.closest('.student').dataset.row);return;}
  var b=e.target.closest('.status,.scorePick');if(!b||S.loading)return;
  var row=b.closest('.student').dataset.row,v=S.now[row];
  if(b.classList.contains('status'))v.status=v.status===b.dataset.value?'':b.dataset.value;
  else v.score=v.score===b.dataset.score?'':b.dataset.score;
  changed([row]);
};
var BULK={
  come:{key:'status',value:function(){return 'มา';},title:'ให้ "มา" ทั้งห้อง',word:'สถานะ'},
  absent:{key:'status',value:function(){return 'ขาด';},title:'ให้ "ขาด" ทั้งห้อง',word:'สถานะ'},
  full:{key:'score',value:function(){return String(lesson().maxScore);},title:'ให้คะแนนเต็มทั้งห้อง',word:'คะแนน'},
  zero:{key:'score',value:function(){return '0';},title:'ให้ 0 คะแนนทั้งห้อง',word:'คะแนน'},
  clearStatus:{key:'status',value:function(){return '';},title:'ล้างสถานะทั้งห้อง',word:'สถานะ'},
  clearScore:{key:'score',value:function(){return '';},title:'ล้างคะแนนทั้งห้อง',word:'คะแนน'}
};
document.querySelector('.quick').onclick=function(e){
  var b=e.target.closest('[data-bulk]');if(!b||!S.data)return;
  var act=BULK[b.dataset.bulk],value=act.value(),rows=Object.keys(S.now);
  var targets=rows.filter(function(r){return S.now[r][act.key]!==value;});
  var blank=targets.filter(function(r){return S.now[r][act.key]==='';});
  var filled=targets.length-blank.length;
  if(!targets.length){toast('ทุกคนเป็นค่านี้อยู่แล้ว');return;}
  if(!filled){bulk(act,value,blank);return;}
  var choices=[];
  if(value!==''&&blank.length)choices.push(['เฉพาะคนที่ยังว่าง '+blank.length+' คน','main',function(){bulk(act,value,blank);}]);
  choices.push([(value===''?'ล้าง ':'เปลี่ยนทุกคน ทับของเดิม ')+filled+' คน','danger',function(){bulk(act,value,targets);}]);
  choices.push(['ยกเลิก','',function(){}]);
  ask(act.title+'?','ห้อง '+S.data.room+' · '+lesson().label+' · มี'+act.word+'อยู่แล้ว '+filled+' คน',choices);
};
function bulk(act,value,rows){
  S.undo=rows.map(function(r){return {row:r,key:act.key,old:S.now[r][act.key],value:value};});
  rows.forEach(function(r){S.now[r][act.key]=value;});
  changed(rows);toast(act.title+' แล้ว '+rows.length+' คน · กดเลิกทำได้');
}
$('undo').onclick=function(){
  if(!S.undo||S.loading)return;
  // คืนเฉพาะช่องที่ยังไม่ถูกแก้ซ้ำหลังจากนั้น
  var rows=S.undo.filter(function(u){return S.now[u.row][u.key]===u.value;}).map(function(u){S.now[u.row][u.key]=u.old;return u.row;});
  S.undo=null;changed(rows);toast('คืนค่าเดิมแล้ว '+rows.length+' คน');
};

// ---------- บันทึก ----------
function applySummaries(result){
  if(!result.summaries||!S.data||result.room!==S.data.room)return;
  S.data.students.forEach(function(s){var m=result.summaries[s.row];if(!m)return;s.summary=m;var el=card(s.row);if(el)el.querySelector('.chips').innerHTML=chipsHtml(m);});
  updateLevels();updateStats();
}
function schedule(ms){clearTimeout(S.timer);S.timer=setTimeout(save,ms);}
function save(){
  clearTimeout(S.timer);if(!S.data||S.loading||S.saving)return;
  var rows=dirtyRows();if(!rows.length){finishAfter();return;}
  var ids={};S.data.students.forEach(function(s){ids[s.row]=s.studentId;});
  var records=rows.map(function(row){
    var a=S.now[row],b=S.saved[row],r={row:Number(row),id:ids[row]};
    if(a.status!==b.status){r.status=a.status;r.wasStatus=b.status;}if(a.score!==b.score){r.score=a.score;r.wasScore=b.score;}return r;
  });
  var saveId=++S.saveId;S.saving=true;updateBar();
  call('saveLesson',[S.data.room,S.data.lessonIndex,records],function(result){
    if(saveId!==S.saveId)return;
    S.saving=false;S.fails=0;
    var clash={};(result.conflicts||[]).forEach(function(c){clash[c.row]=true;S.saved[c.row]={status:c.status,score:c.score};S.now[c.row]={status:c.status,score:c.score};paint(c.row);});
    if(result.conflicts&&result.conflicts.length){updateStats();toast('มีคนแก้ข้อมูล '+result.conflicts.length+' คนไปก่อนแล้ว จึงไม่ทับ และแสดงค่าล่าสุดแทน',true);}
    records.forEach(function(r){if(clash[r.row])return;if('status' in r)S.saved[r.row].status=r.status;if('score' in r)S.saved[r.row].score=r.score;paint(r.row);});
    applySummaries(result);
    $('updated').textContent='บันทึกล่าสุด '+result.updatedAt;updateBar();
    if(dirtyRows().length)schedule(S.after?0:300);else finishAfter();
  },function(e){
    if(saveId!==S.saveId)return;
    S.saving=false;S.fails++;
    if(S.after){S.after=null;resetSelects();toast('ยังบันทึกไม่ได้ จึงยังไม่เปลี่ยนหน้า: '+message(e),true);}
    else toast(message(e),true);
    if(!isAuth(e)&&S.fails<=RETRY.length)schedule(RETRY[S.fails-1]*1000);
    updateBar();
  });
}
// ทำงานต่อหลังจากบันทึกของค้างครบแล้ว เช่น เปลี่ยนห้อง
function flushThen(fn){S.after=fn;if(!S.saving)save();}
function finishAfter(){var fn=S.after;S.after=null;if(fn)fn();}
function updateBar(){
  var n=dirtyRows().length,bad=S.fails>0&&n>0;
  $('saveLabel').textContent=S.loading?'กำลังโหลด...':!S.data?'ยังไม่ได้โหลดข้อมูล':S.saving?'กำลังบันทึก...':bad?'ยังไม่ได้บันทึก '+n+' คน'+(S.fails<=RETRY.length?' · จะลองใหม่เอง':''):n?'รอบันทึก '+n+' คน':'บันทึกครบแล้ว ✓';
  $('savebar').classList.toggle('bad',bad);$('save').disabled=S.loading||S.saving||!n;$('undo').hidden=!S.undo||S.loading;
}
$('save').onclick=function(){S.fails=0;save();};
window.addEventListener('online',function(){if(dirtyRows().length){S.fails=0;schedule(500);}});
window.addEventListener('beforeunload',function(e){if(dirtyRows().length||W.busy){e.preventDefault();e.returnValue='';}});

// ---------- เปลี่ยนห้อง คาบ และตั้งค่างาน ----------
function go(room,index){flushThen(function(){load(room,index);});}
$('room').onchange=function(){go(this.value,null);};
$('lessonSelect').onchange=function(){go(S.data.room,Number(this.value));};
$('prev').onclick=function(){go(S.data.room,S.data.lessonIndex-1);};
$('next').onclick=function(){go(S.data.room,S.data.lessonIndex+1);};
$('reload').onclick=function(){if(S.data)go(S.data.room,S.data.lessonIndex);else load('',null);};
$('lessonCard').addEventListener('submit',function(e){
  e.preventDefault();var button=e.target.querySelector('button'),task=e.target.id==='taskForm',value;
  if(task){value=$('taskName').value.trim();if(!value){toast('กรุณากรอกชื่องาน',true);return;}}
  else{value=Number($('maxScore').value);if(!Number.isInteger(value)||value<1||value>100){toast('คะแนนเต็มต้องเป็นจำนวนเต็ม 1 ถึง 100',true);return;}}
  flushThen(function(){
    var room=S.data.room,index=S.data.lessonIndex;button.disabled=true;
    call(task?'setLessonTask':'setLessonMaxScore',[room,index,value],function(){
      toast(task?'บันทึกชื่องานแล้ว ✓':'ตั้งคะแนนเต็มเป็น '+value+' แล้ว ✓');
      if(S.data.room===room&&S.data.lessonIndex===index&&!S.loading)go(room,index);
    },function(err){button.disabled=false;toast(message(err),true);});
  });
});

// ---------- กล่องถามและรหัสครู ----------
function ask(title,text,choices){
  var back=document.activeElement;$('dialogTitle').textContent=title;$('dialogText').textContent=text;$('dialogChoices').innerHTML='';
  choices.forEach(function(c){var b=document.createElement('button');b.type='button';b.textContent=c[0];b.className=c[1];b.onclick=function(){$('dialog').hidden=true;if(back)back.focus();c[2]();};$('dialogChoices').appendChild(b);});
  $('dialog').hidden=false;$('dialogChoices').lastChild.focus();
}
function showLogin(){$('login').hidden=false;$('report').hidden=true;$('code').value='';$('codeError').textContent='';$('code').focus();}
$('loginForm').onsubmit=function(e){
  e.preventDefault();var code=$('code').value.trim().replace(/^.*[#&?]k=/,'').replace(/[&#].*$/,'');if(!code)return;
  $('loginBtn').disabled=true;$('codeError').textContent='';
  window.API('checkKey',[code]).then(function(){
    $('loginBtn').disabled=false;setToken(code);$('login').hidden=true;$('code').value='';
    if(S.data&&dirtyRows().length){S.fails=0;save();}else load(S.data?S.data.room:'',S.data?S.data.lessonIndex:null);
  },function(err){$('loginBtn').disabled=false;$('codeError').textContent=isAuth(err)?'ลิงก์นี้ใช้ไม่ได้ กรุณาใช้ลิงก์ล่าสุด':message(err);$('code').select();});
};
$('logout').onclick=function(){flushThen(function(){setToken('');S.data=null;S.now={};S.saved={};S.undo=null;$('students').innerHTML='';$('summary').innerHTML='';$('filters').innerHTML='';$('lessonCard').hidden=true;$('logout').hidden=true;lockControls();showLogin();});};
document.addEventListener('keydown',function(e){if(e.key!=='Escape')return;if(!$('dialog').hidden)$('dialogChoices').lastChild.click();else if(!$('work').hidden)closeWork();else if(!$('report').hidden)$('report').hidden=true;});

// ---------- งานที่ขาดของนักเรียนรายคน ----------
// กรอกคะแนนงานที่ขาดได้ในหน้าต่างนี้เลย บันทึกลงคาบของงานนั้นโดยไม่ต้องเปลี่ยนหน้า
var W={row:null,student:null,items:[],absent:[],busy:0};
function openWork(row){flushThen(function(){
  var s=S.data.students.filter(function(x){return String(x.row)===String(row);})[0],m=s&&s.summary;if(!m)return;
  W.row=row;W.student=s;W.absent=m.absent||[];
  W.items=(m.zero||[]).concat(m.blank||[]).sort(function(a,b){return a.index-b.index;}).map(function(t){return {index:t.index,date:t.date,task:t.task,score:String(t.score||''),state:''};});
  $('workTitle').textContent=(s.number?s.number+'. ':'')+fullName(s);
  drawWork();$('work').hidden=false;$('closeWork').focus();
});}
function workLeft(){return W.items.filter(function(t){return t.score===''||Number(t.score)===0;});}
function drawWork(){
  var n=workLeft().length;
  $('workBody').innerHTML='<p class="dashInfo">ห้อง '+esc(S.data.room)+' · '+esc(W.student.studentId)+'</p><span class="chip miss'+(n?'':' ok')+'">'+(n?'📭 ขาด '+n+' งาน':'✅ ส่งงานครบ')+'</span>'
    +W.items.map(function(t,i){
      var max=S.data.lessons[t.index].maxScore,busy=t.state==='saving',note=busy?'กำลังบันทึก...':t.state==='saved'?'บันทึกแล้ว ✓ '+t.score+'/'+max:t.state==='failed'?'บันทึกไม่สำเร็จ กดคะแนนอีกครั้ง':t.score===''?'ยังไม่มีคะแนน':'ได้ '+t.score;
      var picks='';
      if(max<=10){for(var v=0;v<=max;v++){var on=t.score===String(v);picks+='<button type="button" class="scorePick'+(on?' on':'')+'" data-item="'+i+'" data-score="'+v+'" aria-pressed="'+on+'"'+(busy?' disabled':'')+'>'+v+'</button>';}}
      else picks='<form data-item="'+i+'"><input type="number" inputmode="numeric" min="0" max="'+max+'" value="'+esc(t.score)+'" aria-label="คะแนนเต็ม '+max+'"'+(busy?' disabled':'')+'><button class="main" type="submit"'+(busy?' disabled':'')+'>บันทึก</button></form>';
      return '<div class="workRow"><b>'+esc(t.task)+'</b><small class="'+t.state+'">'+esc(t.date)+' · เต็ม '+max+' · '+esc(note)+'</small><div class="scorePicker" role="group" aria-label="คะแนน '+esc(t.task)+'">'+picks+'</div></div>';
    }).join('')
    +(W.absent.length?'<h3>ขาดเรียน '+W.absent.length+' ครั้ง</h3><p>'+W.absent.map(function(t){return esc(t.date);}).join(', ')+'</p>':'');
}
function saveWork(i,value){
  var t=W.items[i],s=W.student,room=S.data.room,items=W.items,old=t.score;
  if(t.state==='saving'||value===old)return;
  t.score=value;t.state='saving';W.busy++;drawWork();
  function redraw(){W.busy--;if(W.items===items&&!$('work').hidden){var a=document.activeElement,k=a&&a.dataset&&a.dataset.item!=null?'[data-item="'+a.dataset.item+'"][data-score="'+a.dataset.score+'"]':'';drawWork();var b=k&&$('workBody').querySelector(k);if(b)b.focus();}}
  call('saveLesson',[room,t.index,[{row:s.row,id:s.studentId,score:value,wasScore:old}]],function(result){
    var clash=(result.conflicts||[])[0];t.score=clash?clash.score:value;t.state=clash?'':'saved';
    if(clash)toast('มีคนลงคะแนนงานนี้ไปก่อนแล้ว จึงไม่ทับ และแสดงค่าล่าสุดแทน',true);
    // ถ้าเป็นคาบที่เปิดอยู่ ให้การ์ดด้านหลังตรงกันด้วย
    if(S.data&&S.data.room===room&&S.data.lessonIndex===t.index&&S.now[s.row]){S.now[s.row].score=t.score;S.saved[s.row].score=t.score;paint(s.row);}
    applySummaries(result);if(S.data&&S.data.room===room)$('updated').textContent='บันทึกล่าสุด '+result.updatedAt;
    redraw();
  },function(e){t.score=old;t.state='failed';toast(message(e),true);redraw();});
}
function closeWork(){$('work').hidden=true;var c=card(W.row);if(c)c.querySelector('.name').focus({preventScroll:true});}
$('closeWork').onclick=closeWork;
$('work').onclick=function(e){
  if(e.target===this){closeWork();return;}
  var b=e.target.closest('.scorePick');if(b)saveWork(Number(b.dataset.item),b.dataset.score);
};
$('workBody').addEventListener('submit',function(e){
  e.preventDefault();var i=Number(e.target.dataset.item),max=S.data.lessons[W.items[i].index].maxScore,raw=e.target.querySelector('input').value.trim(),v=Number(raw);
  if(raw===''||!Number.isInteger(v)||v<0||v>max){toast('คะแนนต้องเป็นจำนวนเต็ม 0 ถึง '+max,true);return;}
  saveWork(i,String(v));
});
function workText(){
  var left=workLeft();
  return $('workTitle').textContent+' ห้อง '+S.data.room+'\n'+(left.length?'ขาด '+left.length+' งาน\n'+left.map(function(t,i){return (i+1)+') '+t.task+' ('+t.date+')';}).join('\n'):'ส่งงานครบ')+(W.absent.length?'\nขาดเรียน '+W.absent.length+' ครั้ง: '+W.absent.map(function(t){return t.date;}).join(', '):'');
}
$('copyWork').onclick=function(){copyText(workText(),$('work'),'คัดลอกแล้ว ✓');};
function copyText(text,host,done){
  var area=document.createElement('textarea');area.value=text;area.style.cssText='position:fixed;top:0;opacity:0';host.appendChild(area);area.select();
  var ok=false;try{ok=document.execCommand('copy');}catch(e){}area.remove();toast(ok?done:'คัดลอกไม่ได้บนเครื่องนี้',!ok);
}

// ---------- รายงาน ----------
var R={data:null,view:'missing',room:'',query:''};
var VIEWS=[['missing','งานค้างทั้งหมด'],['zero','ได้ 0 / ไม่ส่งงาน'],['blank','ยังไม่มีคะแนน'],['absent','ขาดเรียน']];
function tags(s){return R.view==='missing'?s.zero.map(function(t){return [t,''];}).concat(s.blank.map(function(t){return [t,'blank'];})):s[R.view].map(function(t){return [t,R.view==='blank'?'blank':''];});}
function reportList(room){return R.data.students.filter(function(s){return tags(s).length&&(!room||s.room===room)&&(!R.query||(s.name+' '+s.studentId).toLowerCase().indexOf(R.query)>=0);});}
function amount(s){return (R.view==='absent'?'ขาดเรียน ':R.view==='missing'?'ขาด ':'')+tags(s).length+' '+unit();}
function unit(){return R.view==='absent'?'ครั้ง':'งาน';}
$('openReport').onclick=function(){flushThen(function(){
  R.data=null;R.room=S.data.room;R.query='';$('report').hidden=false;$('closeReport').focus();
  $('copyReport').disabled=$('printReport').disabled=true;
  $('reportBody').innerHTML='<div class="empty">'+pic('read','bob')+'<p>กำลังรวบรวมข้อมูลทุกห้อง…</p></div>';
  call('getReport',[],function(d){R.data=d;$('copyReport').disabled=$('printReport').disabled=false;
    $('reportBody').innerHTML='<div class="dashTabs" role="group" aria-label="ประเภทรายงาน"></div><div class="dashRooms" role="group" aria-label="เลือกห้อง"></div><input class="dashSearch" type="search" placeholder="🔍 ค้นหาชื่อหรือรหัส" aria-label="ค้นหาในรายงาน"><p class="dashInfo"></p><div class="dashList"></div>';
    $('reportBody').querySelector('.dashSearch').oninput=function(){R.query=this.value.trim().toLowerCase();drawReport();};drawReport();
  },function(e){$('reportBody').innerHTML='<p class="dashInfo">'+esc(message(e))+'</p>';});
});};
function drawReport(){
  var body=$('reportBody'),list=reportList(R.room),total=list.reduce(function(n,s){return n+tags(s).length;},0);
  body.querySelector('.dashTabs').innerHTML=VIEWS.map(function(v){return '<button type="button" class="pill" data-view="'+v[0]+'" aria-pressed="'+(R.view===v[0])+'">'+v[1]+'</button>';}).join('');
  body.querySelector('.dashRooms').innerHTML=[''].concat(R.data.rooms).map(function(r){return '<button type="button" class="pill" data-room="'+esc(r)+'" aria-pressed="'+(R.room===r)+'">'+(r?esc(r):'ทุกห้อง')+' <small>('+reportList(r).length+')</small></button>';}).join('');
  body.querySelector('.dashInfo').textContent=VIEWS.filter(function(v){return v[0]===R.view;})[0][1]+' '+(R.room?'ห้อง '+R.room:'ทุกห้อง')+' · '+list.length+' คน '+total+' '+unit()+' · ข้อมูล '+R.data.updatedAt;
  body.querySelector('.dashList').innerHTML=groups(list).map(function(g){return '<h3 class="dashGroup">ห้อง '+esc(g[0])+' <small>'+g[1].length+' คน</small></h3>'+g[1].map(function(s){var t=tags(s);
    return '<div class="dashRow"><b>'+esc(s.number)+'. '+esc(s.name)+'</b> <small>'+esc(s.studentId)+'</small> <span class="chip miss">'+amount(s)+'</span><div>'+t.map(function(x){return '<span class="dashTag '+x[1]+'">'+esc(R.view==='absent'?x[0].date:x[0].date+' · '+x[0].task)+(R.view==='missing'?(x[1]?' (ยังไม่มีคะแนน)':' (0)'):'')+'</span>';}).join('')+'</div></div>';}).join('');}).join('')||'<div class="empty">'+pic('star')+'<p>ไม่มีรายการค้าง</p></div>';
}
function groups(list){return R.data.rooms.map(function(r){return [r,list.filter(function(s){return s.room===r;}).sort(function(a,b){return tags(b).length-tags(a).length||Number(a.number)-Number(b.number);})];}).filter(function(g){return g[1].length;});}
$('reportBody').onclick=function(e){var b=e.target.closest('.pill');if(!b)return;if('view' in b.dataset)R.view=b.dataset.view;else R.room=b.dataset.room;drawReport();};
$('closeReport').onclick=function(){$('report').hidden=true;$('openReport').focus();};
$('printReport').onclick=function(){window.print();};
$('copyReport').onclick=function(){
  var text=$('reportBody').querySelector('.dashInfo').textContent+'\n'+groups(reportList(R.room)).map(function(g){return '\nห้อง '+g[0]+'\n'+g[1].map(function(s){return s.number+'. '+s.name+' - '+amount(s)+': '+tags(s).map(function(x){return R.view==='absent'?x[0].date:x[0].task+' ('+x[0].date+')';}).join(', ');}).join('\n');}).join('\n');
  copyText(text,$('report'),'คัดลอกรายงานแล้ว ✓');
};
readLink();lockControls();load('',null);
})();
