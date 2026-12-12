/*!
 * 전월세·주담대 갈아타기 계산소 (Loan & Jeonse Lab) — 계산 엔진
 * ① 전세 vs 월세 손익분기 ② 대출 갈아타기 손익 ③ 상환방식·간이 DSR
 * 모든 계산은 브라우저 안에서만 실행됩니다. 서버 전송·저장 없음.
 * 직접 작성한 코드이며 외부 라이브러리를 사용하지 않습니다.
 * 금리·한도 기준은 참고용이며 실제 금융사·정책 조건과 다를 수 있습니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.LoanLab = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ============================================================
    1. 기준값
    ============================================================ */
  var RULES = {
    version: '2026-12',
    /* DSR 참고 기준(2026년 은행권 40%·2금융권 50%를 단순화한 값) */
    dsrBank: 0.40,
    dsrNonBank: 0.50,
    /* 스트레스 금리 기본 제안값(참고용, 금융사별로 다름) */
    stressDefault: 0.75,
    /* 월 주거비 차이가 이 금액 이내면 '거의 같음'으로 봅니다 */
    nearSame: 10000,
    /* 비교 기간 기본값(전월세는 2년 계약이 흔함) */
    yearsDefault: 2,
    /* 갈아타기 판정에 쓰는 이득 하한(부대비용을 빼고 이 정도는 남아야 함) */
    minGain: 100000,
    monthsYear: 12
  };

  var GRADE = {
    jeonse: { id: 'jeonse', label: '전세가 유리' },
    wolse: { id: 'wolse', label: '월세가 유리' },
    same: { id: 'same', label: '거의 같음' }
  };

  var DSR = {
    ok: { id: 'ok', label: '기준 이내', desc: '은행권 DSR 40% 안에 들어옵니다.' },
    watch: { id: 'watch', label: '2금융권 기준', desc: '은행권 40%를 넘고 2금융권 50% 안에 들어옵니다.' },
    risk: { id: 'risk', label: '기준 초과', desc: 'DSR 50%를 넘습니다. 한도·금리 조건이 나빠질 수 있습니다.' },
    none: { id: 'none', label: '산출 불가', desc: '연소득을 넣으면 DSR을 계산합니다.' }
  };

  var METHODS = [
    { id: 'even', name: '원리금균등', short: '원리금균등', desc: '매달 같은 금액을 갚습니다. 초반 부담이 낮고 총이자는 중간입니다.' },
    { id: 'principal', name: '원금균등', short: '원금균등', desc: '원금을 똑같이 나눠 갚습니다. 초반 부담이 크고 총이자는 가장 적습니다.' },
    { id: 'bullet', name: '만기일시', short: '만기일시', desc: '이자만 내다가 만기에 원금을 한 번에 갚습니다. 총이자가 가장 많습니다.' }
  ];

  /* ============================================================
    2. 숫자 도구
    ============================================================ */
  function num(v) {
    if (typeof v === 'number') { return isFinite(v) ? v : 0; }
    if (v == null) { return 0; }
    var s = String(v).replace(/[^0-9.\-]/g, '');
    var neg = s.indexOf('-') === 0;
    s = s.replace(/-/g, '');
    var n = parseFloat(s);
    if (!isFinite(n)) { return 0; }
    return neg ? -n : n;
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, num(v))); }

  function round(n) {
    if (!isFinite(n)) { return 0; }
    return Math.round(n);
  }

  function comma(n) {
    var v = round(num(n));
    var neg = v < 0;
    var s = String(Math.abs(v));
    var out = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + out;
  }

  function won(n) { return comma(n) + '원'; }

  /* 1,234,567 → 123만 4,567원 처럼 큰 금액을 읽기 쉽게 */
  function manwon(n) {
    var v = round(num(n));
    var neg = v < 0;
    v = Math.abs(v);
    var eok = Math.floor(v / 100000000);
    var man = Math.floor((v % 100000000) / 10000);
    var rest = v % 10000;
    var parts = [];
    if (eok) { parts.push(eok + '억'); }
    if (man) { parts.push(comma(man) + '만'); }
    if (rest || !parts.length) { parts.push(comma(rest)); }
    return (neg ? '-' : '') + parts.join(' ') + '원';
  }

  function pct(x, digits) {
    var d = (digits == null) ? 1 : digits;
    var v = num(x);
    if (!isFinite(v)) { return '-'; }
    return v.toFixed(d).replace(/\.0$/, '') + '%';
  }

  /* 소수 비율(0.045) → '4.5%' */
  function pctOf(x, digits) { return pct(num(x) * 100, digits); }

  function duration(months) {
    var m = round(num(months));
    if (m <= 0) { return '-'; }
    var y = Math.floor(m / 12);
    var r = m % 12;
    if (!y) { return m + '개월'; }
    if (!r) { return y + '년'; }
    return y + '년 ' + r + '개월';
  }

  function monthsOf(years) { return Math.max(1, Math.round(num(years) * 12)); }

  /* ============================================================
    3. 상환 스케줄
    ============================================================ */
  /* 월 이자율 */
  function monthlyRate(annualPct) { return Math.max(0, num(annualPct)) / 100 / 12; }

  /* 원리금균등 월 상환액 */
  function annuity(principal, annualPct, months) {
    var P = Math.max(0, num(principal));
    var n = Math.max(0, Math.round(num(months)));
    var r = monthlyRate(annualPct);
    if (!n || !P) { return 0; }
    if (r === 0) { return P / n; }
    return P * r / (1 - Math.pow(1 + r, -n));
  }

  /* 남은 기간·금리가 같을 때 원금 P를 빌릴 수 있는 금액(연금 현재가치) */
  function presentValue(payment, annualPct, months) {
    var A = Math.max(0, num(payment));
    var n = Math.max(0, Math.round(num(months)));
    var r = monthlyRate(annualPct);
    if (!n) { return 0; }
    if (r === 0) { return A * n; }
    return A * (1 - Math.pow(1 + r, -n)) / r;
  }

  function schedule(method, principal, annualPct, months) {
    var m = method === 'principal' || method === 'bullet' ? method : 'even';
    var P = Math.max(0, num(principal));
    var n = Math.max(0, Math.round(num(months)));
    var r = monthlyRate(annualPct);
    var rows = [];
    var totalInterest = 0;
    var totalPay = 0;
    if (!n || !P) {
      return { method: m, principal: P, months: n, rate: num(annualPct), payment: 0, first: 0, last: 0, totalInterest: 0, totalPay: 0, rows: rows };
    }
    var fixed = (m === 'even') ? annuity(P, annualPct, n) : (m === 'principal' ? P / n : 0);
    var bal = P;
    for (var i = 1; i <= n; i++) {
      var interest = bal * r;
      var principalPart;
      if (m === 'principal') { principalPart = P / n; }
      else if (m === 'bullet') { principalPart = 0; }
      else { principalPart = fixed - interest; }
      if (i === n) { principalPart = bal; }
      if (principalPart < 0) { principalPart = 0; }
      var pay = principalPart + interest;
      bal = Math.max(0, bal - principalPart);
      totalInterest += interest;
      totalPay += pay;
      rows.push({ m: i, pay: pay, interest: interest, principal: principalPart, balance: bal });
    }
    var first = rows.length ? rows[0].pay : 0;
    var last = rows.length ? rows[rows.length - 1].pay : 0;
    return {
      method: m, principal: P, months: n, rate: num(annualPct),
      payment: m === 'even' ? fixed : first,
      first: first, last: last,
      totalInterest: totalInterest, totalPay: totalPay, rows: rows
    };
  }

  /* 1년차 연간 원리금 상환액 (DSR 산정에 쓰는 간이 값)
     - 원리금균등·원금균등: 1~12회차 납입액 합계(12개월이 안 되면 12개월로 환산)
     - 만기일시: 1년 이자 + 원금을 만기로 나눈 연 원금상환액 */
  function annualService(s) {
    if (!s || !s.rows.length) { return 0; }
    if (s.method === 'bullet') {
      var yearlyPrincipal = s.principal / (s.months / 12);
      return s.rows[0].interest * 12 + yearlyPrincipal;
    }
    var sum = 0;
    var k = Math.min(12, s.rows.length);
    for (var i = 0; i < k; i++) { sum += s.rows[i].pay; }
    if (k < 12) { sum = sum * 12 / k; }
    return sum;
  }

  /* 연 단위 요약 */
  function yearly(rows, months) {
    var out = [];
    var n = Math.min(Math.max(0, round(num(months))), rows.length);
    for (var start = 0; start < n; start += 12) {
      var end = Math.min(n, start + 12);
      var interest = 0, principal = 0, pay = 0;
      for (var i = start; i < end; i++) {
        interest += rows[i].interest;
        principal += rows[i].principal;
        pay += rows[i].pay;
      }
      out.push({
        year: Math.floor(start / 12) + 1,
        interest: interest, principal: principal, pay: pay,
        balance: rows[end - 1].balance
      });
    }
    return out;
  }

  /* ============================================================
    4. ① 전세 vs 월세
    ============================================================ */
  function jeonseWolse(input) {
    var g = input || {};
    var deposit = Math.max(0, num(g.jeonseDeposit));
    var share = clamp(g.jeonseLoanShare, 0, 100);
    var jRate = Math.max(0, num(g.jeonseLoanRate));
    var jFee = Math.max(0, num(g.jeonseFee));
    var wDeposit = Math.max(0, num(g.wolseDeposit));
    var wRent = Math.max(0, num(g.wolseRent));
    var wFee = Math.max(0, num(g.wolseFee));
    var depRate = Math.max(0, num(g.depositRate));
    var years = clamp(g.years == null ? RULES.yearsDefault : g.years, 1, 30);

    var loan = deposit * share / 100;
    var equity = deposit - loan;
    var jInterest = loan * monthlyRate(jRate);
    var jOpp = equity * monthlyRate(depRate);
    var jMonthly = jInterest + jOpp + jFee;
    var wOpp = wDeposit * monthlyRate(depRate);
    var wMonthly = wRent + wFee + wOpp;

    var diff = jMonthly - wMonthly; /* + 면 전세가 더 비쌈 */
    var winner = Math.abs(diff) <= RULES.nearSame ? 'same' : (diff > 0 ? 'wolse' : 'jeonse');
    var gap = Math.abs(diff);

    /* 손익분기 전세자금대출 금리: 전세 주거비 = 월세 주거비가 되는 금리 */
    var breakEvenRate = null;
    if (loan > 0) {
      breakEvenRate = ((wMonthly - jOpp - jFee) * 12 / loan) * 100;
      /* 주거비 구조상 전세대출 금리와 무관하게 한쪽이 유리한 경우 */
      if (breakEvenRate < 0) { breakEvenRate = 0; }
    }

    var horizon = [1, 2, 4];
    if (horizon.indexOf(Math.round(years)) === -1) { horizon.push(Math.round(years)); horizon.sort(function (a, b) { return a - b; }); }
    var accum = horizon.map(function (y) {
      return { years: y, jeonse: jMonthly * 12 * y, wolse: wMonthly * 12 * y, diff: diff * 12 * y };
    });

    var notes = [];
    if (winner === 'same') {
      notes.push('월 주거비 차이가 ' + won(RULES.nearSame) + ' 이내입니다. 금리·관리비가 조금만 움직여도 유불리가 바뀝니다.');
    } else if (winner === 'jeonse') {
      notes.push('지금 조건에서는 전세가 월 ' + won(gap) + ' 저렴합니다. 다만 보증금을 묶어 두는 기회비용과 대출 만기·금리 변동을 함께 보세요.');
    } else {
      notes.push('지금 조건에서는 월세가 월 ' + won(gap) + ' 저렴합니다. 전세대출 금리가 내려가면 계산이 달라집니다.');
    }
    if (loan > 0 && breakEvenRate != null) {
      if (breakEvenRate <= 0) {
        notes.push('월세 쪽 주거비가 이미 낮아, 전세대출 금리가 0%여도 전세가 유리해지지 않습니다.');
      } else if (breakEvenRate > 15) {
        notes.push('전세대출 금리가 ' + pct(breakEvenRate) + '를 넘어야 월세가 유리해집니다. 사실상 전세가 유리한 구조입니다.');
      } else {
        notes.push('전세대출 금리가 ' + pct(breakEvenRate) + '보다 낮으면 전세, 높으면 월세가 유리합니다. 지금 입력한 금리는 ' + pct(jRate) + '입니다.');
      }
    }
    if (share >= 100) {
      notes.push('전세대출 비중이 100%입니다. 실제로는 보증금 일부를 자기자본으로 넣는 경우가 많아, 자기자본만큼은 예금금리 기회비용으로 잡힙니다.');
    }
    if (depRate === 0) {
      notes.push('기회비용 예금금리가 0%입니다. 보증금을 묶어 두는 비용이 빠져 두 선택 모두 실제보다 싸게 보입니다.');
    }

    return {
      loan: loan, equity: equity,
      jeonse: { deposit: deposit, share: share, rate: jRate, interest: jInterest, opp: jOpp, fee: jFee, monthly: jMonthly, yearly: jMonthly * 12 },
      wolse: { deposit: wDeposit, rent: wRent, fee: wFee, opp: wOpp, monthly: wMonthly, yearly: wMonthly * 12 },
      diff: diff, gap: gap, winner: winner, winnerLabel: GRADE[winner].label,
      breakEvenRate: breakEvenRate,
      years: Math.round(years), accum: accum,
      notes: notes
    };
  }

  /* ============================================================
    5. ② 대출 갈아타기
    ============================================================ */
  function refinance(input) {
    var g = input || {};
    var balance = Math.max(0, num(g.balance));
    var months = clamp(g.months, 0, 600);
    var oldRate = Math.max(0, num(g.oldRate));
    var newRate = Math.max(0, num(g.newRate));
    var feeRate = clamp(g.feeRate, 0, 10);
    var extra = Math.max(0, num(g.extraCost));
    var method = g.method === 'principal' ? 'principal' : 'even';

    var oldS = schedule(method, balance, oldRate, months);
    var newS = schedule(method, balance, newRate, months);

    var fee = balance * feeRate / 100;
    var cost = fee + extra;
    var saving = oldS.totalInterest - newS.totalInterest;
    var netGain = saving - cost;

    /* 손익분기: 매달 줄어든 이자를 쌓아 비용을 넘는 달 */
    var breakEven = null;
    var cum = 0;
    var n = Math.min(oldS.rows.length, newS.rows.length);
    for (var i = 0; i < n; i++) {
      cum += (oldS.rows[i].interest - newS.rows[i].interest);
      if (cum >= cost) { breakEven = i + 1; break; }
    }
    if (cost === 0 && saving > 0) { breakEven = 1; }

    var monthlyDiff = newS.first - oldS.first;
    var verdict;
    if (saving <= 0) { verdict = 'none'; }
    else if (netGain < RULES.minGain) { verdict = 'thin'; }
    else if (breakEven == null || breakEven > months) { verdict = 'late'; }
    else { verdict = 'good'; }

    var yearlyRows = yearly(oldS.rows, months).map(function (o, idx) {
      var nw = yearly(newS.rows, months)[idx] || { interest: 0, principal: 0, pay: 0, balance: 0 };
      return {
        year: o.year, oldInterest: o.interest, newInterest: nw.interest,
        diff: o.interest - nw.interest, oldBalance: o.balance, newBalance: nw.balance
      };
    });

    var notes = [];
    if (saving <= 0) {
      notes.push('신규 금리가 기존보다 낮지 않아 이자 절감이 없습니다. 금리만 보면 갈아탈 이유가 없습니다.');
    } else if (netGain < RULES.minGain) {
      notes.push('이자 절감은 ' + won(saving) + '이지만 수수료·부대비용 ' + won(cost) + '을 빼면 ' + won(netGain) + '만 남습니다. 서류·시간을 견주어 결정하세요.');
    } else if (breakEven == null || breakEven > months) {
      notes.push('이자 절감액은 ' + won(saving) + '이지만 손익분기가 남은 기간을 넘습니다. 지금 갈아타면 만기까지 갚아도 비용을 회수하지 못합니다.');
    } else {
      notes.push('부대비용을 빼고 ' + won(netGain) + '이 남습니다. ' + duration(breakEven) + ' 뒤부터 이득입니다.');
    }
    if (breakEven != null && breakEven > months) {
      notes.push('손익분기(' + duration(breakEven) + ')가 남은 기간(' + duration(months) + ')보다 길어, 만기까지 갚아도 비용을 회수하지 못합니다.');
    }
    if (feeRate > 0 && balance > 0) {
      notes.push('중도상환수수료는 잔액의 ' + pct(feeRate) + '로 잡았습니다. 실제로는 3년 이내 상환 시 부과되고 경과 기간에 따라 면제 폭이 달라집니다 — 금융사에 정확한 금액을 확인하세요.');
    }
    if (months === 0) {
      notes.push('남은 기간이 0개월이면 비교할 스케줄이 없습니다. 남은 기간을 넣어 주세요.');
    }

    return {
      method: method, months: months, balance: balance,
      old: { rate: oldRate, payment: oldS.first, last: oldS.last, totalInterest: oldS.totalInterest, totalPay: oldS.totalPay },
      new: { rate: newRate, payment: newS.first, last: newS.last, totalInterest: newS.totalInterest, totalPay: newS.totalPay },
      fee: fee, feeRate: feeRate, extra: extra, cost: cost,
      saving: saving, netGain: netGain, breakEven: breakEven,
      monthlyDiff: monthlyDiff, savingRate: oldS.totalInterest > 0 ? saving / oldS.totalInterest : 0,
      verdict: verdict, yearly: yearlyRows, notes: notes
    };
  }

  /* ============================================================
    6. ③ 상환방식·간이 DSR
    ============================================================ */
  function dsrGrade(dsr) {
    if (dsr == null || !isFinite(dsr)) { return DSR.none; }
    if (dsr <= RULES.dsrBank * 100) { return DSR.ok; }
    if (dsr <= RULES.dsrNonBank * 100) { return DSR.watch; }
    return DSR.risk;
  }

  function repay(input) {
    var g = input || {};
    var amount = Math.max(0, num(g.amount));
    var rate = Math.max(0, num(g.rate));
    var months = clamp(g.months, 1, 600);
    var income = Math.max(0, num(g.income));
    var other = Math.max(0, num(g.otherAnnual));
    var stress = clamp(g.stressRate, 0, 10);
    var method = g.method === 'principal' ? 'principal' : (g.method === 'bullet' ? 'bullet' : 'even');

    var methods = {};
    METHODS.forEach(function (m) {
      var s = schedule(m.id, amount, rate, months);
      var sStress = schedule(m.id, amount, rate + stress, months);
      var annual = annualService(s);
      var annualStress = annualService(sStress);
      var dsr = income > 0 ? (annual + other) / income * 100 : null;
      var dsrStress = income > 0 ? (annualStress + other) / income * 100 : null;
      methods[m.id] = {
        id: m.id, name: m.name, desc: m.desc,
        payment: s.first, last: s.last, totalInterest: s.totalInterest, totalPay: s.totalPay,
        annualService: annual, dsr: dsr, dsrStress: dsrStress,
        grade: dsrGrade(dsr), gradeStress: dsrGrade(dsrStress)
      };
    });

    var headroom = income * RULES.dsrBank - other;
    var maxLoan = headroom > 0 ? presentValue(headroom / 12, rate, months) : 0;
    var maxLoanStress = 0;
    if (headroom > 0) { maxLoanStress = presentValue(headroom / 12, rate + stress, months); }

    var main = methods[method];
    var notes = [];
    if (main.totalInterest > 0) {
      notes.push('같은 조건에서 총이자는 원금균등 ' + won(methods.principal.totalInterest) + ', 원리금균등 ' + won(methods.even.totalInterest) + ', 만기일시 ' + won(methods.bullet.totalInterest) + ' 순입니다.');
      notes.push('첫 달 부담은 원금균등 ' + won(methods.principal.payment) + ', 원리금균등 ' + won(methods.even.payment) + ', 만기일시 ' + won(methods.bullet.payment) + '입니다. 총이자를 아끼려면 초반을 버틸 수 있어야 합니다.');
    }
    if (income === 0) {
      notes.push('연소득을 넣으면 DSR과 DSR 40% 기준 대출 여력을 함께 계산합니다. 지금은 상환액만 보여 줍니다.');
    } else if (main.dsr != null && main.dsr > RULES.dsrNonBank * 100) {
      notes.push('이 대출만으로 DSR가 ' + pct(main.dsr) + '입니다. 기존 대출이 있다면 한도가 더 줄어듭니다.');
    }
    if (stress > 0 && income > 0) {
      notes.push('스트레스 금리 ' + pct(stress) + '를 더한 DSR도 함께 표시했습니다. 은행 심사는 이쪽에 가깝습니다.');
    }

    return {
      amount: amount, rate: rate, months: months, income: income, otherAnnual: other, stressRate: stress,
      method: method, methods: methods, main: main,
      headroom: headroom > 0 ? headroom : 0,
      maxLoan: maxLoan, maxLoanStress: maxLoanStress,
      annualService: main.annualService,
      notes: notes
    };
  }

  /* ============================================================
    7. 결과 문구
    ============================================================ */
  function reportJeonse(r) {
    if (!r) { return ''; }
    var lines = [];
    lines.push('[전세 vs 월세] ' + r.winnerLabel + ' (월 ' + won(r.gap) + ' 차이)');
    lines.push('전세 월 주거비 ' + won(r.jeonse.monthly) + ' = 대출이자 ' + won(r.jeonse.interest) + ' + 보증금 기회비용 ' + won(r.jeonse.opp) + ' + 관리비 ' + won(r.jeonse.fee));
    lines.push('월세 월 주거비 ' + won(r.wolse.monthly) + ' = 월세 ' + won(r.wolse.rent) + ' + 관리비 ' + won(r.wolse.fee) + ' + 보증금 기회비용 ' + won(r.wolse.opp));
    if (r.breakEvenRate != null) { lines.push('손익분기 전세대출 금리 ' + pct(r.breakEvenRate)); }
    var acc = r.accum.filter(function (a) { return a.years === r.years; })[0] || r.accum[0];
    if (acc) { lines.push(r.years + '년 누적 차이 ' + won(Math.abs(acc.diff)) + ' (' + r.winnerLabel + ')'); }
    lines.push('— 전월세·대출 갈아타기 계산소');
    return lines.join('\n');
  }

  function reportRefinance(r) {
    if (!r) { return ''; }
    var lines = [];
    lines.push('[대출 갈아타기] ' + (r.netGain > 0 ? '순이익 ' + won(r.netGain) : '이득 없음'));
    lines.push('총 이자 ' + won(r.old.totalInterest) + ' → ' + won(r.new.totalInterest) + ' (절감 ' + won(r.saving) + ')');
    lines.push('수수료 ' + won(r.fee) + ' + 부대비용 ' + won(r.extra) + ' = ' + won(r.cost));
    lines.push('월 상환액 ' + won(r.old.payment) + ' → ' + won(r.new.payment) + ' (' + (r.monthlyDiff <= 0 ? '월 ' + won(-r.monthlyDiff) + ' 감소' : '월 ' + won(r.monthlyDiff) + ' 증가') + ')');
    lines.push('손익분기 ' + (r.breakEven ? duration(r.breakEven) : '회수 불가'));
    lines.push('— 전월세·대출 갈아타기 계산소');
    return lines.join('\n');
  }

  function reportRepay(r) {
    if (!r) { return ''; }
    var m = r.main;
    var lines = [];
    lines.push('[상환방식·DSR] ' + m.name);
    lines.push('월 상환액 ' + won(m.payment) + ' · 총이자 ' + won(m.totalInterest));
    if (m.dsr != null) {
      lines.push('간이 DSR ' + pct(m.dsr) + ' (' + m.grade.label + ')' + (r.stressRate > 0 ? ' · 스트레스 ' + pct(m.dsrStress) : ''));
    }
    lines.push('원금균등 총이자 ' + won(r.methods.principal.totalInterest) + ' · 원리금균등 ' + won(r.methods.even.totalInterest) + ' · 만기일시 ' + won(r.methods.bullet.totalInterest));
    if (r.maxLoan > 0) { lines.push('DSR 40% 기준 추가 대출 여력 약 ' + won(r.maxLoan)); }
    lines.push('— 전월세·대출 갈아타기 계산소');
    return lines.join('\n');
  }

  return {
    RULES: RULES,
    GRADE: GRADE,
    DSR: DSR,
    METHODS: METHODS,
    num: num,
    clamp: clamp,
    round: round,
    comma: comma,
    won: won,
    manwon: manwon,
    pct: pct,
    pctOf: pctOf,
    duration: duration,
    monthsOf: monthsOf,
    monthlyRate: monthlyRate,
    annuity: annuity,
    presentValue: presentValue,
    schedule: schedule,
    annualService: annualService,
    yearly: yearly,
    jeonseWolse: jeonseWolse,
    refinance: refinance,
    repay: repay,
    dsrGrade: dsrGrade,
    reportJeonse: reportJeonse,
    reportRefinance: reportRefinance,
    reportRepay: reportRepay
  };
});
