// โหมดตัวอย่าง: ชื่อสมมติทั้งหมด ข้อมูลอยู่ในหน้านี้เท่านั้น
window.demoApi = (() => {
  const first = ['ต้นกล้า', 'ใบบัว', 'ภูผา', 'น้ำฟ้า', 'ตะวัน', 'ดาริน', 'ขุนเขา', 'พริมา', 'สายลม', 'เพลงรัก'], last = ['ใจดี', 'รักเรียน', 'ตัวอย่าง', 'ยิ้มแย้ม', 'ขยันยิ่ง', 'สมมติ', 'ร่าเริง'];
  const rooms = ['6/1', '6/2', '6/3'], tasks = ['Unit 1 Vocabulary', 'Reading p.12', 'Grammar Review', 'Listening 3.1', 'Writing an Email', 'Unit 3 Review'], dates = ['2 พ.ย.', '9 พ.ย.', '16 พ.ย.', '23 พ.ย.', '30 พ.ย.', '7 ธ.ค.'];
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const lessons = {}, people = {};
  rooms.forEach((room, k) => {
    lessons[room] = tasks.map((task, index) => ({ index, date: dates[index], task, label: dates[index] + ' · ' + task, maxScore: 2 }));
    people[room] = Array.from({ length: 12 }, (_, i) => ({
      row: 4 + i, number: String(i + 1), studentId: String(90001 + k * 100 + i), prefix: i % 2 ? 'น.ส.' : 'นาย', firstName: first[(i + k * 3) % 10], lastName: last[(i * 3 + k) % 7],
      cells: tasks.map((_, t) => { const r = rnd(); return t === 5 && i > 6 ? { status: '', score: '' } : { status: r > .14 ? 'มา' : r > .07 ? 'ขาด' : 'ป่วย', score: r > .3 ? '2' : r > .2 ? '1' : r > .1 ? '0' : '' }; })
    }));
  });
  const stamp = () => new Date().toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function summary(room, s) {
    const m = { zero: [], blank: [], absent: [] }; let got = 0, max = 0, came = 0, checked = 0;
    lessons[room].forEach((l, i) => {
      const c = s.cells[i], tag = { index: i, date: l.date, task: l.task, score: c.score };
      if (c.score === '0' || (c.score === '' && c.status === 'ไม่ส่งงาน')) m.zero.push(tag); else if (c.score === '') m.blank.push(tag);
      if (c.status === 'ขาด') m.absent.push(tag);
      if (c.status) { checked++; if (c.status !== 'ขาด') came++; }
      got += Number(c.score) || 0; max += l.maxScore;
    });
    const n = m.zero.length + m.blank.length, p = got / max;
    return { ...m, missing: n ? 'ขาด ' + n + ' งาน' : 'ครบ', level: p >= .8 ? 'ดีเยี่ยม' : p >= .65 ? 'ดี' : p >= .5 ? 'ผ่าน' : 'ไม่ผ่าน', work: got + '/' + max, attendance: String(checked ? Math.round(came / checked * 100) : 100) };
  }
  const api = {
    teacherLogin: () => 'demo',
    getAppData(room, index) {
      if (!lessons[room]) room = rooms[0];
      if (index == null || !lessons[room][index]) index = tasks.length - 1;
      return { rooms, room, lessons: lessons[room], lessonIndex: index, locked: false, updatedAt: stamp(), students: people[room].map(({ cells, ...s }) => ({ ...s, ...cells[index], summary: summary(room, { cells }) })) };
    },
    saveLesson(room, index, records) {
      records.forEach(r => { const c = people[room].find(s => s.row === Number(r.row)).cells[index]; if (r.status != null) c.status = r.status; if (r.score != null) c.score = r.score; });
      return { saved: records.length, conflicts: [], room, updatedAt: stamp(), summaries: Object.fromEntries(people[room].map(s => [s.row, summary(room, s)])) };
    },
    setLessonTask(room, index, task) { const l = lessons[room][index]; l.task = task; l.label = l.date + ' · ' + task; return { task }; },
    setLessonMaxScore(room, index, maxScore) {
      if (people[room].some(s => Number(s.cells[index].score) > maxScore)) throw new Error('มีคะแนนเดิมมากกว่าคะแนนเต็มใหม่ กรุณาปรับคะแนนนักเรียนก่อน');
      lessons[room][index].maxScore = maxScore; return { maxScore };
    },
    getReport: () => ({ rooms, updatedAt: stamp(), students: rooms.flatMap(room => people[room].map(s => { const m = summary(room, s); return { number: s.number, studentId: s.studentId, name: s.prefix + ' ' + s.firstName + ' ' + s.lastName, room, zero: m.zero, blank: m.blank, absent: m.absent }; })).filter(s => s.zero.length || s.blank.length || s.absent.length) })
  };
  return async (fn, args) => { await new Promise(r => setTimeout(r, 350)); return structuredClone(api[fn](...args)); };
})();
