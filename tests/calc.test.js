/* 전월세·주거비·대출 갈아타기 계산소 — 엔진 테스트
   python3 tests/run.py 로 실행합니다(quickjs). 기대값은 별도 구현(파이썬 Decimal)으로 교차 확인했습니다. */
var C = require('../assets/js/calc.js');

function near(a, b, tol) {
  return Math.abs(a - b) <= (tol == null ? 0.5 : tol);
}

/* ---------- 숫자 도구 ---------- */
t('num: 쉼표·원 문자를 걷어낸다', function () {
  assert.strictEqual(C.num('1,234,000원'), 1234000);
  assert.strictEqual(C.num(' 250,000,000 '), 250000000);
  assert.strictEqual(C.num(''), 0);
  assert.strictEqual(C.num(null), 0);
  assert.strictEqual(C.num('abc'), 0);
  assert.strictEqual(C.num(12.5), 12.5);
});

t('num: 음수 부호를 살린다', function () {
  assert.strictEqual(C.num('-3,400'), -3400);
});

t('clamp: 범위를 넘지 않는다', function () {
  assert.strictEqual(C.clamp(-5, 0, 100), 0);
  assert.strictEqual(C.clamp(120, 0, 100), 100);
  assert.strictEqual(C.clamp('40', 0, 100), 40);
});

t('comma: 세 자리마다 끊는다', function () {
  assert.strictEqual(C.comma(0), '0');
  assert.strictEqual(C.comma(1234), '1,234');
  assert.strictEqual(C.comma(-1234567), '-1,234,567');
  assert.strictEqual(C.comma(250000000.4), '250,000,000');
});

t('won/manwon: 금액 표기', function () {
  assert.strictEqual(C.won(900000), '900,000원');
  assert.strictEqual(C.manwon(250000000), '2억 5,000만원');
  assert.strictEqual(C.manwon(5000), '5,000원');
  assert.strictEqual(C.manwon(123456), '12만 3,456원');
});

t('pct/duration: 비율과 기간', function () {
  assert.strictEqual(C.pct(2.925), '2.9%');
  assert.strictEqual(C.pct(28.64), '28.6%');
  assert.strictEqual(C.pctOf(0.045), '4.5%');
  assert.strictEqual(C.duration(0), '-');
  assert.strictEqual(C.duration(12), '1년');
  assert.strictEqual(C.duration(21), '1년 9개월');
  assert.strictEqual(C.duration(240), '20년');
});

/* ---------- 연금 ---------- */
t('annuity: 원리금균등 월 상환액 (2.5억·4.5%·20년)', function () {
  assert.ok(near(C.annuity(250000000, 4.5, 240), 1581623.44, 1), C.annuity(250000000, 4.5, 240));
});

t('annuity: 원리금균등 월 상환액 (2.5억·3.7%·20년)', function () {
  assert.ok(near(C.annuity(250000000, 3.7, 240), 1475723.71, 1), C.annuity(250000000, 3.7, 240));
});

t('annuity: 0%는 원금을 기간으로 나눈다', function () {
  assert.ok(near(C.annuity(1200000, 0, 12), 100000, 0.01));
});

t('annuity: 원금이나 기간이 0이면 0', function () {
  assert.strictEqual(C.annuity(0, 5, 12), 0);
  assert.strictEqual(C.annuity(1000000, 5, 0), 0);
});

t('presentValue: annuity의 역함수', function () {
  var pay = C.annuity(300000000, 4, 360);
  assert.ok(near(C.presentValue(pay, 4, 360), 300000000, 1), C.presentValue(pay, 4, 360));
  assert.strictEqual(C.presentValue(1000000, 4, 0), 0);
  assert.ok(near(C.presentValue(1000000, 0, 12), 12000000, 1));
});

t('presentValue: DSR 40% 여력으로 빌릴 수 있는 금액', function () {
  var p = C.presentValue(2000000, 4, 360);
  assert.ok(near(p, 418922480.91, 2), p);
});

/* ---------- 스케줄 ---------- */
t('schedule(원리금균등): 납입 합계와 이자 합계가 맞는다', function () {
  var s = C.schedule('even', 100000000, 5, 120);
  var paySum = 0, intSum = 0;
  s.rows.forEach(function (r) { paySum += r.pay; intSum += r.interest; });
  assert.ok(near(paySum, s.totalPay, 0.01));
  assert.ok(near(intSum, s.totalInterest, 0.01));
  assert.ok(near(s.totalPay - s.totalInterest, 100000000, 0.01));
});

t('schedule(원리금균등): 마지막 잔액은 0, 납입액은 일정', function () {
  var s = C.schedule('even', 250000000, 4.5, 240);
  assert.ok(near(s.rows[239].balance, 0, 0.01));
  assert.ok(near(s.rows[0].pay, s.rows[238].pay, 1));
  assert.strictEqual(s.rows.length, 240);
});

t('schedule(원금균등): 총이자 = P·r·(n+1)/2', function () {
  var s = C.schedule('principal', 300000000, 4, 360);
  assert.ok(near(s.totalInterest, 180500000, 1), s.totalInterest);
  assert.ok(near(s.rows[359].balance, 0, 0.01));
  assert.ok(near(s.rows[359].principal, 300000000 / 360, 0.01));
});

t('schedule(만기일시): 총이자 = P·r·n, 마지막에 원금', function () {
  var s = C.schedule('bullet', 300000000, 4, 360);
  assert.ok(near(s.totalInterest, 360000000, 1), s.totalInterest);
  assert.ok(near(s.rows[0].pay, 1000000, 1), s.rows[0].pay);
  assert.ok(near(s.rows[359].pay, 301000000, 1), s.rows[359].pay);
});

t('schedule: 1개월이면 원금+이자 한 번', function () {
  var s = C.schedule('even', 1000000, 12, 1);
  assert.strictEqual(s.rows.length, 1);
  assert.ok(near(s.totalPay, 1010000, 1));
});

t('schedule: 원금 0이면 빈 스케줄', function () {
  var s = C.schedule('even', 0, 5, 12);
  assert.strictEqual(s.rows.length, 0);
  assert.strictEqual(s.totalInterest, 0);
});

t('schedule: 기간 0이면 빈 스케줄', function () {
  var s = C.schedule('even', 1000000, 5, 0);
  assert.strictEqual(s.rows.length, 0);
});

t('schedule: 0%면 이자가 0', function () {
  var s = C.schedule('even', 1200000, 0, 12);
  assert.ok(near(s.totalInterest, 0, 0.01));
  assert.ok(near(s.totalPay, 1200000, 0.01));
});

t('annualService(원리금균등): 1년차 납입 12회', function () {
  var s = C.schedule('even', 300000000, 4, 360);
  assert.ok(near(C.annualService(s), s.rows[0].pay * 12, 2), C.annualService(s));
});

t('annualService(원금균등): 1년차 원리금 합계', function () {
  var s = C.schedule('principal', 300000000, 4, 360);
  assert.ok(near(C.annualService(s), 21816666.67, 2), C.annualService(s));
});

t('annualService(만기일시): 이자 12개월 + 연 원금상환액', function () {
  var s = C.schedule('bullet', 300000000, 4, 360);
  assert.ok(near(C.annualService(s), 22000000, 2), C.annualService(s));
});

t('annualService: 빈 스케줄은 0', function () {
  assert.strictEqual(C.annualService({ rows: [] }), 0);
});

t('yearly: 20년 스케줄은 20행', function () {
  var s = C.schedule('even', 250000000, 4.5, 240);
  var y = C.yearly(s.rows, 240);
  assert.strictEqual(y.length, 20);
  assert.ok(near(y[0].interest, 11088569.78, 2), y[0].interest);
  assert.ok(near(y[19].interest, 454641.42, 1), y[19].interest);
});

t('yearly: 연 이자 합계 = 총이자', function () {
  var s = C.schedule('even', 120000000, 3.9, 180);
  var sum = C.yearly(s.rows, 180).reduce(function (a, r) { return a + r.interest; }, 0);
  assert.ok(near(sum, s.totalInterest, 0.01));
});

t('yearly: 12로 나누어떨어지지 않아도 마지막 해를 만든다', function () {
  var s = C.schedule('even', 50000000, 4, 30);
  var y = C.yearly(s.rows, 30);
  assert.strictEqual(y.length, 3);
  assert.strictEqual(y[2].year, 3);
});

/* ---------- ① 전세 vs 월세 ---------- */
var J = {
  jeonseDeposit: 300000000, jeonseLoanShare: 80, jeonseLoanRate: 3.4, jeonseFee: 70000,
  wolseDeposit: 30000000, wolseRent: 650000, wolseFee: 80000,
  depositRate: 3.0, years: 2
};

t('전월세: 예시 조건의 월 주거비', function () {
  var r = C.jeonseWolse(J);
  assert.ok(near(r.jeonse.monthly, 900000, 1), r.jeonse.monthly);
  assert.ok(near(r.wolse.monthly, 805000, 1), r.wolse.monthly);
  assert.ok(near(r.jeonse.interest, 680000, 1), r.jeonse.interest);
  assert.ok(near(r.jeonse.opp, 150000, 1), r.jeonse.opp);
  assert.ok(near(r.wolse.opp, 75000, 1), r.wolse.opp);
});

t('전월세: 전세대출금과 자기자본을 나눈다', function () {
  var r = C.jeonseWolse(J);
  assert.ok(near(r.loan, 240000000, 1));
  assert.ok(near(r.equity, 60000000, 1));
});

t('전월세: 예시는 월세가 유리(월 9.5만원 차이)', function () {
  var r = C.jeonseWolse(J);
  assert.strictEqual(r.winner, 'wolse');
  assert.ok(near(r.diff, 95000, 1), r.diff);
  assert.ok(near(r.gap, 95000, 1));
});

t('전월세: 손익분기 전세대출 금리 2.925%', function () {
  var r = C.jeonseWolse(J);
  assert.ok(near(r.breakEvenRate, 2.925, 0.01), r.breakEvenRate);
});

t('전월세: 손익분기 금리를 넣으면 두 주거비가 같아진다', function () {
  var r = C.jeonseWolse(J);
  var j2 = C.jeonseWolse(Object.assign({}, J, { jeonseLoanRate: r.breakEvenRate }));
  assert.ok(near(j2.diff, 0, 2), j2.diff);
});

t('전월세: 전세대출 금리가 오르면 전세가 불리해진다', function () {
  var a = C.jeonseWolse(J);
  var b = C.jeonseWolse(Object.assign({}, J, { jeonseLoanRate: 5.0 }));
  assert.ok(b.jeonse.monthly > a.jeonse.monthly);
  assert.ok(b.diff > a.diff);
});

t('전월세: 월세가 오르면 전세가 유리해질 수 있다', function () {
  var b = C.jeonseWolse(Object.assign({}, J, { wolseRent: 1000000 }));
  assert.strictEqual(b.winner, 'jeonse');
  assert.ok(b.diff < 0);
});

t('전월세: 기회비용 금리가 오르면 양쪽 모두 비싸진다', function () {
  var a = C.jeonseWolse(J);
  var b = C.jeonseWolse(Object.assign({}, J, { depositRate: 5.0 }));
  assert.ok(b.jeonse.opp > a.jeonse.opp);
  assert.ok(b.wolse.opp > a.wolse.opp);
});

t('전월세: 예금금리 0%면 기회비용이 0', function () {
  var r = C.jeonseWolse(Object.assign({}, J, { depositRate: 0 }));
  assert.strictEqual(r.jeonse.opp, 0);
  assert.strictEqual(r.wolse.opp, 0);
});

t('전월세: 대출 비중 0%면 이자가 0, 자기자본이 전액', function () {
  var r = C.jeonseWolse(Object.assign({}, J, { jeonseLoanShare: 0 }));
  assert.strictEqual(r.jeonse.interest, 0);
  assert.ok(near(r.equity, 300000000, 1));
  assert.strictEqual(r.breakEvenRate, null);
});

t('전월세: 대출 비중 100%면 자기자본 0', function () {
  var r = C.jeonseWolse(Object.assign({}, J, { jeonseLoanShare: 100 }));
  assert.strictEqual(r.equity, 0);
  assert.strictEqual(r.jeonse.opp, 0);
  assert.ok(r.notes.some(function (n) { return n.indexOf('100%') > -1; }));
});

t('전월세: 보증금·월세가 0이면 0원', function () {
  var r = C.jeonseWolse({ jeonseDeposit: 0, jeonseLoanShare: 80, jeonseLoanRate: 3, jeonseFee: 0, wolseDeposit: 0, wolseRent: 0, wolseFee: 0, depositRate: 0, years: 2 });
  assert.strictEqual(r.jeonse.monthly, 0);
  assert.strictEqual(r.wolse.monthly, 0);
  assert.strictEqual(r.winner, 'same');
});

t('전월세: 월 1만원 이내 차이는 거의 같음', function () {
  /* 전세 1.2억·100% 대출 3% = 300,000 + 관리비 70,000 = 370,000
     월세 300,000 + 관리비 70,000 = 370,000 → 차이 0 */
  var same = C.jeonseWolse({ jeonseDeposit: 120000000, jeonseLoanShare: 100, jeonseLoanRate: 3, jeonseFee: 70000, wolseDeposit: 0, wolseRent: 300000, wolseFee: 70000, depositRate: 0, years: 2 });
  assert.strictEqual(same.winner, 'same');
  var diff = C.jeonseWolse({ jeonseDeposit: 120000000, jeonseLoanShare: 100, jeonseLoanRate: 3, jeonseFee: 70000, wolseDeposit: 0, wolseRent: 305000, wolseFee: 70000, depositRate: 0, years: 2 });
  assert.strictEqual(diff.winner, 'same');
  var more = C.jeonseWolse({ jeonseDeposit: 120000000, jeonseLoanShare: 100, jeonseLoanRate: 3, jeonseFee: 70000, wolseDeposit: 0, wolseRent: 400000, wolseFee: 70000, depositRate: 0, years: 2 });
  assert.strictEqual(more.winner, 'jeonse');
});

t('전월세: 비교 기간 누적 차이', function () {
  var r = C.jeonseWolse(J);
  var two = r.accum.filter(function (a) { return a.years === 2; })[0];
  assert.ok(near(two.diff, 2280000, 1), two.diff);
  assert.ok(near(two.jeonse, 21600000, 1));
  assert.ok(near(two.wolse, 19320000, 1));
});

t('전월세: 기간을 3년으로 넣으면 3년 누적이 포함된다', function () {
  var r = C.jeonseWolse(Object.assign({}, J, { years: 3 }));
  assert.ok(r.accum.some(function (a) { return a.years === 3; }));
  assert.strictEqual(r.years, 3);
});

t('전월세: 음수 입력은 0으로 다룬다', function () {
  var r = C.jeonseWolse({ jeonseDeposit: -100, jeonseLoanShare: -5, jeonseLoanRate: -1, jeonseFee: -3, wolseDeposit: -1, wolseRent: -2, wolseFee: -3, depositRate: -4, years: -2 });
  assert.strictEqual(r.jeonse.monthly, 0);
  assert.strictEqual(r.years, 1);
});

t('전월세: 월세가 이미 낮으면 금리 0%여도 전세가 유리해지지 않는다', function () {
  var r = C.jeonseWolse({ jeonseDeposit: 500000000, jeonseLoanShare: 80, jeonseLoanRate: 4, jeonseFee: 100000, wolseDeposit: 10000000, wolseRent: 200000, wolseFee: 70000, depositRate: 3, years: 2 });
  assert.ok(r.breakEvenRate <= 0.0001, r.breakEvenRate);
  assert.ok(r.notes.some(function (n) { return n.indexOf('0%') > -1; }));
});

t('전월세: 결과 문구에 핵심 수치가 들어간다', function () {
  var txt = C.reportJeonse(C.jeonseWolse(J));
  assert.ok(txt.indexOf('월세가 유리') > -1, txt);
  assert.ok(txt.indexOf('900,000원') > -1);
  assert.ok(txt.indexOf('2.9%') > -1);
});

/* ---------- ② 갈아타기 ---------- */
var R = { balance: 250000000, months: 240, oldRate: 4.5, newRate: 3.7, feeRate: 1.2, extraCost: 400000, method: 'even' };

t('갈아타기: 기존·신규 월 상환액', function () {
  var r = C.refinance(R);
  assert.ok(near(r.old.payment, 1581623.44, 1), r.old.payment);
  assert.ok(near(r.new.payment, 1475723.71, 1), r.new.payment);
});

t('갈아타기: 총이자와 절감액', function () {
  var r = C.refinance(R);
  assert.ok(near(r.old.totalInterest, 129589625.73, 2), r.old.totalInterest);
  assert.ok(near(r.new.totalInterest, 104173689.22, 2), r.new.totalInterest);
  assert.ok(near(r.saving, 25415936.51, 2), r.saving);
});

t('갈아타기: 수수료·부대비용·순이익', function () {
  var r = C.refinance(R);
  assert.ok(near(r.fee, 3000000, 1));
  assert.ok(near(r.cost, 3400000, 1));
  assert.ok(near(r.netGain, 22015936.51, 2), r.netGain);
});

t('갈아타기: 손익분기 21개월', function () {
  var r = C.refinance(R);
  assert.strictEqual(r.breakEven, 21);
});

t('갈아타기: 월 상환액 감소액', function () {
  var r = C.refinance(R);
  assert.ok(near(r.monthlyDiff, -105899.73, 1), r.monthlyDiff);
});

t('갈아타기: 절감률', function () {
  var r = C.refinance(R);
  assert.ok(near(r.savingRate, 0.1961, 0.001), r.savingRate);
});

t('갈아타기: 금리가 같으면 절감 0, 비용만 남는다', function () {
  var r = C.refinance(Object.assign({}, R, { newRate: 4.5 }));
  assert.ok(near(r.saving, 0, 0.01));
  assert.ok(near(r.netGain, -3400000, 1));
  assert.strictEqual(r.breakEven, null);
  assert.strictEqual(r.verdict, 'none');
});

t('갈아타기: 신규 금리가 더 높으면 손해', function () {
  var r = C.refinance(Object.assign({}, R, { newRate: 5.2 }));
  assert.ok(r.saving < 0);
  assert.ok(r.netGain < 0);
  assert.strictEqual(r.verdict, 'none');
});

t('갈아타기: 비용이 0이면 1개월에 회수', function () {
  var r = C.refinance({ balance: 100000000, months: 120, oldRate: 5, newRate: 4, feeRate: 0, extraCost: 0, method: 'even' });
  assert.ok(near(r.cost, 0, 0.01));
  assert.strictEqual(r.breakEven, 1);
  assert.strictEqual(r.verdict, 'good');
});

t('갈아타기: 수수료가 크면 이득이 얇아진다', function () {
  var thin = C.refinance({ balance: 50000000, months: 60, oldRate: 4.5, newRate: 4.3, feeRate: 1.2, extraCost: 500000, method: 'even' });
  assert.ok(thin.netGain < 100000, thin.netGain);
  assert.strictEqual(thin.verdict, 'thin');
});

t('갈아타기: 남은 기간이 짧으면 손익분기가 넘는다', function () {
  var r = C.refinance({ balance: 100000000, months: 12, oldRate: 5, newRate: 4.8, feeRate: 1.2, extraCost: 0, method: 'even' });
  assert.ok(r.breakEven == null || r.breakEven > 12 || r.verdict !== 'good');
});

t('갈아타기: 원금균등도 계산된다', function () {
  var r = C.refinance(Object.assign({}, R, { method: 'principal' }));
  assert.strictEqual(r.method, 'principal');
  assert.ok(r.old.totalInterest < 129589625.73);
  assert.ok(r.saving > 0);
});

t('갈아타기: 연도별 표의 차이 합 = 총 절감액', function () {
  var r = C.refinance(R);
  var sum = r.yearly.reduce(function (a, y) { return a + y.diff; }, 0);
  assert.ok(near(sum, r.saving, 0.5), sum + ' vs ' + r.saving);
  assert.strictEqual(r.yearly.length, 20);
});

t('갈아타기: 잔액 0이면 0으로 계산', function () {
  var r = C.refinance({ balance: 0, months: 240, oldRate: 4.5, newRate: 3.7, feeRate: 1.2, extraCost: 0 });
  assert.strictEqual(r.old.totalInterest, 0);
  assert.strictEqual(r.saving, 0);
  assert.strictEqual(r.cost, 0);
});

t('갈아타기: 남은 기간 0개월이면 안내 문구', function () {
  var r = C.refinance(Object.assign({}, R, { months: 0 }));
  assert.ok(r.notes.some(function (n) { return n.indexOf('0개월') > -1; }));
});

t('갈아타기: 수수료율 상한 10%', function () {
  var r = C.refinance(Object.assign({}, R, { feeRate: 50 }));
  assert.ok(near(r.fee, 25000000, 1), r.fee);
});

t('갈아타기: 결과 문구', function () {
  var txt = C.reportRefinance(C.refinance(R));
  assert.ok(txt.indexOf('22,015,937원') > -1, txt);
  assert.ok(txt.indexOf('21개월') > -1 || txt.indexOf('1년 9개월') > -1, txt);
});

/* ---------- ③ 상환방식·DSR ---------- */
var P = { amount: 300000000, rate: 4.0, months: 360, income: 60000000, otherAnnual: 0, stressRate: 0.75, method: 'even' };

t('상환: 원리금균등 월 상환액·총이자', function () {
  var r = C.repay(P);
  assert.ok(near(r.methods.even.payment, 1432245.89, 1), r.methods.even.payment);
  assert.ok(near(r.methods.even.totalInterest, 215608519.10, 2), r.methods.even.totalInterest);
});

t('상환: 원금균등 첫 달·총이자', function () {
  var r = C.repay(P);
  assert.ok(near(r.methods.principal.payment, 1833333.33, 1), r.methods.principal.payment);
  assert.ok(near(r.methods.principal.totalInterest, 180500000, 1), r.methods.principal.totalInterest);
});

t('상환: 만기일시는 총이자가 가장 많다', function () {
  var r = C.repay(P);
  assert.ok(near(r.methods.bullet.totalInterest, 360000000, 1));
  assert.ok(r.methods.bullet.totalInterest > r.methods.even.totalInterest);
  assert.ok(r.methods.even.totalInterest > r.methods.principal.totalInterest);
});

t('상환: 방식별 첫 달 부담 순서', function () {
  var r = C.repay(P);
  assert.ok(r.methods.bullet.payment < r.methods.even.payment);
  assert.ok(r.methods.even.payment < r.methods.principal.payment);
});

t('상환: 간이 DSR (원리금균등 28.6%)', function () {
  var r = C.repay(P);
  assert.ok(near(r.methods.even.dsr, 28.6449, 0.01), r.methods.even.dsr);
  assert.strictEqual(r.methods.even.grade.id, 'ok');
});

t('상환: DSR 스트레스 금리 반영', function () {
  var r = C.repay(P);
  assert.ok(near(r.methods.even.dsrStress, 31.2988, 0.01), r.methods.even.dsrStress);
  assert.ok(r.methods.even.dsrStress > r.methods.even.dsr);
});

t('상환: 연소득이 없으면 DSR은 null', function () {
  var r = C.repay(Object.assign({}, P, { income: 0 }));
  assert.strictEqual(r.methods.even.dsr, null);
  assert.strictEqual(r.methods.even.grade.id, 'none');
  assert.strictEqual(r.maxLoan, 0);
  assert.ok(r.notes.some(function (n) { return n.indexOf('연소득') > -1; }));
});

t('상환: 기존 대출이 있으면 DSR가 올라간다', function () {
  var a = C.repay(P);
  var b = C.repay(Object.assign({}, P, { otherAnnual: 6000000 }));
  assert.ok(b.methods.even.dsr > a.methods.even.dsr);
  assert.ok(near(b.methods.even.dsr - a.methods.even.dsr, 10, 0.01));
});

t('상환: DSR 40% 기준 대출 여력', function () {
  var r = C.repay(P);
  assert.ok(near(r.maxLoan, 418922480.91, 2), r.maxLoan);
  assert.ok(near(r.headroom, 24000000, 1));
});

t('상환: 스트레스 금리를 넣으면 여력이 줄어든다', function () {
  var r = C.repay(P);
  assert.ok(near(r.maxLoanStress, 383400788.24, 2), r.maxLoanStress);
  assert.ok(r.maxLoanStress < r.maxLoan);
});

t('상환: 기존 상환액이 소득의 40%를 넘으면 여력 0', function () {
  var r = C.repay(Object.assign({}, P, { otherAnnual: 30000000 }));
  assert.strictEqual(r.headroom, 0);
  assert.strictEqual(r.maxLoan, 0);
});

t('상환: DSR 50% 초과는 위험 등급', function () {
  var r = C.repay(Object.assign({}, P, { income: 20000000 }));
  assert.strictEqual(r.methods.even.grade.id, 'risk');
});

t('상환: DSR 40~50%는 2금융권 기준', function () {
  var r = C.repay(Object.assign({}, P, { income: 40000000 }));
  assert.strictEqual(r.methods.even.grade.id, 'watch');
});

t('상환: 선택한 방식이 main에 반영된다', function () {
  var r = C.repay(Object.assign({}, P, { method: 'principal' }));
  assert.strictEqual(r.method, 'principal');
  assert.strictEqual(r.main.id, 'principal');
});

t('상환: 1개월 대출도 계산된다', function () {
  var r = C.repay({ amount: 1000000, rate: 12, months: 1, income: 12000000, otherAnnual: 0, stressRate: 0 });
  assert.ok(near(r.methods.even.totalInterest, 10000, 0.5));
  assert.ok(near(r.methods.even.dsr, 101, 0.5), r.methods.even.dsr);
});

t('상환: 결과 문구', function () {
  var txt = C.reportRepay(C.repay(P));
  assert.ok(txt.indexOf('원리금균등') > -1);
  assert.ok(txt.indexOf('28.6%') > -1, txt);
});

/* ---------- 무작위 시나리오 불변식 ---------- */
t('무작위 1,500 시나리오: 값이 깨지지 않는다', function () {
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function int(a, b) { return Math.round(rnd(a, b)); }
  var checked = 0;
  for (var i = 0; i < 500; i++) {
    var j = C.jeonseWolse({
      jeonseDeposit: int(0, 1500000000), jeonseLoanShare: int(0, 100), jeonseLoanRate: rnd(0, 12),
      jeonseFee: int(0, 500000), wolseDeposit: int(0, 500000000), wolseRent: int(0, 3000000),
      wolseFee: int(0, 500000), depositRate: rnd(0, 8), years: int(1, 10)
    });
    assert.ok(isFinite(j.jeonse.monthly) && j.jeonse.monthly >= 0);
    assert.ok(j.wolse.monthly >= 0);
    assert.ok(['jeonse', 'wolse', 'same'].indexOf(j.winner) > -1);
    assert.ok(j.accum.length >= 3);
    assert.ok(j.breakEvenRate == null || isFinite(j.breakEvenRate));
    checked++;
  }
  for (var k = 0; k < 500; k++) {
    var r = C.refinance({
      balance: int(1000000, 1000000000), months: int(1, 480), oldRate: rnd(0, 15), newRate: rnd(0, 15),
      feeRate: rnd(0, 5), extraCost: int(0, 3000000), method: Math.random() < 0.5 ? 'even' : 'principal'
    });
    assert.ok(isFinite(r.old.totalInterest) && r.old.totalInterest >= 0);
    assert.ok(isFinite(r.new.totalInterest) && r.new.totalInterest >= 0);
    assert.ok(isFinite(r.netGain));
    assert.ok(r.cost >= 0);
    assert.ok(r.breakEven == null || (r.breakEven >= 1 && r.breakEven <= r.months + 1));
    assert.ok(near(r.old.totalPay - r.old.totalInterest, r.balance, 1));
    assert.ok(['good', 'thin', 'late', 'none'].indexOf(r.verdict) > -1);
    checked++;
  }
  for (var q = 0; q < 500; q++) {
    var p = C.repay({
      amount: int(1000000, 1500000000), rate: rnd(0, 12), months: int(1, 480),
      income: int(0, 200000000), otherAnnual: int(0, 50000000), stressRate: rnd(0, 3),
      method: ['even', 'principal', 'bullet'][int(0, 2)]
    });
    ['even', 'principal', 'bullet'].forEach(function (id) {
      var m = p.methods[id];
      assert.ok(isFinite(m.payment) && m.payment >= 0, 'payment ' + id);
      assert.ok(isFinite(m.totalInterest) && m.totalInterest >= 0);
      assert.ok(m.dsr === null || (isFinite(m.dsr) && m.dsr >= 0));
    });
    assert.ok(p.methods.principal.totalInterest <= p.methods.even.totalInterest + 1);
    assert.ok(p.methods.even.totalInterest <= p.methods.bullet.totalInterest + 1);
    assert.ok(isFinite(p.maxLoan) && p.maxLoan >= 0);
    checked++;
  }
  assert.ok(checked === 1500, checked);
});

t('무작위: 손익분기 금리를 넣으면 항상 두 주거비가 같다', function () {
  function rnd(a, b) { return a + Math.random() * (b - a); }
  for (var i = 0; i < 60; i++) {
    var input = {
      jeonseDeposit: Math.round(rnd(10000000, 900000000)), jeonseLoanShare: Math.round(rnd(1, 100)),
      jeonseLoanRate: rnd(0.1, 10), jeonseFee: Math.round(rnd(0, 300000)),
      wolseDeposit: Math.round(rnd(0, 200000000)), wolseRent: Math.round(rnd(100000, 2000000)),
      wolseFee: Math.round(rnd(0, 300000)), depositRate: rnd(0, 6), years: 2
    };
    var r = C.jeonseWolse(input);
    if (r.breakEvenRate == null || r.breakEvenRate <= 0) { continue; }
    var again = C.jeonseWolse(Object.assign({}, input, { jeonseLoanRate: r.breakEvenRate }));
    assert.ok(near(again.diff, 0, 3), 'breakeven mismatch ' + again.diff);
  }
});
