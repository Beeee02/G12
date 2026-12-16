// ==========================================
// 課堂大亂鬥：老師指揮大螢幕 (board.js)
// ==========================================

const TOTAL_CLASS_SIZE = 80;
let teacherHP = 100;
let isGameOver = false;

const studentMap = new Map();
let naughtyPool = [];

let activeSixCode = '';
let codeTimerInterval = null;
let codeWinners = [];
let codeWrongs = [];

const aiColdJokes = [
  "哪種動物最會寫程式？蟒蛇（Python）。",
  "為什麼海是藍色的？因為魚一直在裡面「blue blue blue」。",
  "鉛筆姓什麼？蕭，因為削（蕭）鉛筆。",
  "為什麼電腦很冷？因為它一直開著 Windows（窗戶）。",
  "什麼東西有頭沒有腳？一顆蒜頭。"
];

// 取得不重複冷笑話（全部輪完才重來）
function getNextUniqueColdJoke() {
  const STORAGE_KEY = 'remaining_cold_joke_indices';
  let remaining = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  if (remaining.length === 0) {
    remaining = aiColdJokes.map((_, idx) => idx);
  }
  const pickPos = Math.floor(Math.random() * remaining.length);
  const jokeIdx = remaining[pickPos];
  remaining.splice(pickPos, 1);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
  return aiColdJokes[jokeIdx];
}

// HP 歸零警報音效
function playAlarmSound() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  for (let i = 0; i < 4; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now + i * 0.35);
    osc.frequency.linearRampToValueAtTime(600, now + i * 0.35 + 0.3);

    gain.gain.setValueAtTime(0.25, now + i * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.35 + 0.32);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.35);
    osc.stop(now + i * 0.35 + 0.33);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const badge = document.getElementById('conn-mode-badge');
  if (badge) {
    badge.innerText = '[連線中] 本機雙端即時同步';
    badge.style.borderColor = '#2ed573';
    badge.style.color = '#7bed9f';
  }

  const avatarImg = document.querySelector('#teacher-avatar img');
  if (avatarImg) {
    avatarImg.onerror = () => {
      document.getElementById('teacher-avatar').innerHTML =
        '<div style="font-size:42px;line-height:190px;text-align:center;font-weight:bold;color:#111;">PROF</div>';
    };
  }

  updateStatsUI();

  });

function sendTeacherCommand(cmdPayload) {
  cmdPayload.ts = Date.now();
  localStorage.setItem('teacher_command', JSON.stringify(cmdPayload));
}

window.addEventListener('storage', (e) => {
  if (e.key === 'classroom_event' && e.newValue) {
    try {
      const data = JSON.parse(e.newValue);
      handleStudentEvent(data);
    } catch (err) {
      console.error('解析學生事件失敗:', err);
    }
  }
});

// ==========================================
// 1. 處理學生端傳來的各種事件
// ==========================================
function handleStudentEvent(ev) {
  if (!ev || !ev.student) return;
  const name = ev.student;

  if (!studentMap.has(name)) {
    studentMap.set(name, { present: true, distracted: false, distractCount: 0 });
  }
  const st = studentMap.get(name);

  if (ev.type === 'join') {
    st.present = true;
    st.distracted = false;
    setBanner('歡迎【' + name + '】加入課堂戰場！', '#7bed9f');
    updateStatsUI();
  } else if (ev.type === 'distracted') {
    st.distracted = true;
    st.distractCount += 1;
    addToNaughtyPool(name);
    setBanner('[分心警報] 【' + name + '】切出畫面偷滑手機（累計 ' + st.distractCount + ' 次）！', '#ff6b81');
    updateStatsUI();
  } else if (ev.type === 'refocus') {
    st.distracted = false;
    setBanner('[已歸隊] 【' + name + '】切回課堂畫面！', '#7bed9f');
    updateStatsUI();
  } else if (ev.type === 'fail_stamp') {
    addToNaughtyPool(name);
    setBanner('[當字懲罰] 【' + name + '】瘋狂連點 30 次，已吃下 5 個「當」字印章！', '#ff4757');
  } else if (ev.type === 'code_submit') {
    handleCodeSubmission(name, ev.code, ev.timeSec);
  } else if (ev.type === 'attack') {
    if (ev.action === 'sleep' || ev.action === 'confused') {
      addToNaughtyPool(name);
    }

    if (ev.ballType) {
      triggerBigPokeball(name, ev.ballType, ev.delta, ev.reason);
    } else {
      const icon = ev.icon || (ev.delta > 0 ? '+HP' : 'HIT');
      flyBigOrb(icon, () => {
        if (ev.delta < 0) {
          document.body.classList.add('shake');
          setTimeout(() => document.body.classList.remove('shake'), 400);
        }
        updateTeacherHP(ev.delta, '【' + name + '】' + ev.reason);
      });
    }
  }
}

function addToNaughtyPool(name) {
  naughtyPool = naughtyPool.filter(n => n !== name);
  naughtyPool.push(name);
  if (naughtyPool.length > 20) {
    naughtyPool.shift();
  }
}

function setBanner(text, color) {
  const banner = document.getElementById('status-banner');
  banner.style.color = color || '#7bed9f';
  banner.innerText = text;
}

// ==========================================
// 2. 老師血條控制、飛行特效與寶可夢球動畫
// ==========================================
function flyBigOrb(symbolText, onHit) {
  const target = document.getElementById('teacher-target').getBoundingClientRect();
  const orb = document.createElement('div');
  orb.className = 'flying-orb';
  orb.innerText = symbolText;

  const startX = Math.random() * (window.innerWidth * 0.6) + window.innerWidth * 0.2;
  orb.style.left = startX + 'px';
  orb.style.top = (window.innerHeight - 120) + 'px';
  document.body.appendChild(orb);

  requestAnimationFrame(() => {
    orb.style.left = (target.left + target.width / 2 - 30) + 'px';
    orb.style.top = (target.top + target.height / 2 - 30) + 'px';
    orb.style.transform = 'scale(1.5) rotate(360deg)';
  });

  setTimeout(() => {
    orb.remove();
    onHit();
  }, 550);
}

function triggerBigPokeball(studentName, ballType, delta, reason) {
  let bg = 'linear-gradient(180deg, #0984e3 48%, #222 48%, #222 52%, #fff 52%)';
  if (ballType === 'ultra') {
    bg = 'linear-gradient(180deg, #2d3436 48%, #fdcb6e 48%, #222 52%, #fff 52%)';
  } else if (ballType === 'master') {
    bg = 'linear-gradient(180deg, #6c5ce7 48%, #222 48%, #222 52%, #fff 52%)';
  }

  const avatar = document.getElementById('teacher-avatar');
  const ball = document.getElementById('pokeball');
  avatar.classList.add('swallowed');
  ball.style.background = bg;
  ball.classList.add('pokeball-wobble');
  setBanner('【' + studentName + '】丟出變異寶可夢球收服老師中！', '#ffd32a');

  setTimeout(() => {
    ball.classList.remove('pokeball-wobble');
    avatar.classList.remove('swallowed');
    avatar.classList.add('teacher-dizzy');
    document.body.classList.add('shake');
    setTimeout(() => {
      document.body.classList.remove('shake');
      avatar.classList.remove('teacher-dizzy');
    }, 550);

    updateTeacherHP(delta, '【' + studentName + '】' + reason);
  }, 1350);
}

function updateTeacherHP(delta, bannerText) {
  if (isGameOver) return;

  teacherHP = Math.max(0, Math.min(100, teacherHP + delta));
  document.getElementById('hp-fill').style.width = teacherHP + '%';
  document.getElementById('hp-text').innerText = '老師精神值 HP：' + teacherHP + ' / 100';
  setBanner(bannerText, delta > 0 ? '#2ed573' : '#ffdd59');

  const dmgEl = document.createElement('div');
  dmgEl.className = 'damage-text';
  dmgEl.style.color = delta > 0 ? '#2ed573' : '#ffeb3b';
  dmgEl.innerText = delta > 0 ? ('+' + delta) : ('' + delta);
  dmgEl.style.left = (70 + Math.random() * 50) + 'px';
  dmgEl.style.top = '20px';
  document.getElementById('teacher-target').appendChild(dmgEl);
  setTimeout(() => dmgEl.remove(), 1000);

  const avatar = document.getElementById('teacher-avatar');
  if (teacherHP > 0 && teacherHP < 20) {
    avatar.classList.add('teacher-rage');
  } else {
    avatar.classList.remove('teacher-rage');
  }

  if (teacherHP === 0) {
    isGameOver = true;
    const overlay = document.getElementById('caution-overlay');
    const joke = getNextUniqueColdJoke();
    document.getElementById('joke-content').innerText = joke;
    overlay.style.display = 'flex';

    playAlarmSound();
    sendTeacherCommand({ cmd: 'gameover_joke', joke: joke });

    setTimeout(() => {
      overlay.style.display = 'none';
      isGameOver = false;
      sendTeacherCommand({ cmd: 'close_gameover_joke' });
      updateTeacherHP(100, 'AI 冷笑話凍醒全班！老師滿血復活！');
    }, 5500);
  }
}

// ==========================================
// 3. 老師指令一：出六位碼搶答（12秒）
// ==========================================
function startSixDigitChallenge() {
  activeSixCode = String(Math.floor(100000 + Math.random() * 900000));
  codeWinners = [];
  codeWrongs = [];

  document.getElementById('target-six-code').innerText = activeSixCode;
  document.getElementById('code-top3-list').innerHTML = '<li class="empty-hint">等待第一位高手...</li>';
  document.getElementById('code-wrong-list').innerHTML = '<li class="empty-hint">目前無人按錯</li>';
  document.getElementById('code-modal').style.display = 'flex';

  sendTeacherCommand({ cmd: 'six_code' });

  let remain = 12;
  document.getElementById('code-timer-sec').innerText = remain;
  clearInterval(codeTimerInterval);
  codeTimerInterval = setInterval(() => {
    remain--;
    document.getElementById('code-timer-sec').innerText = Math.max(0, remain);
    if (remain <= 0) {
      clearInterval(codeTimerInterval);
      sendTeacherCommand({ cmd: 'close_code' });
      setBanner('六位數密碼搶答時間到！', '#ffd32a');
    }
  }, 1000);
}

function handleCodeSubmission(studentName, submittedCode, timeSec) {
  if (!activeSixCode) return;

  if (submittedCode === activeSixCode) {
    if (!codeWinners.some(w => w.name === studentName)) {
      codeWinners.push({ name: studentName, timeSec: parseFloat(timeSec) });
      codeWinners.sort((a, b) => a.timeSec - b.timeSec);
      renderCodeLists();
    }
  } else {
addToNaughtyPool(studentName);
codeWrongs.push({ name: studentName, wrongCode: submittedCode });
renderCodeLists();
}
}
function renderCodeLists() {
const top3El = document.getElementById('code-top3-list');
const wrongEl = document.getElementById('code-wrong-list');
if (codeWinners.length > 0) {
top3El.innerHTML = codeWinners
.slice(0, 3)
.map(w => '' + w.name + '（' + w.timeSec.toFixed(2) + ' 秒）')
.join('');
}
if (codeWrongs.length > 0) {
wrongEl.innerHTML = codeWrongs
.map(err => '' + err.name + '（誤輸：' + err.wrongCode + '）')
.join('');
}
}
function closeCodeModal() {
clearInterval(codeTimerInterval);
activeSixCode = '';
document.getElementById('code-modal').style.display = 'none';
sendTeacherCommand({ cmd: 'close_code' });
}
// ==========================================
// 4. 老師指令二：指定全班強制防睡小遊戲
// ==========================================
function openGamePickerModal() {
document.getElementById('picker-modal').style.display = 'flex';
}
function closePickerModal() {
document.getElementById('picker-modal').style.display = 'none';
}
function broadcastForceGame(gameTypeIndex) {
const gameNames = ['鬧鐘狂響連打', '清醒心算測驗', '腦力數字連連看', '左右閃避粉筆頭'];
closePickerModal();
sendTeacherCommand({ cmd: 'force_minigame', gameType: gameTypeIndex });
setBanner('老師發動突襲！全班強制挑戰【' + gameNames[gameTypeIndex] + '】！', '#a29bfe');
}
// ==========================================
// 5. 老師指令三：出席率與分心雷達清單
// ==========================================
function updateStatsUI() {
let presentCount = 0;
studentMap.forEach((info) => {
if (info.present) presentCount++;
});
const rate = Math.round((presentCount / TOTAL_CLASS_SIZE) * 100);
const rateEl = document.getElementById('attend-rate');
const countEl = document.getElementById('attend-count');
if (rateEl) rateEl.innerText = rate + '%';
if (countEl) countEl.innerText = presentCount;
}
function openAttendanceModal() {
const modal = document.getElementById('attend-modal');
const tbody = document.getElementById('attend-tbody');
const summary = document.getElementById('attend-summary-text');
let presentCount = 0;
studentMap.forEach((info) => {
if (info.present) presentCount++;
});
const rate = Math.round((presentCount / TOTAL_CLASS_SIZE) * 100);
summary.innerText = '目前出席率：' + rate + '%（已到 ' + presentCount + ' / ' + TOTAL_CLASS_SIZE + ' 人）';
tbody.innerHTML = '';
if (studentMap.size === 0) {
tbody.innerHTML = '目前尚無學生連線進入教室';
} else {
studentMap.forEach((info, name) => {
const tr = document.createElement('tr');
const statusText = info.present ? '✅ 在線' : '❌ 缺席';
const focusText = info.distracted
? '⚠️ 分心中（累計 ' + info.distractCount + ' 次）'
: '專注中（分心 ' + info.distractCount + ' 次）';
tr.innerHTML =
'' + name + '' +
'' + statusText + '' +
'' + focusText + '' +
'切換狀態';
tbody.appendChild(tr);
});
}
modal.style.display = 'flex';
}
function toggleStudentPresent(name) {
if (studentMap.has(name)) {
const info = studentMap.get(name);
info.present = !info.present;
updateStatsUI();
openAttendanceModal();
}
}
function closeAttendanceModal() {
document.getElementById('attend-modal').style.display = 'none';
}
// ==========================================
// 6. 老師指令四：死亡點名拉霸機
// ==========================================
let slotInterval = null;
function triggerDeathSlot() {
const modal = document.getElementById('slot-modal');
const nameEl = document.getElementById('slot-name');
const poolInfo = document.getElementById('slot-pool-info');
const candidates = naughtyPool.length > 0 ? naughtyPool : Array.from(studentMap.keys());
if (candidates.length === 0) {
alert('目前教室裡還沒有學生加入喔！');
return;
}
poolInfo.innerText = naughtyPool.length > 0
? '鎖定最近 ' + naughtyPool.length + ' 位睡著 / 聽不懂 / 分心名單'
: '目前無人分心，從全班 ' + candidates.length + ' 位在線同學中隨機抽選';
modal.style.display = 'flex';
clearInterval(slotInterval);
let ticks = 0;
slotInterval = setInterval(() => {
const randName = candidates[Math.floor(Math.random() * candidates.length)];
nameEl.innerText = randName;
ticks++;
if (ticks > 25) {
clearInterval(slotInterval);
const chosen = candidates[Math.floor(Math.random() * candidates.length)];
nameEl.innerText = '🎯 ' + chosen + ' 🎯';
setBanner('死亡拉霸機鎖定！【' + chosen + '】請準備回答問題！', '#ff4757');
}
}, 80);
}
function closeSlot() {
clearInterval(slotInterval);
document.getElementById('slot-modal').style.display = 'none';
}
// ==========================================
// 7. QR Code 點擊放大 / 縮小切換
// ==========================================
let isQrZoomed = false;
function toggleQrZoom() {
const img = document.getElementById('student-qr-img');
if (!img) return;
isQrZoomed = !isQrZoomed;
img.style.width = isQrZoomed ? '260px' : '115px';
img.style.height = isQrZoomed ? '260px' : '115px';
}