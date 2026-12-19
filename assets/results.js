/* Collects each attempt into 3ly's Google Sheet via the Apps Script web app. */
(function () {
  var ENDPOINT = window.SCI_RESULTS_ENDPOINT || '';
  var NAME_KEY = 'sci-eq-name';
  var ATTEMPT_KEY = 'sci-eq-attempt';
  var QUEUE_KEY = 'sci-eq-queue';

  function toLatin(s) {
    return String(s || '').replace(/[\u0660-\u0669]/g, function (d) {
      return String(d.charCodeAt(0) - 0x0660);
    }).replace(/\u066B/g, '.');
  }

  function attemptId() {
    var id = localStorage.getItem(ATTEMPT_KEY);
    if (!id) {
      id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem(ATTEMPT_KEY, id);
    }
    return id;
  }

  function loadQueue() {
    try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveQueue(q) {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-30))); } catch (e) {}
  }

  function send(payload) {
    if (!ENDPOINT) return Promise.reject(new Error('no endpoint'));
    return fetch(ENDPOINT, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
  }

  function flush() {
    var q = loadQueue();
    if (!q.length) return;
    var rest = [];
    q.forEach(function (p) {
      send(p).catch(function () { rest.push(p); });
    });
    saveQueue(rest);
  }

  function buildBar() {
    var bar = document.createElement('div');
    bar.id = 'sci-results-bar';
    bar.setAttribute('dir', 'rtl');
    bar.style.cssText = 'max-width:760px;margin:16px auto 0;padding:12px 16px;border:1px solid #e2e4e9;border-radius:16px;background:#fff;font-family:inherit;box-sizing:border-box;';
    bar.innerHTML =
      '<label for="sci-name" style="display:block;font-size:15px;font-weight:700;margin:0 0 6px;color:#1f2430;">اسمك</label>' +
      '<input id="sci-name" type="text" autocomplete="name" placeholder="اكتب اسمك هنا" ' +
      'style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #cfd3db;border-radius:10px;font-size:16px;font-family:inherit;background:#fff;color:#1f2430;" />' +
      '<p id="sci-name-hint" style="margin:6px 0 0;font-size:13px;color:#6b7280;">اكتب اسمك قبل ما تصحّح، عشان نتابع نتيجتك.</p>';
    document.body.insertBefore(bar, document.body.firstChild);
    var input = bar.querySelector('#sci-name');
    input.value = localStorage.getItem(NAME_KEY) || '';
    input.addEventListener('input', function () {
      localStorage.setItem(NAME_KEY, input.value.trim());
    });
    return bar;
  }

  function parseScore() {
    var main = document.querySelector('.sci-score-main');
    var sub = document.querySelector('.sci-score-sub');
    if (!main) return null;
    var parts = toLatin(main.textContent).match(/(\d+)\s*\/\s*(\d+)/);
    var out = { correct: 0, total: 0, percent: 0, equations: 0, scoreText: toLatin(main.textContent).trim() };
    if (parts) { out.correct = +parts[1]; out.total = +parts[2]; }
    if (sub) {
      var t = toLatin(sub.textContent);
      var pc = t.match(/(\d+)\s*٪|(\d+)\s*%/);
      if (pc) out.percent = +(pc[1] || pc[2]);
      var eq = t.match(/(\d+)\s*من\s*(\d+)/);
      if (eq) out.equations = +eq[1];
      out.summaryText = t.trim();
    }
    return out;
  }

  var pending = false;

  function submitIfReady() {
    var score = parseScore();
    if (!score) return;
    var name = (localStorage.getItem(NAME_KEY) || '').trim();
    var hint = document.getElementById('sci-name-hint');
    if (!name) {
      if (hint) { hint.textContent = 'محتاجين اسمك عشان نسجّل النتيجة. اكتبه فوق واضغط «صحّح الورقة» تاني.'; hint.style.color = '#b42318'; }
      var input = document.getElementById('sci-name');
      if (input) input.focus();
      return;
    }
    var payload = {
      name: name,
      correct: score.correct,
      total: score.total,
      percent: score.percent,
      equations: score.equations,
      scoreText: score.scoreText,
      attemptId: attemptId(),
      page: location.href
    };
    if (hint) { hint.textContent = 'بنرسل نتيجتك…'; hint.style.color = '#6b7280'; }
    send(payload).then(function () {
      if (hint) { hint.textContent = 'تم إرسال نتيجتك.'; hint.style.color = '#047857'; }
    }).catch(function () {
      var q = loadQueue(); q.push(payload); saveQueue(q);
      if (hint) { hint.textContent = 'مقدرناش نرسل النتيجة دلوقتي، هنحاول تاني لما الصفحة تفتح.'; hint.style.color = '#b42318'; }
    });
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.sci-btn-primary') : null;
    if (!btn) return;
    pending = true;
    setTimeout(function () { if (pending) { pending = false; submitIfReady(); } }, 400);
  }, true);

  var obs = new MutationObserver(function () {
    if (!pending) return;
    if (document.querySelector('.sci-score-main')) { pending = false; submitIfReady(); }
  });

  function start() {
    buildBar();
    obs.observe(document.body, { childList: true, subtree: true });
    flush();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
