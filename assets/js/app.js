/*!
 * 전월세·대출 갈아타기 계산소 — 화면 조작
 * 입력 → 계산 → 결과·차트·요약 이미지. 모든 값은 브라우저 안에서만 다룹니다.
 */
(function () {
  'use strict';

  var L = window.LoanLab;
  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = 'loanLab.v1';
  var DECIMAL = { 'j-rate': 1, 'dep-rate': 1, 'b-old': 1, 'b-new': 1, 'b-fee': 1, 'p-rate': 1, 'p-stress': 1 };

  var TAB = '1';
  var current = { 1: null, 2: null, 3: null };

  /* ------------------------------------------------------------
     작은 도구
     ------------------------------------------------------------ */
  function toast(msg) {
    var t = $('toast');
    if (!t) { return; }
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function digitsBefore(el) {
    var raw = el.value.slice(0, el.selectionStart || 0);
    return (raw.match(/\d/g) || []).length;
  }

  function placeCaret(el, count) {
    if (document.activeElement !== el) { return; }
    var seen = 0;
    var pos = el.value.length;
    for (var i = 0; i < el.value.length; i++) {
      if (/\d/.test(el.value[i])) {
        seen++;
        if (seen === count) { pos = i + 1; break; }
      }
    }
    try { el.setSelectionRange(pos, pos); } catch (e) { /* noop */ }
  }

  /* 금액·소수 입력 서식 */
  function bindMoneyInputs(root) {
    var list = root.querySelectorAll('input.money');
    Array.prototype.forEach.call(list, function (el) {
      el.addEventListener('input', function () {
        var decimal = DECIMAL[el.id];
        var caret = digitsBefore(el);
        var raw = el.value;
        if (decimal) {
          var cleaned = raw.replace(/[^0-9.]/g, '');
          var parts = cleaned.split('.');
          cleaned = parts[0] + (parts.length > 1 ? '.' + parts.slice(1).join('').slice(0, 2) : '');
          el.value = cleaned;
          return;
        }
        var digits = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
        el.value = digits ? L.comma(digits) : '';
        placeCaret(el, caret);
      });
      el.addEventListener('blur', function () {
        if (DECIMAL[el.id]) {
          var v = parseFloat(el.value);
          if (isFinite(v)) { el.value = String(Math.round(v * 100) / 100); }
        }
      });
    });
  }

  function readNum(id) {
    var el = $(id);
    return el ? L.num(el.value) : 0;
  }

  function readRaw(id) {
    var el = $(id);
    return el ? el.value.trim() : '';
  }

  function setVal(id, value) {
    var el = $(id);
    if (!el) { return; }
    el.value = value == null ? '' : String(value);
  }

  /* ------------------------------------------------------------
     저장
     ------------------------------------------------------------ */
  var FIELDS = ['j-deposit', 'j-share', 'j-rate', 'j-fee', 'w-deposit', 'w-rent', 'w-fee', 'dep-rate', 'years',
    'b-balance', 'b-months', 'b-old', 'b-new', 'b-fee', 'b-extra', 'b-method',
    'p-amount', 'p-rate', 'p-months', 'p-method', 'p-income', 'p-other', 'p-stress'];

  function save() {
    try {
      var data = { tab: TAB, values: {} };
      FIELDS.forEach(function (id) { data.values[id] = readRaw(id); });
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { /* 저장이 막힌 브라우저는 그냥 동작 */ }
  }

  function restore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) { return; }
      var data = JSON.parse(raw);
      if (data.values) {
        FIELDS.forEach(function (id) {
          if (data.values[id] != null) { setVal(id, data.values[id]); }
        });
      }
      if (data.tab) { TAB = data.tab; }
    } catch (e) { /* noop */ }
  }

  /* ------------------------------------------------------------
     탭
     ------------------------------------------------------------ */
  var TAB_ORDER = ['1', '2', '3'];

  function showTab(id, focus) {
    TAB = String(id);
    TAB_ORDER.forEach(function (k) {
      var tab = $('tab-' + k);
      var panel = $('panel-' + k);
      var on = k === TAB;
      tab.classList.toggle('is-on', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
      panel.hidden = !on;
    });
    if (focus) { $('tab-' + TAB).focus(); }
    render(TAB);
    save();
  }

  function bindTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('[role="tab"]'), function (tab) {
      tab.addEventListener('click', function () { showTab(tab.dataset.tab); });
      tab.addEventListener('keydown', function (e) {
        var i = TAB_ORDER.indexOf(TAB);
        if (e.key === 'ArrowRight') { e.preventDefault(); showTab(TAB_ORDER[(i + 1) % 3], true); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); showTab(TAB_ORDER[(i + 2) % 3], true); }
        else if (e.key === 'Home') { e.preventDefault(); showTab('1', true); }
        else if (e.key === 'End') { e.preventDefault(); showTab('3', true); }
      });
    });
  }

  /* ------------------------------------------------------------
     ① 전세 vs 월세
     ------------------------------------------------------------ */
  function inputs1() {
    return {
      jeonseDeposit: readNum('j-deposit'), jeonseLoanShare: readNum('j-share'),
      jeonseLoanRate: readNum('j-rate'), jeonseFee: readNum('j-fee'),
      wolseDeposit: readNum('w-deposit'), wolseRent: readNum('w-rent'), wolseFee: readNum('w-fee'),
      depositRate: readNum('dep-rate'), years: readNum('years') || L.RULES.yearsDefault
    };
  }

  function empty1(i) {
    return !i.jeonseDeposit && !i.jeonseLoanRate && !i.jeonseFee && !i.wolseDeposit && !i.wolseRent && !i.wolseFee && !i.depositRate;
  }

  function render1() {
    var i = inputs1();
    var has = !empty1(i);
    $('r1-divider').hidden = !has;
    $('r1-kv').hidden = !has;
    $('r1-chart').hidden = !has;
    $('r1-acc-wrap').hidden = !has;
    $('r1-notes').hidden = !has;
    $('r1-actions').hidden = !has;
    $('r1-preview').hidden = !has;
    if (!has) {
      current[1] = null;
      $('r1-tag').textContent = '대기 중';
      $('r1-tag').className = 'res-tag';
      $('r1-big').textContent = '금액을 넣으면 비교가 시작됩니다';
      $('r1-big').style.color = 'var(--ink-2)';
      $('r1-big').style.fontSize = '26px';
      $('r1-sub').textContent = '왼쪽에 전세와 월세 조건을 넣어 주세요.';
      return;
    }
    var r = L.jeonseWolse(i);
    current[1] = r;

    var tag = $('r1-tag');
    tag.textContent = r.winnerLabel;
    tag.className = 'res-tag' + (r.winner === 'jeonse' ? ' green' : (r.winner === 'wolse' ? ' warn' : ''));
    var big = $('r1-big');
    big.textContent = r.winner === 'same' ? '거의 같습니다' : '월 ' + L.won(r.gap);
    big.style.color = '';
    big.style.fontSize = '';
    $('r1-sub').textContent = r.winner === 'same'
      ? '두 선택의 월 주거비가 ' + L.won(r.gap) + ' 차이입니다. 어느 쪽을 골라도 비슷합니다.'
      : r.winnerLabel + ' · ' + r.years + '년이면 ' + L.won(r.gap * 12 * r.years) + ' 차이';

    var rows = [
      ['전세 월 주거비', L.won(r.jeonse.monthly), 'em'],
      ['월세 월 주거비', L.won(r.wolse.monthly), ''],
      ['월 차이', (r.diff > 0 ? '전세가 ' : (r.diff < 0 ? '월세가 ' : '같음 ')) + (r.winner === 'same' ? '' : L.won(r.gap) + ' 비쌈'), 'minor'],
      ['연 차이', L.won(r.gap * 12), 'minor'],
      ['손익분기 전세대출 금리', r.breakEvenRate == null ? '계산 안 함' : L.pct(r.breakEvenRate) + ' (지금 ' + L.pct(r.jeonse.rate) + ')', ''],
      ['전세대출 이자', L.won(r.jeonse.interest) + ' / 월', 'minor'],
      ['보증금 기회비용', '전세 ' + L.won(r.jeonse.opp) + ' · 월세 ' + L.won(r.wolse.opp), 'minor']
    ];
    $('r1-kv').innerHTML = rows.map(function (row) {
      return '<div class="kv-row ' + row[2] + '"><dt>' + esc(row[0]) + '</dt><dd class="' + (row[2] === 'em' ? 'em' : '') + '">' + esc(row[1]) + '</dd></div>';
    }).join('');

    /* 막대: 구성 요소 */
    var maxV = Math.max(r.jeonse.monthly, r.wolse.monthly, 1);
    var segsJ = [
      ['대출이자', r.jeonse.interest, 's1'],
      ['보증금 기회비용', r.jeonse.opp, 's2'],
      ['관리비', r.jeonse.fee, 's4']
    ];
    var segsW = [
      ['월세', r.wolse.rent, 's3'],
      ['보증금 기회비용', r.wolse.opp, 's2'],
      ['관리비', r.wolse.fee, 's4']
    ];
    function bar(label, segs, total) {
      var html = '<div class="bc-row"><span class="bc-label">' + esc(label) + '</span><span class="bc-track" style="width:' + Math.max(4, total / maxV * 100).toFixed(1) + '%">';
      html += segs.map(function (s) {
        var w = total > 0 ? (s[1] / total * 100) : 0;
        return '<i class="bc-seg ' + s[2] + '" style="width:' + w.toFixed(2) + '%" title="' + esc(s[0] + ' ' + L.won(s[1])) + '"></i>';
      }).join('');
      html += '</span></div><p class="bc-total">월 <b>' + esc(L.won(total)) + '</b></p>';
      return html;
    }
    $('r1-chart').innerHTML = bar('전세', segsJ, r.jeonse.monthly) + bar('월세', segsW, r.wolse.monthly) +
      '<ul class="bc-legend"><li><i class="s1"></i>대출이자</li><li><i class="s3"></i>월세</li><li><i class="s2"></i>보증금 기회비용</li><li><i class="s4"></i>관리비</li></ul>';

    /* 누적 표 */
    $('r1-acc').innerHTML = '<thead><tr><th scope="col">기간</th><th scope="col" class="num">전세 누적</th><th scope="col" class="num">월세 누적</th><th scope="col" class="num">차이</th></tr></thead><tbody>' +
      r.accum.map(function (a) {
        return '<tr' + (a.years === r.years ? ' class="hl"' : '') + '><th scope="row">' + a.years + '년</th><td class="num">' + L.won(a.jeonse) + '</td><td class="num">' + L.won(a.wolse) + '</td><td class="num">' + (a.diff === 0 ? '-' : (a.diff > 0 ? '+' : '−') + L.won(Math.abs(a.diff))) + '</td></tr>';
      }).join('') + '</tbody>';

    $('r1-notes').innerHTML = r.notes.map(function (n) {
      return '<li class="adv ' + (r.winner === 'same' ? '' : 'good') + '">' + esc(n) + '</li>';
    }).join('');

    drawCard1(r);
    save();
  }

  /* ------------------------------------------------------------
     ② 갈아타기
     ------------------------------------------------------------ */
  function inputs2() {
    var months = readNum('b-months');
    return {
      balance: readNum('b-balance'), months: months,
      oldRate: readNum('b-old'), newRate: readNum('b-new'),
      feeRate: readNum('b-fee'), extraCost: readNum('b-extra'),
      method: $('b-method').value
    };
  }

  function empty2(i) { return !i.balance && !i.oldRate && !i.newRate; }

  function hasZero(name) { return readNum(name) === 0; }

  var VERDICT = {
    good: { label: '갈아타기 유리', cls: ' green' },
    thin: { label: '이득 적음', cls: ' warn' },
    late: { label: '회수 어려움', cls: ' warn' },
    none: { label: '이득 없음', cls: ' warn' }
  };

  function render2() {
    var i = inputs2();
    var has = !empty2(i);
    ['r2-divider', 'r2-kv', 'r2-chart', 'r2-sched-wrap', 'r2-notes', 'r2-actions', 'r2-preview'].forEach(function (k) { $(k).hidden = !has; });
    if (!has) {
      current[2] = null;
      $('r2-tag').textContent = '대기 중';
      $('r2-tag').className = 'res-tag';
      $('r2-big').textContent = '잔액과 금리를 넣어 주세요';
      $('r2-big').style.color = 'var(--ink-2)';
      $('r2-big').style.fontSize = '26px';
      $('r2-sub').textContent = '수수료와 부대비용을 뺀 순이익을 계산합니다.';
      return;
    }
    var r = L.refinance(i);
    current[2] = r;

    var v = VERDICT[r.verdict];
    var tag = $('r2-tag');
    tag.textContent = v.label;
    tag.className = 'res-tag' + (r.verdict === 'good' ? ' green' : ' warn');
    var big = $('r2-big');
    big.style.color = '';
    big.style.fontSize = '';
    if (r.saving <= 0) {
      big.textContent = '이자 절감 없음';
      big.style.fontSize = '30px';
    } else {
      big.textContent = (r.netGain >= 0 ? '+' : '−') + L.won(Math.abs(r.netGain));
      big.style.color = r.netGain >= 0 ? 'var(--ok)' : 'var(--warn)';
    }
    $('r2-sub').textContent = '총이자 ' + L.won(r.saving) + ' 절감 · 비용 ' + L.won(r.cost) +
      ' · ' + (r.breakEven ? L.duration(r.breakEven) + ' 회수' : '회수 불가');

    var rows = [
      ['기존 총이자', L.won(r.old.totalInterest), 'minor'],
      ['신규 총이자', L.won(r.new.totalInterest), 'minor'],
      ['절감 이자', L.won(r.saving), ''],
      ['중도상환수수료 (' + L.pct(r.feeRate) + ')', L.won(r.fee), 'minor'],
      ['부대비용', L.won(r.extra), 'minor'],
      ['비용 합계', L.won(r.cost), ''],
      ['순이익', (r.netGain >= 0 ? '+' : '−') + L.won(Math.abs(r.netGain)), 'em'],
      ['월 상환액', L.won(r.new.payment) + ' (' + (r.monthlyDiff <= 0 ? '−' : '+') + L.won(Math.abs(r.monthlyDiff)) + ')', ''],
      ['손익분기', r.breakEven ? L.duration(r.breakEven) + ' (' + r.breakEven + '개월)' : '회수 불가', ''],
      ['남은 기간', L.duration(r.months), 'minor']
    ];
    $('r2-kv').innerHTML = rows.map(function (row) {
      return '<div class="kv-row ' + row[2] + '"><dt>' + esc(row[0]) + '</dt><dd class="' + (row[2] === 'em' ? 'em' : '') + '">' + esc(row[1]) + '</dd></div>';
    }).join('');

    drawLineChart(r);
    drawSchedule(r);
    $('r2-notes').innerHTML = r.notes.map(function (n) {
      return '<li class="adv ' + (r.verdict === 'good' ? 'good' : (r.verdict === 'none' ? 'risk' : '')) + '">' + esc(n) + '</li>';
    }).join('');

    drawCard2(r);
    save();
  }

  function drawLineChart(r) {
    var box = $('r2-chart');
    if (!r.months || r.balance <= 0) { box.innerHTML = '<p class="hint" style="margin:0">남은 기간과 잔액을 넣으면 회수 시점을 그려 줍니다.</p>'; return; }
    var oldS = L.schedule(r.method, r.balance, r.old.rate, r.months);
    var newS = L.schedule(r.method, r.balance, r.new.rate, r.months);
    var n = oldS.rows.length;
    var pts = [];
    var cum = 0;
    for (var k = 0; k < n; k++) {
      cum += oldS.rows[k].interest - newS.rows[k].interest;
      pts.push(cum);
    }
    var maxY = Math.max(cum, r.cost, 1);
    var W = 600, H = 210, padL = 52, padR = 14, padT = 16, padB = 30;
    var x = function (m) { return padL + (m / n) * (W - padL - padR); };
    var y = function (v) { return padT + (1 - v / maxY) * (H - padT - padB); };
    var line = pts.map(function (v, idx) { return (idx === 0 ? 'M' : 'L') + x(idx + 1).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' ');
    var area = line + ' L' + x(n).toFixed(1) + ' ' + y(0).toFixed(1) + ' L' + x(1).toFixed(1) + ' ' + y(0).toFixed(1) + ' Z';
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="누적 이자 절감액이 비용을 넘는 시점을 보여 주는 선 그래프">';
    for (var g = 0; g <= 2; g++) {
      var val = maxY * g / 2;
      svg += '<line class="lc-grid" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(val).toFixed(1) + '" y2="' + y(val).toFixed(1) + '"></line>';
      svg += '<text class="lc-axis" x="' + (padL - 6) + '" y="' + (y(val) + 3).toFixed(1) + '" text-anchor="end">' + esc(L.comma(val / 10000)) + '만</text>';
    }
    svg += '<path class="lc-area" d="' + area + '"></path>';
    svg += '<path class="lc-line" d="' + line + '"></path>';
    svg += '<line class="lc-cost" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(r.cost).toFixed(1) + '" y2="' + y(r.cost).toFixed(1) + '"></line>';
    svg += '<text class="lc-text" x="' + (W - padR) + '" y="' + (y(r.cost) - 5).toFixed(1) + '" text-anchor="end">비용 ' + esc(L.won(r.cost)) + '</text>';
    if (r.breakEven) {
      var bx = x(Math.min(r.breakEven, n));
      svg += '<circle class="lc-dot" cx="' + bx.toFixed(1) + '" cy="' + y(r.cost).toFixed(1) + '" r="4"></circle>';
      svg += '<text class="lc-text" x="' + Math.min(bx + 8, W - 70).toFixed(1) + '" y="' + (y(r.cost) + 16).toFixed(1) + '">' + esc(L.duration(r.breakEven)) + '</text>';
    }
    svg += '<text class="lc-axis" x="' + padL + '" y="' + (H - 8) + '">시작</text>';
    svg += '<text class="lc-axis" x="' + (W - padR) + '" y="' + (H - 8) + '" text-anchor="end">' + esc(L.duration(n)) + '</text>';
    svg += '</svg>';
    svg += '<p class="bc-mark">초록선은 매달 줄어든 이자의 누적, 점선은 수수료·부대비용입니다. 두 선이 만나는 달이 손익분기입니다.</p>';
    box.innerHTML = svg;
  }

  function drawSchedule(r) {
    var rows = r.yearly;
    if (!rows.length) { $('r2-sched').innerHTML = ''; return; }
    $('r2-sched').innerHTML = '<thead><tr><th scope="col">연차</th><th scope="col" class="num">기존 이자</th><th scope="col" class="num">신규 이자</th><th scope="col" class="num">차액</th><th scope="col" class="num">기존 잔액</th></tr></thead><tbody>' +
      rows.map(function (y) {
        return '<tr><th scope="row">' + y.year + '년</th><td class="num">' + L.won(y.oldInterest) + '</td><td class="num">' + L.won(y.newInterest) + '</td><td class="num">' + (y.diff >= 0 ? '+' : '−') + L.won(Math.abs(y.diff)) + '</td><td class="num">' + L.won(y.oldBalance) + '</td></tr>';
      }).join('') +
      '<tr class="sum-row"><th scope="row">합계</th><td class="num">' + L.won(r.old.totalInterest) + '</td><td class="num">' + L.won(r.new.totalInterest) + '</td><td class="num">+' + L.won(r.saving) + '</td><td class="num">0원</td></tr></tbody>';
  }

  /* ------------------------------------------------------------
     ③ 상환방식·DSR
     ------------------------------------------------------------ */
  function inputs3() {
    return {
      amount: readNum('p-amount'), rate: readNum('p-rate'), months: readNum('p-months') || 360,
      method: $('p-method').value, income: readNum('p-income'), otherAnnual: readNum('p-other'),
      stressRate: readNum('p-stress')
    };
  }

  function empty3(i) { return !i.amount && !i.rate; }

  function render3() {
    var i = inputs3();
    var has = !empty3(i);
    ['r3-divider', 'r3-kv', 'r3-chart', 'r3-table-wrap', 'r3-notes', 'r3-actions', 'r3-preview'].forEach(function (k) { $(k).hidden = !has; });
    if (!has) {
      current[3] = null;
      $('r3-tag').textContent = '대기 중';
      $('r3-tag').className = 'res-tag';
      $('r3-big').textContent = '조건을 넣으면 비교합니다';
      $('r3-big').style.color = 'var(--ink-2)';
      $('r3-big').style.fontSize = '26px';
      $('r3-sub').textContent = '금액·금리·기간을 넣어 주세요.';
      return;
    }
    var r = L.repay(i);
    current[3] = r;
    var m = r.main;

    var tag = $('r3-tag');
    if (m.dsr == null) {
      tag.textContent = '상환액만';
      tag.className = 'res-tag';
    } else {
      tag.textContent = m.grade.label;
      tag.className = 'res-tag' + (m.grade.id === 'ok' ? ' green' : ' warn');
    }
    var big = $('r3-big');
    big.style.color = '';
    big.style.fontSize = '';
    if (m.dsr != null) {
      big.textContent = 'DSR ' + L.pct(m.dsr);
      big.style.color = m.grade.id === 'ok' ? 'var(--ok)' : (m.grade.id === 'watch' ? 'var(--warn)' : 'var(--red-deep)');
    } else {
      big.textContent = '월 ' + L.won(m.payment);
      big.style.fontSize = '30px';
    }
    $('r3-sub').textContent = m.name + ' · 월 상환액 ' + L.won(m.payment) + ' · 총이자 ' + L.won(m.totalInterest) +
      (r.stressRate > 0 && m.dsr != null ? ' · 스트레스 DSR ' + L.pct(m.dsrStress) : '');

    var rows = [
      ['선택 방식', m.name, ''],
      ['월 상환액 (첫 달)', L.won(m.payment), 'em'],
      ['총이자', L.won(m.totalInterest), ''],
      ['1년차 원리금', L.won(m.annualService), 'minor'],
      ['기존 대출 연간 원리금', L.won(r.otherAnnual), 'minor'],
      ['간이 DSR', m.dsr == null ? '연소득 필요' : L.pct(m.dsr) + ' (' + m.grade.label + ')', ''],
      ['스트레스 DSR', m.dsrStress == null ? '-' : L.pct(m.dsrStress) + ' (+' + L.pct(r.stressRate) + ')', 'minor'],
      ['DSR 40% 기준 추가 여력', r.maxLoan > 0 ? L.won(r.maxLoan) : '여력 없음', '']
    ];
    $('r3-kv').innerHTML = rows.map(function (row) {
      return '<div class="kv-row ' + row[2] + '"><dt>' + esc(row[0]) + '</dt><dd class="' + (row[2] === 'em' ? 'em' : '') + '">' + esc(row[1]) + '</dd></div>';
    }).join('');

    /* 방식별 총이자 막대 */
    var ids = ['principal', 'even', 'bullet'];
    var maxI = Math.max(r.methods.even.totalInterest, r.methods.principal.totalInterest, r.methods.bullet.totalInterest, 1);
    var bars = ids.map(function (id) {
      var mm = r.methods[id];
      var pctW = Math.max(3, mm.totalInterest / maxI * 100);
      return '<div class="bc-row"><span class="bc-label">' + esc(mm.name) + '</span>' +
        '<span class="bc-track" style="width:' + pctW.toFixed(1) + '%"><i class="bc-seg ' + (id === 'principal' ? 's3' : (id === 'even' ? 's2' : 's1')) + '" style="width:100%" title="총이자 ' + esc(L.won(mm.totalInterest)) + '"></i></span>' +
        '</div><p class="bc-total">총이자 <b>' + esc(L.won(mm.totalInterest)) + '</b></p>';
    }).join('');
    $('r3-chart').innerHTML = bars + '<p class="bc-mark">막대 길이는 총이자 크기입니다(가장 큰 만기일시 기준). 초반 부담은 반대 순서입니다.</p>';

    $('r3-table').innerHTML = '<thead><tr><th scope="col">방식</th><th scope="col" class="num">첫 달</th><th scope="col" class="num">마지막 달</th><th scope="col" class="num">총이자</th><th scope="col" class="num">1년차 원리금</th><th scope="col" class="num">DSR</th></tr></thead><tbody>' +
      ids.map(function (id) {
        var mm = r.methods[id];
        return '<tr' + (id === r.method ? ' class="hl"' : '') + '><th scope="row">' + esc(mm.name) + '</th><td class="num">' + L.won(mm.payment) + '</td><td class="num">' + L.won(mm.last) + '</td><td class="num">' + L.won(mm.totalInterest) + '</td><td class="num">' + L.won(mm.annualService) + '</td><td class="num">' + (mm.dsr == null ? '-' : L.pct(mm.dsr)) + '</td></tr>';
      }).join('') + '</tbody>';

    $('r3-notes').innerHTML = r.notes.map(function (n) {
      return '<li class="adv ' + (m.dsr != null && m.dsr > 40 ? 'risk' : '') + '">' + esc(n) + '</li>';
    }).join('');

    drawCard3(r);
    save();
  }

  /* ------------------------------------------------------------
     결과 문구 복사
     ------------------------------------------------------------ */
  function reportOf(tab) {
    var r = current[tab];
    if (!r) { return ''; }
    if (tab === '1') { return L.reportJeonse(r); }
    if (tab === '2') { return L.reportRefinance(r); }
    return L.reportRepay(r);
  }

  function copyText(tab) {
    var txt = reportOf(tab);
    if (!txt) { toast('먼저 금액을 넣어 주세요'); return; }
    var done = function () { toast('결과를 복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt, done); });
    } else {
      fallbackCopy(txt, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('복사가 막혔습니다. 직접 선택해 주세요'); }
    document.body.removeChild(ta);
  }

  /* ------------------------------------------------------------
     요약 이미지 (1080×1350)
     ------------------------------------------------------------ */
  function canvasBase(canvas) {
    var ctx = canvas.getContext('2d');
    if (!ctx) { return null; }
    var W = canvas.width, H = canvas.height;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#fbf6ea');
    g.addColorStop(0.55, '#f7f1e3');
    g.addColorStop(1, '#f3ecdc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    /* 단청 띠 */
    var band = ['#111a2b', '#2f5d62', '#c89b3c', '#b3452f'];
    band.forEach(function (c, i) {
      ctx.fillStyle = c;
      ctx.fillRect(i * W / 4, 0, W / 4, 14);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8a6a2f';
    ctx.font = '700 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('L O A N  &  J E O N S E  L A B', 72, 84);
    return ctx;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCardFooter(ctx, W, H) {
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('참고용 시뮬레이션 · 실제 금융 조건과 다를 수 있습니다', 72, H - 96);
    ctx.fillStyle = '#8a6a2f';
    ctx.font = '700 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('ydnhayla.github.io/loan-jeonse-lab', 72, H - 52);
  }

  function cardTitle(ctx, title, sub) {
    ctx.fillStyle = '#1e2434';
    ctx.font = '800 58px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(title, 72, 190);
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(sub, 72, 240);
  }

  function cardBig(ctx, text, color) {
    ctx.fillStyle = color || '#8a3021';
    ctx.font = '800 92px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(text, 72, 372);
  }

  function cardRows(ctx, rows, startY) {
    var y = startY;
    rows.forEach(function (row) {
      ctx.fillStyle = '#6f7789';
      ctx.font = '500 28px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(row[0], 72, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = row[2] ? '#8a3021' : '#1e2434';
      ctx.font = '700 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(row[1], 1008, y);
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(30,36,52,.10)';
      ctx.beginPath();
      ctx.moveTo(72, y + 22);
      ctx.lineTo(1008, y + 22);
      ctx.stroke();
      y += 78;
    });
    return y;
  }

  function drawCard1(r) {
    var c = $('canvas-1');
    if (!c) { return; }
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    cardTitle(ctx, '전세 vs 월세', '같은 기간의 월 실질 주거비 비교');
    cardBig(ctx, r.winnerLabel, r.winner === 'jeonse' ? '#2f6b4f' : (r.winner === 'wolse' ? '#9a5b1e' : '#4d566c'));
    ctx.fillStyle = '#4d566c';
    ctx.font = '600 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(r.winner === 'same' ? '차이 ' + L.won(r.gap) : '월 ' + L.won(r.gap) + ' 차이', 72, 424);
    cardRows(ctx, [
      ['전세 월 주거비', L.won(r.jeonse.monthly), false],
      ['월세 월 주거비', L.won(r.wolse.monthly), false],
      ['손익분기 전세대출 금리', r.breakEvenRate == null ? '계산 안 함' : L.pct(r.breakEvenRate), true],
      [r.years + '년 누적 차이', L.won(r.gap * 12 * r.years), true]
    ], 520);
    ctx.fillStyle = '#1e2434';
    ctx.font = '700 26px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('전세 = 대출이자 ' + L.won(r.jeonse.interest) + ' + 기회비용 ' + L.won(r.jeonse.opp) + ' + 관리비', 72, 960);
    ctx.fillText('월세 = 월세 ' + L.won(r.wolse.rent) + ' + 기회비용 ' + L.won(r.wolse.opp) + ' + 관리비', 72, 1006);
    drawCardFooter(ctx, c.width, c.height);
  }

  function drawCostCurveMini(ctx, r, x, y, w, h) {
    var oldS = L.schedule(r.method, r.balance, r.oldRate || r.old.rate, r.months);
    var newS = L.schedule(r.method, r.balance, r.newRate || r.new.rate, r.months);
    if (!oldS.rows.length) { return; }
    var cum = 0, pts = [];
    for (var i = 0; i < oldS.rows.length; i++) {
      cum += oldS.rows[i].interest - newS.rows[i].interest;
      pts.push(cum);
    }
    var maxY = Math.max(cum, r.cost, 1);
    ctx.strokeStyle = 'rgba(30,36,52,.12)';
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w, y + h); ctx.stroke();
    ctx.strokeStyle = '#2a585c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    pts.forEach(function (v, idx) {
      var px = x + (idx + 1) / pts.length * w;
      var py = y + h - v / maxY * h;
      if (idx === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
    });
    ctx.stroke();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = '#a83f2c';
    ctx.lineWidth = 3;
    var cy = y + h - r.cost / maxY * h;
    ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
  }

  function drawCard2(r) {
    var c = $('canvas-2');
    if (!c) { return; }
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    cardTitle(ctx, '대출 갈아타기', '수수료·부대비용을 뺀 순이익');
    cardBig(ctx, (r.netGain >= 0 ? '+' : '−') + L.won(Math.abs(r.netGain)), r.netGain >= 0 ? '#2f6b4f' : '#9a5b1e');
    ctx.fillStyle = '#4d566c';
    ctx.font = '600 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('총이자 ' + L.won(r.saving) + ' 절감 · ' + (r.breakEven ? L.duration(r.breakEven) + ' 회수' : '회수 불가'), 72, 424);
    drawCostCurveMini(ctx, { method: r.method, balance: r.balance, oldRate: r.old.rate, newRate: r.new.rate, months: r.months, cost: r.cost }, 72, 470, 936, 260);
    cardRows(ctx, [
      ['기존 금리 → 신규 금리', L.pct(r.old.rate) + ' → ' + L.pct(r.new.rate), false],
      ['총이자 절감', L.won(r.saving), false],
      ['수수료 + 부대비용', L.won(r.cost), false],
      ['월 상환액 변화', (r.monthlyDiff <= 0 ? '−' : '+') + L.won(Math.abs(r.monthlyDiff)), true]
    ], 830);
    drawCardFooter(ctx, c.width, c.height);
  }

  function drawCard3(r) {
    var c = $('canvas-3');
    if (!c) { return; }
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    var m = r.main;
    cardTitle(ctx, '상환방식 · 간이 DSR', '같은 금액·금리·기간에서 방식만 바꿔 비교');
    cardBig(ctx, m.dsr == null ? '월 ' + L.won(m.payment) : 'DSR ' + L.pct(m.dsr), m.dsr == null ? '#1e2434' : (m.grade.id === 'ok' ? '#2f6b4f' : '#9a5b1e'));
    ctx.fillStyle = '#4d566c';
    ctx.font = '600 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(m.name + ' · 총이자 ' + L.won(m.totalInterest), 72, 424);
    cardRows(ctx, [
      ['원금균등 총이자', L.won(r.methods.principal.totalInterest), true],
      ['원리금균등 총이자', L.won(r.methods.even.totalInterest), false],
      ['만기일시 총이자', L.won(r.methods.bullet.totalInterest), true],
      ['DSR 40% 기준 여력', r.maxLoan > 0 ? L.won(r.maxLoan) : '여력 없음', false]
    ], 520);
    drawCardFooter(ctx, c.width, c.height);
  }

  function downloadCard(tab) {
    var r = current[tab];
    if (!r) { toast('먼저 금액을 넣어 주세요'); return; }
    var c = $('canvas-' + tab);
    var name = 'loan-jeonse-' + (tab === '1' ? 'jeonse-wolse' : (tab === '2' ? 'refinance' : 'repayment-dsr')) + '.png';
    try {
      var url = c.toDataURL('image/png');
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast('요약 이미지를 저장했습니다');
    } catch (e) {
      toast('이미지를 만들 수 없습니다');
    }
  }

  /* ------------------------------------------------------------
     예시·초기화
     ------------------------------------------------------------ */
  var DEMO = {
    1: { 'j-deposit': '300,000,000', 'j-share': '80', 'j-rate': '3.4', 'j-fee': '70,000', 'w-deposit': '30,000,000', 'w-rent': '650,000', 'w-fee': '80,000', 'dep-rate': '3.0', years: '2' },
    2: { 'b-balance': '250,000,000', 'b-months': '240', 'b-old': '4.5', 'b-new': '3.7', 'b-fee': '1.2', 'b-extra': '450,000', 'b-method': 'even' },
    3: { 'p-amount': '300,000,000', 'p-rate': '4.0', 'p-months': '360', 'p-method': 'even', 'p-income': '60,000,000', 'p-other': '0', 'p-stress': '0.75' }
  };

  function fillDemo(tab) {
    var data = DEMO[tab];
    Object.keys(data).forEach(function (id) { setVal(id, data[id]); });
    render(tab);
    toast('예시 조건을 넣었습니다. 실제 조건으로 고쳐 보세요');
  }

  function resetTab(tab) {
    var ids = { 1: ['j-deposit', 'j-share', 'j-rate', 'j-fee', 'w-deposit', 'w-rent', 'w-fee', 'dep-rate', 'years'],
      2: ['b-balance', 'b-months', 'b-old', 'b-new', 'b-fee', 'b-extra'],
      3: ['p-amount', 'p-rate', 'p-months', 'p-income', 'p-other', 'p-stress'] }[tab];
    ids.forEach(function (id) { setVal(id, ''); });
    if (tab === '2') { $('b-method').value = 'even'; }
    if (tab === '3') { $('p-method').value = 'even'; }
    render(tab);
  }

  /* ------------------------------------------------------------
     묶기
     ------------------------------------------------------------ */
  function render(tab) {
    if (tab === '1') { render1(); }
    else if (tab === '2') { render2(); }
    else { render3(); }
  }

  var timers = {};
  function schedule(tab) {
    clearTimeout(timers[tab]);
    timers[tab] = setTimeout(function () { render(tab); }, 90);
  }

  function bind() {
    bindMoneyInputs(document);
    bindTabs();

    [[1, 'form-1'], [2, 'form-2'], [3, 'form-3']].forEach(function (pair) {
      var tab = String(pair[0]);
      var form = $(pair[1]);
      if (!form) { return; }
      form.addEventListener('input', function () { schedule(tab); });
      form.addEventListener('change', function () { schedule(tab); });
      form.addEventListener('submit', function (e) { e.preventDefault(); render(tab); });
    });

    ['1', '2', '3'].forEach(function (tab) {
      $('demo-' + tab).addEventListener('click', function () { fillDemo(tab); });
      $('reset-' + tab).addEventListener('click', function () { resetTab(tab); });
      $('print-' + tab).addEventListener('click', function () { window.print(); });
      $('copy-' + tab).addEventListener('click', function () { copyText(tab); });
      $('card-' + tab).addEventListener('click', function () { downloadCard(tab); });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-months]'), function (btn) {
      btn.addEventListener('click', function () { setVal('b-months', btn.dataset.months); render2(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pmonths]'), function (btn) {
      btn.addEventListener('click', function () { setVal('p-months', btn.dataset.pmonths); render3(); });
    });
  }

  function init() {
    restore();
    bind();
    showTab(TAB);
    if (window.location.search.indexOf('errcheck=1') > -1) { window.__ready = true; }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
