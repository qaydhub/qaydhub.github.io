/* حقيبة المحاسب — نواة الحسابات
 * كل الأرقام والنسب من مصادر رسمية، وتاريخ آخر تحقق محفوظ في DATA.verifiedOn.
 * تُستخدم في المتصفح (window.TaxCore) وفي الاختبارات (module.exports).
 */
(function (root) {
  "use strict";

  var DATA = {
    verifiedOn: "2026-12-05",

    vat: {
      generalRate: 0.14,      // قانون 67/2016 م3: 14% من 2017/2018 (لم يغيّرها قانون 149/2026)
      reducedRate: 0.05,      // آلات ومعدات وأجهزة طبية مستخدمة في الإنتاج
      registrationThreshold: 500000, // م16: حد التسجيل الإلزامي
      rates: [
        { value: 0.14, label: "14% — السعر العام" },
        { value: 0.05, label: "5% — آلات وأجهزة طبية للإنتاج" },
        { value: 0.00, label: "0% — تصدير وسلع معفاة" }
      ]
    },

    income: {
      personalExemption: 20000, // م13 (كما عدلها قانون 7/2024) — للمرتبات فقط
      // أعمدة المادة 8 كما استبدلها القانون 7/2024. العمود يتحدد بالوعاء،
      // وكل عمود أعلى تُسقط منه الشريحة الأدنى عن الدخل كله لا عن الزائد فقط.
      columns: [
        { max: 600000,   label: "حتى 600,000",           brackets: [[40000, 0], [55000, 0.10], [70000, 0.15], [200000, 0.20], [400000, 0.225], [Infinity, 0.25]] },
        { max: 700000,   label: "أكثر من 600,000 حتى 700,000", brackets: [[55000, 0.10], [70000, 0.15], [200000, 0.20], [400000, 0.225], [Infinity, 0.25]] },
        { max: 800000,   label: "أكثر من 700,000 حتى 800,000", brackets: [[70000, 0.15], [200000, 0.20], [400000, 0.225], [Infinity, 0.25]] },
        { max: 900000,   label: "أكثر من 800,000 حتى 900,000", brackets: [[200000, 0.20], [400000, 0.225], [Infinity, 0.25]] },
        { max: 1200000,  label: "أكثر من 900,000 حتى 1,200,000", brackets: [[400000, 0.225], [Infinity, 0.25]] },
        { max: Infinity, label: "أكثر من 1,200,000",      brackets: [[1200000, 0.25], [Infinity, 0.275]] }
      ]
    },

    simplified: {
      maxTurnover: 20000000, // قانون 6/2025
      bands: [
        { max: 500000,    rate: 0.004  },
        { max: 2000000,   rate: 0.005  },
        { max: 3000000,   rate: 0.0075 },
        { max: 10000000,  rate: 0.01   },
        { max: 20000000,  rate: 0.015  }
      ]
    },

    withholding: {
      // قرار وزير المالية 405/2018 (م59 و70 من قانون 91/2005)
      types: {
        supplies:   { label: "توريدات ومقاولات",            rate: 0.01, threshold: 300 },
        purchases:  { label: "مشتريات",                      rate: 0.01, threshold: 300 },
        services:   { label: "خدمات",                        rate: 0.03, threshold: 300 },
        commission: { label: "وكالة بالعمولة وسمسرة",        rate: 0.05, threshold: 300 },
        profession: { label: "أتعاب مهن حرة واستشارات",      rate: 0.05, threshold: 100 }
      }
    },

    insurance: {
      // قانون 148/2019 + بيان الهيئة القومية للتأمين الاجتماعي 30/11/2025
      current: { from: "2026-01-01", min: 2700, max: 16700, employee: 0.11, employer: 0.1875 },
      next:    { from: "2027-01-01", min: 3200, max: 19300, employee: 0.11, employer: 0.1875 }
    }
  };

  /* ---------- أدوات ---------- */
  function num(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    if (v == null) return NaN;
    var s = String(v).trim();
    if (!s) return NaN;
    // يقبل الأرقام العربية والفاصلات
    s = s.replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
         .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); })
         .replace(/[,٬\s]/g, "");
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function round0(n) { return Math.round(n + Number.EPSILON); }

  /* ---------- ض.ق.م ---------- */
  function vat(o) {
    o = o || {};
    var amount = num(o.amount), rate = o.rate == null ? DATA.vat.generalRate : num(o.rate);
    if (!isFinite(amount) || amount < 0 || !isFinite(rate) || rate < 0) return null;
    var net = o.inclusive ? amount / (1 + rate) : amount;
    var tax = o.inclusive ? amount - net : amount * rate;
    return {
      rate: rate,
      net: round2(net),
      tax: round2(tax),
      total: round2(net + tax),
      inclusive: !!o.inclusive
    };
  }

  function vatSettlement(o) {
    o = o || {};
    var sales = num(o.sales), purchases = num(o.purchases);
    var sr = o.salesRate == null ? DATA.vat.generalRate : num(o.salesRate);
    var pr = o.purchasesRate == null ? DATA.vat.generalRate : num(o.purchasesRate);
    if (![sales, purchases, sr, pr].every(function (x) { return isFinite(x) && x >= 0; })) return null;
    var output = sales * sr, input = purchases * pr;
    var diff = output - input;
    return {
      output: round2(output),
      input: round2(input),
      payable: diff > 0 ? round2(diff) : 0,
      credit: diff < 0 ? round2(-diff) : 0,
      net: round2(diff)
    };
  }

  /* ---------- ضريبة الدخل ---------- */
  function pickColumn(taxable) {
    for (var i = 0; i < DATA.income.columns.length; i++) {
      if (taxable <= DATA.income.columns[i].max) return DATA.income.columns[i];
    }
    return DATA.income.columns[DATA.income.columns.length - 1];
  }

  // taxable: الوعاء السنوي بعد الإعفاءات. يرجع تفصيل الشرائح المستخدمة.
  function taxOnTaxable(taxable) {
    if (!isFinite(taxable) || taxable <= 0) {
      return { taxable: 0, tax: 0, column: DATA.income.columns[0], lines: [] };
    }
    // تقريب الوعاء لأقرب عشرة جنيهات أقل (نص المادة 8)
    var t = Math.floor(taxable / 10) * 10;
    var col = pickColumn(t);
    var tax = 0, prev = 0, lines = [];
    for (var i = 0; i < col.brackets.length; i++) {
      var cap = col.brackets[i][0], rate = col.brackets[i][1];
      if (t <= prev) break;
      var upto = Math.min(t, cap);
      var part = upto - prev;
      if (part > 0) {
        tax += part * rate;
        lines.push({ from: prev, to: upto, rate: rate, amount: part, tax: part * rate });
      }
      prev = cap;
    }
    return { taxable: t, tax: round2(tax), column: col, lines: lines };
  }

  /* kind: salary | business | profession
   * amount: شهري لو months=12 ومُدخل شهري، أو سنوي لو months=1
   */
  function incomeTax(o) {
    o = o || {};
    var kind = o.kind || "salary";
    var amount = num(o.amount);
    var monthly = !!o.monthly;
    if (!isFinite(amount) || amount < 0) return null;

    var annual = monthly ? amount * 12 : amount;
    var siAnnual = num(o.siEmployee) || 0;
    if (monthly && o.siMonthly) siAnnual = num(o.siMonthly) * 12;
    var other = num(o.otherExempt) || 0;

    var exempt = 0;
    if (kind === "salary") exempt = DATA.income.personalExemption;
    var base = annual - exempt - siAnnual - other;
    if (base < 0) base = 0;

    var r = taxOnTaxable(base);
    return {
      kind: kind,
      annual: round2(annual),
      exempt: exempt,
      siAnnual: round2(siAnnual),
      otherExempt: round2(other),
      taxable: r.taxable,
      tax: r.tax,
      column: r.column,
      lines: r.lines,
      monthlyTax: round2(r.tax / 12),
      effectiveRate: annual > 0 ? round2((r.tax / annual) * 10000) / 100 : 0,
      netAnnual: round2(annual - siAnnual - r.tax)
    };
  }

  /* ---------- النظام المبسط (قانون 6/2025) ---------- */
  function simplifiedTax(o) {
    o = o || {};
    var turnover = num(o.turnover);
    if (!isFinite(turnover) || turnover <= 0) return null;
    if (turnover > DATA.simplified.maxTurnover) {
      return { eligible: false, turnover: turnover, reason: "حجم الأعمال يجاوز 20 مليون جنيه، فلا ينطبق النظام المبسط." };
    }
    var band = null;
    for (var i = 0; i < DATA.simplified.bands.length; i++) {
      var b = DATA.simplified.bands[i];
      if (i === 0 ? turnover < b.max : turnover <= b.max) { band = b; break; }
    }
    if (!band) band = DATA.simplified.bands[DATA.simplified.bands.length - 1];
    return {
      eligible: true,
      turnover: turnover,
      rate: band.rate,
      tax: round2(turnover * band.rate),
      bandMax: band.max,
      // المستحق على أقساط: الضريبة تُسدد مع إقرار التسوية السنوي
      monthly: round2(turnover * band.rate / 12)
    };
  }

  /* ---------- الخصم والإضافة ---------- */
  function withholding(o) {
    o = o || {};
    var type = o.type || "supplies";
    var cfg = DATA.withholding.types[type];
    if (!cfg) return null;
    var amount = num(o.amount);
    if (!isFinite(amount) || amount <= 0) return null;

    if (o.supplierSimplified) {
      return {
        type: type, label: cfg.label, rate: cfg.rate, amount: amount,
        exempt: true,
        reason: "المشروع الخاضع للنظام المبسط (قانون 6/2025) معفى من نظام الخصم (م11).",
        deduction: 0, net: round2(amount)
      };
    }
    if (amount <= cfg.threshold) {
      return {
        type: type, label: cfg.label, rate: cfg.rate, amount: amount,
        exempt: true,
        reason: "المبلغ لا يجاوز حد " + cfg.threshold + " جنيه، فلا يُخصم منه (المادة " + (type === "profession" ? "70" : "59") + ").",
        deduction: 0, net: round2(amount)
      };
    }
    var d = amount * cfg.rate;
    return {
      type: type, label: cfg.label, rate: cfg.rate, amount: amount,
      exempt: false, deduction: round2(d), net: round2(amount - d),
      threshold: cfg.threshold
    };
  }

  /* ---------- التأمينات ---------- */
  function insurance(o) {
    o = o || {};
    var wage = num(o.monthlyWage);
    if (!isFinite(wage) || wage <= 0) return null;
    var year = o.year === 2027 ? DATA.insurance.next : DATA.insurance.current;
    var insurable = Math.min(Math.max(wage, year.min), year.max);
    var emp = insurable * year.employee;
    var er = insurable * year.employer;
    return {
      wage: wage,
      insurable: round2(insurable),
      clamped: wage < year.min ? "أقل من الحد الأدنى" : (wage > year.max ? "أعلى من الحد الأقصى" : null),
      min: year.min, max: year.max,
      employeeRate: year.employee, employerRate: year.employer,
      employee: round2(emp),
      employer: round2(er),
      total: round2(emp + er),
      employeeAnnual: round2(emp * 12),
      employerAnnual: round2(er * 12),
      totalAnnual: round2((emp + er) * 12),
      year: year.from
    };
  }

  /* ---------- المواعيد ---------- */
  function startOfDay(d) { var x = new Date(d.getTime()); x.setHours(0, 0, 0, 0); return x; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function lastDayOfMonth(y, m) { return new Date(y, m + 1, 0); } // m: 0-based

  function fmtDate(d) {
    var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    return y + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  /* client: {system:'general'|'simplified'|'none', employees:number, withholdingAgent:bool, entity:'individual'|'company'}
   * from: Date, days: نافذة العرض
   */
  function obligations(client, from, days) {
    client = client || {};
    var start = startOfDay(from || new Date());
    var end = addDays(start, days || 90);
    var out = [];
    function push(date, title, basis, note) {
      if (date >= start && date <= end) {
        out.push({ date: fmtDate(date), time: date.getTime(), title: title, basis: basis, note: note || "" });
      }
    }
    var system = client.system || "none";
    var employees = Number(client.employees) || 0;

    // نطاق الشهور: من شهر سابق للبداية إلى شهر بعد النهاية
    var mStart = new Date(start.getFullYear(), start.getMonth() - 2, 1);
    var mEnd = new Date(end.getFullYear(), end.getMonth() + 2, 1);
    for (var d = new Date(mStart); d <= mEnd; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      var y = d.getFullYear(), m = d.getMonth();
      var periodEnd = lastDayOfMonth(y, m);
      var nextEnd = lastDayOfMonth(y, m + 1);

      // ض.ق.م
      if (system === "general") {
        push(nextEnd, "إقرار ض.ق.م عن " + (m + 1) + "/" + y, "قانون 67/2016 — الإقرار الشهري خلال الشهر التالي");
      } else if (system === "simplified" && (m + 1) % 3 === 0) {
        push(nextEnd, "إقرار ض.ق.م ربع سنوي (نظام مبسط)", "قانون 6/2025 م12 — كل ثلاثة أشهر خلال الشهر التالي");
      }

      // ضريبة المرتبات: توريد خلال أول 15 يومًا من الشهر التالي
      if (employees > 0 && system !== "simplified") {
        push(new Date(y, m + 1, 15), "توريد ضريبة المرتبات عن " + (m + 1) + "/" + y, "قانون 91/2005 م14 — أول 15 يومًا من الشهر التالي");
      }

      // التأمينات: أول الشهر التالي + مهلة 15 يومًا قبل المبلغ الإضافي
      if (employees > 0) {
        push(new Date(y, m + 1, 15), "سداد اشتراكات التأمينات عن " + (m + 1) + "/" + y, "قانون 148/2019 م121 — تُعفى من المبلغ الإضافي إذا سُددت خلال 15 يومًا");
      }

      // الخصم والإضافة: نموذج 41 ربع سنوي خلال الشهر التالي
      if (client.withholdingAgent && system !== "simplified" && (m + 1) % 3 === 0) {
        push(nextEnd, "إقرار الخصم والإضافة (نموذج 41) عن الربع المنتهي " + (m + 1) + "/" + y, "قرار 405/2018 — ربع سنوي خلال الشهر التالي");
      }
    }

    // الدفعات المقدمة
    if (system === "general" && client.advancePayments !== false) {
      var yy = start.getFullYear();
      [new Date(yy, 5, 30), new Date(yy, 8, 30), new Date(yy, 11, 31),
       new Date(yy + 1, 5, 30), new Date(yy + 1, 8, 30), new Date(yy + 1, 11, 31)]
        .forEach(function (dt) { push(dt, "دفعة مقدمة من ضريبة الدخل", "قانون 91/2005 م63 — 30 يونيو و30 سبتمبر و31 ديسمبر"); });
    }

    // الإقرار السنوي
    var entity = client.entity || "individual";
    var annualDue = entity === "company" ? new Date(start.getFullYear() + 1, 3, 30) : new Date(start.getFullYear() + 1, 2, 31);
    push(annualDue, "الإقرار السنوي لضريبة الدخل", entity === "company" ? "قانون 91/2005 — قبل أول مايو" : "قانون 91/2005 — قبل أول أبريل");
    if (annualDue < start) {
      annualDue = entity === "company" ? new Date(start.getFullYear(), 3, 30) : new Date(start.getFullYear(), 2, 31);
      push(annualDue, "الإقرار السنوي لضريبة الدخل", entity === "company" ? "قانون 91/2005 — قبل أول مايو" : "قانون 91/2005 — قبل أول أبريل");
    }

    // التأمينات: بيان يناير السنوي
    if (employees > 0) {
      var jan = new Date(start.getFullYear(), 0, 31);
      push(jan, "بيان تعديلات أجور العاملين (نموذج 2)", "قانون 148/2019 — يناير من كل عام");
      push(new Date(start.getFullYear() + 1, 0, 31), "بيان تعديلات أجور العاملين (نموذج 2)", "قانون 148/2019 — يناير من كل عام");
    }

    out.sort(function (a, b) { return a.time - b.time; });
    return out;
  }

  var api = {
    DATA: DATA,
    num: num, round2: round2, round0: round0,
    vat: vat, vatSettlement: vatSettlement,
    incomeTax: incomeTax, taxOnTaxable: taxOnTaxable, pickColumn: pickColumn,
    simplifiedTax: simplifiedTax,
    withholding: withholding,
    insurance: insurance,
    obligations: obligations,
    fmtDate: fmtDate
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TaxCore = api;
})(typeof self !== "undefined" ? self : this);
