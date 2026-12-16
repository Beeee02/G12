// ===== 1. 本機雙端同步設定 =====
const connHintEl = document.getElementById('conn-hint');
if (connHintEl) {
  connHintEl.innerText = '[連線就緒] 本機雙端同步模式';
  connHintEl.style.color = '#2ed573';
}

function emitStudentEvent(payload) {
  payload.student = playerName || '神秘同學';
  payload.ts = Date.now();
  localStorage.setItem('classroom_event', JSON.stringify(payload));
}

// 【新增】HP 歸零警報音效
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

// ===== 2. 遊戲核心變數 =====
let playerName = '';
let currentHP = 100;
let sleepClicks = 0;
let dodgeCount = 0;
let maxDodges = 2;
let totalActionClicks = 0;
let isCooldown = false;

// 老師頭像破圖備援
window.addEventListener('DOMContentLoaded', () => {
  const avatarImg = document.querySelector('#teacher-avatar img');
  if (avatarImg) {
    avatarImg.onerror = () => {
      document.getElementById('teacher-avatar').innerHTML =
        '<div style="font-size:28px;line-height:110px;text-align:center;font-weight:bold;">PROF</div>';
    };
  }
});

// 登入加入戰局
function joinGame() {
  const input = document.getElementById('nickname-input').value.trim();
  if (!input) return alert('請先輸入你的暱稱喔！');
  playerName = input;
  document.getElementById('player-tag').innerText = '戰士：' + playerName;
  document.getElementById('login-screen').classList.remove('active');
  document.getElementById('battle-screen').classList.add('active');

  emitStudentEvent({ type: 'join' });
  setupPageVisibilityRadar();
}

// 監聽老師大螢幕發出的突襲指令
let challengeStartTime = 0;

function handleTeacherCommand(cmdObj) {
  if (!cmdObj || !playerName) return;
  if (cmdObj.cmd === 'six_code') {
    challengeStartTime = Date.now();
    document.getElementById('student-code-input').value = '';
    document.getElementById('code-feedback').innerText = '';
    document.getElementById('code-challenge-modal').style.display = 'flex';
  } else if (cmdObj.cmd === 'close_code') {
    document.getElementById('code-challenge-modal').style.display = 'none';
  } else if (cmdObj.cmd === 'force_minigame') {
    document.getElementById('code-challenge-modal').style.display = 'none';
    startMinigame(cmdObj.gameType);
  } else if (cmdObj.cmd === 'gameover_joke') {
    // 【新增】收到老師 HP 歸零指令：同步警報音效 + 顯示老師傳來的同一則冷笑話
    playAlarmSound();
    currentHP = 0;
    document.getElementById('hp-fill').style.width = '0%';
    document.getElementById('hp-text').innerText = '老師 HP：0 / 100';
    const overlay = document.getElementById('caution-overlay');
    document.getElementById('joke-content').innerText = cmdObj.joke;
    overlay.style.display = 'flex';
  } else if (cmdObj.cmd === 'close_gameover_joke') {
    // 【新增】收到老師滿血復活指令：同步關閉遮罩並回滿血條
    const overlay = document.getElementById('caution-overlay');
    overlay.style.display = 'none';
    updateHP(100, '冷笑話凍醒全班！老師滿血復活！');
  }
}

window.addEventListener('storage', (e) => {
  if (e.key === 'teacher_command' && e.newValue) {
    handleTeacherCommand(JSON.parse(e.newValue));
  }
});

// 送出六位數密碼搶答
function submitSixCode() {
  const val = document.getElementById('student-code-input').value.trim();
  if (val.length !== 6) {
    document.getElementById('code-feedback').innerText = '請輸入完整的 6 位數字！';
    return;
  }
  const timeSec = ((Date.now() - challengeStartTime) / 1000).toFixed(2);
  emitStudentEvent({ type: 'code_submit', code: val, timeSec: timeSec });
  document.getElementById('code-feedback').innerText = '已送出答案（耗時 ' + timeSec + ' 秒）！請看大螢幕榜單！';
  setTimeout(() => {
    document.getElementById('code-challenge-modal').style.display = 'none';
  }, 1500);
}

// 按鈕防連點冷卻
function startButtonCooldown() {
  isCooldown = true;
  document.querySelectorAll('.gacha-btn').forEach(b => b.classList.add('cooldown'));
  setTimeout(() => {
    isCooldown = false;
    document.querySelectorAll('.gacha-btn').forEach(b => b.classList.remove('cooldown'));
  }, 1200);
}

// 整節課累計按滿 30 次觸發「當」字印章
function checkTotalClicks30() {
  totalActionClicks++;
  if (totalActionClicks >= 30) {
    totalActionClicks = 0;
    triggerStamps();
    emitStudentEvent({ type: 'fail_stamp' });
  }
}

function handleNormalClick(type) {
  if (isCooldown) return;
  startButtonCooldown();

  if (type === 'coffee') {
    flyOrb('btn-coffee', '+10', () => {
      updateHP(10, '送出特濃美式！老師 +10 HP');
      emitStudentEvent({
        type: 'attack',
        action: 'coffee',
        delta: 10,
        reason: '送出特濃美式！老師 +10 HP',
        icon: '+10'
      });
    });
  } else {
    checkTotalClicks30();
    launchAttack('btn-confused', '?', -10, '聽不懂', 'confused');
  }
}

function launchAttack(btnId, icon, baseDmg, label, actionType) {
  const rand = Math.random() * 100;
  if (rand < 5) triggerPokeball('master', actionType);
  else if (rand < 15) triggerPokeball('ultra', actionType);
  else if (rand < 40) triggerPokeball('great', actionType);
  else {
    flyOrb(btnId, icon, () => {
      document.body.classList.add('shake');
      setTimeout(() => document.body.classList.remove('shake'), 350);
      const msg = '發射「' + label + '」砸中老師！';
      updateHP(baseDmg, msg);
      emitStudentEvent({
        type: 'attack',
        action: actionType,
        delta: baseDmg,
        reason: msg,
        icon: icon
      });
    });
  }
}

function flyOrb(startBtnId, symbolText, onHit) {
  const s = document.getElementById(startBtnId).getBoundingClientRect();
  const e = document.getElementById('teacher-target').getBoundingClientRect();
  const orb = document.createElement('div');
  orb.className = 'flying-orb';
  orb.innerText = symbolText;
  orb.style.left = (s.left + s.width / 2 - 20) + 'px';
  orb.style.top = s.top + 'px';
  document.body.appendChild(orb);
  requestAnimationFrame(() => {
    orb.style.left = (e.left + e.width / 2 - 20) + 'px';
    orb.style.top = (e.top + e.height / 2 - 20) + 'px';
    orb.style.transform = 'scale(1.4) rotate(360deg)';
  });
  setTimeout(() => { orb.remove(); onHit(); }, 450);
}

function triggerPokeball(ballType, actionType) {
  let cfg;
  if (ballType === 'great') {
    cfg = { name: '超級球', dmg: -25, bg: 'linear-gradient(180deg, #0984e3 48%, #222 48%, #222 52%, #fff 52%)' };
  } else if (ballType === 'ultra') {
    cfg = { name: '高級球', dmg: -40, bg: 'linear-gradient(180deg, #2d3436 48%, #fdcb6e 48%, #222 52%, #fff 52%)' };
  } else {
    cfg = { name: '大師球', dmg: -60, bg: 'linear-gradient(180deg, #6c5ce7 48%, #222 48%, #222 52%, #fff 52%)' };
  }

  emitStudentEvent({
    type: 'attack',
    action: actionType,
    delta: cfg.dmg,
    reason: '丟出了【' + cfg.name + '】重創老師！',
    ballType: ballType
  });

  const avatar = document.getElementById('teacher-avatar');
  const ball = document.getElementById('pokeball');
  avatar.classList.add('swallowed');
  ball.style.background = cfg.bg;
  ball.classList.add('pokeball-wobble');
  document.getElementById('status-banner').innerText = '丟出了變異【' + cfg.name + '】收服老師！';
  setTimeout(() => {
    ball.classList.remove('pokeball-wobble');
    avatar.classList.remove('swallowed');
    avatar.classList.add('teacher-dizzy');
    document.body.classList.add('shake');
    setTimeout(() => { document.body.classList.remove('shake'); avatar.classList.remove('teacher-dizzy'); }, 500);
    updateHP(cfg.dmg, '【' + cfg.name + '】爆開重創老師！');
  }, 1300);
}

function updateHP(delta, reasonText) {
  currentHP = Math.max(0, Math.min(100, currentHP + delta));
  document.getElementById('hp-fill').style.width = currentHP + '%';
  document.getElementById('hp-text').innerText = '老師 HP：' + currentHP + ' / 100';
  document.getElementById('status-banner').innerText = reasonText;

  const el = document.createElement('div');
  el.className = 'damage-text';
  el.style.color = delta > 0 ? '#2ed573' : '#ffeb3b';
  el.innerText = delta > 0 ? ('+' + delta) : ('' + delta);
  el.style.left = '40px';
  el.style.top = '10px';
  document.getElementById('teacher-target').appendChild(el);
  setTimeout(() => el.remove(), 800);

  const avatar = document.getElementById('teacher-avatar');
  if (currentHP > 0 && currentHP < 20) {
    avatar.classList.add('teacher-rage');
  } else if (currentHP >= 20) {
    avatar.classList.remove('teacher-rage');
  }
}

function handleSleepClick() {
  const btn = document.getElementById('btn-sleep');
  if (sleepClicks === 2 && dodgeCount < maxDodges) {
    dodgeCount++;
    const area = document.getElementById('action-area').getBoundingClientRect();
    btn.style.position = 'absolute';
    btn.style.left = (Math.random() * Math.max(40, area.width - 120)) + 'px';
    btn.style.top = (Math.random() * Math.max(40, area.height - 50)) + 'px';
    return;
  }

  if (isCooldown) return;
  startButtonCooldown();
  checkTotalClicks30();

  sleepClicks++;
  document.getElementById('sleep-counter').innerText = '睡意：' + sleepClicks + ' / 3';
  if (sleepClicks === 1) {
    launchAttack('btn-sleep', 'ZZZ', -15, '快睡著', 'sleep');
    btn.style.width = '30%';
    btn.style.height = '38px';
    btn.style.fontSize = '12px';
  } else if (sleepClicks === 2) {
    launchAttack('btn-sleep', 'ZZZ', -15, '快睡著', 'sleep');
    btn.innerText = '睡著（真的要按嗎）';
    dodgeCount = 0;
    maxDodges = Math.floor(Math.random() * 2);
  } else {
    sleepClicks = 0;
    dodgeCount = 0;
    document.getElementById('sleep-counter').innerText = '睡意：0 / 3';
    btn.style.position = 'static';
    btn.style.width = '88%';
    btn.style.height = '74px';
    btn.style.fontSize = '21px';
    btn.innerText = '快睡著 (-15 HP)';
    spinWheel();
  }
}

function spinWheel() {
  const modal = document.getElementById('wheel-modal');
  const display = document.getElementById('wheel-display');
  const desc = document.getElementById('wheel-desc');
  modal.style.display = 'flex';
  desc.innerText = '';
  const opts = ['正常發揮', '防睡小遊戲', '夢境加特林', '夢中舉手自爆'];
  let ticks = 0;
const spin = setInterval(() => {
display.innerText = opts[ticks % 4];
if (++ticks > 15) {
clearInterval(spin);
const r = Math.random() * 100;
if (r < 10) {
display.innerText = '正常發揮！';
desc.innerText = '發射催眠枕頭 -15 HP！';
setTimeout(() => {
modal.style.display = 'none';
flyOrb('btn-sleep', 'ZZZ', () => {
updateHP(-15, '催眠枕頭命中！');
emitStudentEvent({ type: 'attack', action: 'sleep', delta: -15, reason: '發射催眠枕頭命中！', icon: 'ZZZ' });
});
}, 1500);
} else if (r < 60) {
display.innerText = '防睡迷你小遊戲！';
desc.innerText = '限時 4 秒反應挑戰！';
setTimeout(() => { modal.style.display = 'none'; startMinigame(); }, 1200);
} else if (r < 80) {
display.innerText = '夢境加特林！';
desc.innerText = '準備 3 秒狂暴掃射！';
setTimeout(() => { modal.style.display = 'none'; startGatling(); }, 1200);
} else {
display.innerText = '夢中舉手自爆！';
desc.innerText = '感謝【' + playerName + '】舉手想回答！（老師 +10 HP）';
setTimeout(() => {
modal.style.display = 'none';
updateHP(10, '【' + playerName + '】夢中舉手自爆！');
emitStudentEvent({ type: 'attack', action: 'sleep', delta: 10, reason: '夢中舉手自爆（已列入拉霸名單）！', icon: 'HI' });
}, 2200);
}
}
}, 90);
}
let gatlingHits = 0;
function startGatling() {
gatlingHits = 0;
document.getElementById('gatling-count').innerText = '0';
document.getElementById('gatling-modal').style.display = 'flex';
let t = 3.0;
const cd = setInterval(() => {
t -= 0.1;
document.getElementById('gatling-timer').innerText = Math.max(0, t).toFixed(1) + ' 秒';
if (t <= 0) {
clearInterval(cd);
document.getElementById('gatling-modal').style.display = 'none';
const msg = '加特林狂轟 ' + gatlingHits + ' 發！-30 HP！';
updateHP(-30, msg);
emitStudentEvent({ type: 'attack', action: 'sleep', delta: -30, reason: msg, icon: 'FIRE' });
}
}, 100);
}
function fireGatling() {
document.getElementById('gatling-count').innerText = ++gatlingHits;
}
// ===== 4 合 1 防睡迷你小遊戲系統 =====
let mgCleared = false;
let mgFailed = false;
let alarmTaps = 0;
let orderNext = 1;
let chalkAnimId = null;
function stopChalkGame() {
if (chalkAnimId) {
cancelAnimationFrame(chalkAnimId);
chalkAnimId = null;
}
}
function startMinigame(forcedType) {
mgCleared = false;
mgFailed = false;
stopChalkGame();
document.querySelectorAll('.mg-panel').forEach(p => p.style.display = 'none');
document.getElementById('minigame-modal').style.display = 'flex';
const gameType = (typeof forcedType === 'number') ? forcedType : Math.floor(Math.random() * 4);
if (gameType === 0) {
document.getElementById('mg-title').innerText = '鬧鐘狂響！';
document.getElementById('mg-desc').innerText = '4 秒內快速點擊 8 下鬧鐘喚醒自己！';
alarmTaps = 0;
document.getElementById('alarm-taps').innerText = '0';
document.getElementById('mg-alarm').style.display = 'block';
} else if (gameType === 1) {
document.getElementById('mg-title').innerText = '清醒心算測驗！';
document.getElementById('mg-desc').innerText = '4 秒內選出正確答案（點錯直接睡死）！';
setupMathGame();
document.getElementById('mg-math').style.display = 'block';
} else if (gameType === 2) {
document.getElementById('mg-title').innerText = '腦力連連看！';
document.getElementById('mg-desc').innerText = '4 秒內依序點擊 1 → 2 → 3 → 4！';
setupOrderGame();
document.getElementById('mg-order').style.display = 'block';
} else {
document.getElementById('mg-title').innerText = '閃避粉筆頭！';
document.getElementById('mg-desc').innerText = '左右滑動學生頭像，撐過 4 秒別被砸中！';
document.getElementById('mg-chalk').style.display = 'block';
setupChalkGame();
}
let t = 4.0;
document.getElementById('minigame-timer').innerText = '4.0 秒';
const cd = setInterval(() => {
t -= 0.1;
document.getElementById('minigame-timer').innerText = Math.max(0, t).toFixed(1) + ' 秒';
if (gameType === 3 && t <= 0 && !mgFailed) {
mgCleared = true;
}
if (mgCleared) {
clearInterval(cd);
stopChalkGame();
document.getElementById('minigame-modal').style.display = 'none';
updateHP(-35, '清醒光波暴擊老師 -35 HP！');
emitStudentEvent({ type: 'attack', action: 'sleep', delta: -35, reason: '小遊戲過關！發射清醒光波 -35 HP！', icon: 'ZAP' });
} else if (t <= 0 || mgFailed) {
clearInterval(cd);
stopChalkGame();
document.getElementById('minigame-modal').style.display = 'none';
const s = document.getElementById('blackout-screen');
s.style.display = 'flex';
setTimeout(() => s.style.display = 'none', 3000);
}
}, 100);
}
function tapAlarm() {
alarmTaps++;
document.getElementById('alarm-taps').innerText = alarmTaps;
if (alarmTaps >= 8) mgCleared = true;
}
function setupMathGame() {
const a = Math.floor(Math.random() * 15) + 5;
const b = Math.floor(Math.random() * 15) + 5;
const ans = a + b;
document.getElementById('math-question').innerText = a + ' + ' + b + ' = ?';
const opts = new Set();
opts.add(ans);
while (opts.size < 3) {
const fake = ans + (Math.floor(Math.random() * 7) - 3);
if (fake !== ans && fake > 0) opts.add(fake);
}
const shuffled = Array.from(opts).sort(() => Math.random() - 0.5);
const box = document.getElementById('math-options');
box.innerHTML = '';
shuffled.forEach(num => {
const btn = document.createElement('button');
btn.className = 'math-opt-btn';
btn.innerText = num;
btn.onclick = () => {
if (num === ans) mgCleared = true;
else mgFailed = true;
};
box.appendChild(btn);
});
}
function setupOrderGame() {
orderNext = 1;
const nums = [1, 2, 3, 4].sort(() => Math.random() - 0.5);
const grid = document.getElementById('order-grid');
grid.innerHTML = '';
nums.forEach(n => {
const btn = document.createElement('button');
btn.className = 'order-btn';
btn.innerText = n;
btn.onclick = () => {
if (n === orderNext) {
btn.classList.add('done');
orderNext++;
if (orderNext > 4) mgCleared = true;
} else {
document.body.classList.add('shake');
setTimeout(() => document.body.classList.remove('shake'), 250);
}
};
grid.appendChild(btn);
});
}
function setupChalkGame() {
const arena = document.getElementById('chalk-arena');
const player = document.getElementById('chalk-player');
arena.querySelectorAll('.chalk-item').forEach(el => el.remove());
const arenaWidth = arena.clientWidth || 280;
let playerX = arenaWidth / 2;
player.style.left = playerX + 'px';
const movePlayer = (clientX) => {
const rect = arena.getBoundingClientRect();
const relX = clientX - rect.left;
playerX = Math.max(22, Math.min(rect.width - 22, relX));
player.style.left = playerX + 'px';
};
arena.ontouchmove = (e) => {
e.preventDefault();
const touch = e.touches.item(0);
if (touch) movePlayer(touch.clientX);
};
arena.ontouchstart = (e) => {
const touch = e.touches.item(0);
if (touch) movePlayer(touch.clientX);
};
arena.onmousemove = (e) => movePlayer(e.clientX);
const chalks = [];
for (let i = 0; i < 3; i++) {
const el = document.createElement('div');
el.className = 'chalk-item';
const x = 20 + Math.random() * (arenaWidth - 40);
const y = -40 - i * 85;
const speed = 2.6 + Math.random() * 1.1;
el.style.left = x + 'px';
el.style.top = y + 'px';
arena.appendChild(el);
chalks.push({ el, x, y, speed });
}
function loop() {
if (mgFailed || mgCleared) return;
const curW = arena.clientWidth || arenaWidth;
for (let i = 0; i < chalks.length; i++) {
const c = chalks[i];
c.y += c.speed;
if (c.y > 180) {
c.y = -35;
c.x = 20 + Math.random() * (curW - 40);
}
c.el.style.left = c.x + 'px';
c.el.style.top = c.y + 'px';
const chalkCenterX = c.x + 5;
const chalkBottomY = c.y + 30;
if (chalkBottomY >= 132 && chalkBottomY <= 168 && Math.abs(chalkCenterX - playerX) < 22) {
mgFailed = true;
return;
}
}
chalkAnimId = requestAnimationFrame(loop);
}
chalkAnimId = requestAnimationFrame(loop);
}
// 累計 30 次懲罰：跳出 5 個紅色「當」字印章
function triggerStamps() {
const layer = document.getElementById('stamp-layer');
layer.innerHTML = '';
for (let i = 0; i < 5; i++) {
const st = document.createElement('div');
st.className = 'fail-stamp';
st.innerText = '當';
st.style.left = (Math.random() * 72 + 5) + '%';
st.style.top = (Math.random() * 72 + 5) + '%';
st.onclick = function() { this.remove(); };
layer.appendChild(st);
}
}