/* حقيبة المحاسب — منطق الواجهة
 * تخزين محلي فقط (localStorage)، بدون أي اتصال بخادم.
 */
(function () {
  "use strict";
  var T = window.TaxCore;

  /* ================= أدوات ================= */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var nf2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  function money(n) { return isFinite(n) ? nf2.format(n) : "—"; }
  function int(n) { return isFinite(n) ? nf0.format(n) : "—"; }
  function pct(r) { return (Math.round(r * 10000) / 100) + "%"; }

  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  var DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  function todayISO() { return T.fmtDate(new Date()); }
  function parseISO(iso) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmtHuman(iso) { var d = parseISO(iso); return DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()]; }
  function daysUntil(iso) {
    var d = parseISO(iso), t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((d - t) / 86400000);
  }

  function rrow(label, val, cls) {
    return '<div class="rrow ' + (cls || "") + '"><span>' + label + "</span><b>" + val + "</b></div>";
  }
  function big(label, val, cls) {
    return '<div class="big ' + (cls || "") + '"><small>' + label + "</small>" + val + "</div>";
  }
  function okbox(t) { return '<div class="okbox">' + t + "</div>"; }
  function warnbox(t) { return '<div class="warnbox">' + t + "</div>"; }
  function errbox(t) { return '<div class="errbox">' + t + "</div>"; }

  /* ================= التخزين ================= */
  var KEY = "qaydhub.kit.v1";
  var db;

  function freshDB() {
    var id = uid("e");
    var o = { v: 1, active: id, employees: [{ id: id, name: "موظف 1" }], data: {} };
    o.data[id] = { clients: [] };
    return o;
  }
  function loadDB() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var x = JSON.parse(raw);
        if (x && x.employees && x.employees.length && x.data) return x;
      }
    } catch (e) { /* تجاهل التالف */ }
    return freshDB();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { alert("تعذر حفظ البيانات على هذا الجهاز. جرّب تصدير نسخة احتياطية."); }
  }
  function prof() {
    if (!db.data[db.active]) db.data[db.active] = { clients: [] };
    if (!db.data[db.active].clients) db.data[db.active].clients = [];
    return db.data[db.active];
  }
  function activeEmployee() {
    for (var i = 0; i < db.employees.length; i++) if (db.employees[i].id === db.active) return db.employees[i];
    return db.employees[0];
  }
  function getClient(id) {
    var cs = prof().clients;
    for (var i = 0; i < cs.length; i++) if (cs[i].id === id) return cs[i];
    return null;
  }

  /* ================= المستندات ================= */
  var DOCS = [
    ["taxcard", "بطاقة ضريبية سارية"],
    ["cr", "سجل تجاري"],
    ["lease", "عقد إيجار المقر"],
    ["reg", "شهادة تسجيل / محضر فتح ملف"],
    ["bank", "كشف حساب بنكي شهري"],
    ["purch", "فواتير ومستندات المشتريات"],
    ["sales", "فواتير المبيعات / الإيصالات"],
    ["payroll", "مسير الرواتب"],
    ["si", "بيان التأمينات (نموذج 2)"],
    ["prev", "إقرار الشهر السابق وإيصال السداد"],
    ["contracts", "عقود / مستخلصات"]
  ];

  /* ================= التبويبات ================= */
  var currentTab = "home";
  function setTab(name) {
    currentTab = name;
    $$("#tabs button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-tab") === name); });
    $$(".tab").forEach(function (s) { s.classList.toggle("on", s.id === "tab-" + name); });
    if (name === "home") renderHome();
    if (name === "clients") renderClients();
    if (name === "due") renderDue();
    if (name === "settings") renderSettings();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ================= الرئيسية ================= */
  function allObligations(days) {
    var out = [];
    prof().clients.forEach(function (c) {
      T.obligations(c, new Date(), days).forEach(function (o) {
        o.clientName = c.name; o.clientId = c.id;
        out.push(o);
      });
    });
    out.sort(function (a, b) { return a.time - b.time; });
    return out;
  }

  function missingDocs(c) {
    var n = 0;
    DOCS.forEach(function (d) { if (!c.docs || !c.docs[d[0]] || !c.docs[d[0]].ok) n++; });
    return n;
  }

  function countTo(el, n, suffix) {
    suffix = suffix || "";
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = int(n) + suffix; return; }
    var t0 = null, dur = 700;
    function step(ts) {
      if (t0 == null) t0 = ts;
      var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = int(Math.round(n * e)) + suffix;
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function toast(msg) {
    var t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }
  function dISO(n) { var x = new Date(); x.setDate(x.getDate() + n); return T.fmtDate(x); }
  function loadDemo() {
    var okAll = {}, okSome = {};
    DOCS.forEach(function (d, i) {
      okAll[d[0]] = { ok: true, date: dISO(-30 - i) };
      okSome[d[0]] = i % 3 === 0 ? { ok: true, date: dISO(-20) } : {};
    });
    var withExp = function (docs, k, n) { docs = JSON.parse(JSON.stringify(docs)); docs[k] = docs[k] || {}; docs[k].exp = dISO(n); return docs; };
    var mk = function (o) { o.id = uid("c"); o.createdAt = dISO(-60); o.trackFrom = dISO(-22); o.demo = true; return o; };
    var clients = [
      mk({ name: "مؤسسة النيل للتوريدات (وهمي)", trn: "000000001", activity: "توريدات عامة", entity: "company", system: "general", employees: 8, withholdingAgent: true,
        docs: withExp(okAll, "taxcard", 70), custom: [{ id: uid("u"), name: "سجل تجاري", exp: dISO(18) }, { id: uid("u"), name: "ترخيص نشاط", exp: dISO(200) }],
        tasks: [{ id: uid("t"), title: "تجهيز ميزانية 2025", due: dISO(-12), done: false }], notes: "عميل وهمي للعرض فقط" }),
      mk({ name: "مكتب الأمل للاستشارات (وهمي)", trn: "000000002", activity: "استشارات مهنية", entity: "individual", system: "simplified", employees: 2, withholdingAgent: false,
        docs: withExp(okSome, "taxcard", -3), custom: [{ id: uid("u"), name: "عقد إيجار المكتب", exp: dISO(25) }], tasks: [] }),
      mk({ name: "مصنع الدلتا للأغذية (وهمي)", trn: "000000003", activity: "صناعات غذائية", entity: "company", system: "general", employees: 25, withholdingAgent: true,
        docs: okAll, custom: [{ id: uid("u"), name: "سجل صناعي", exp: dISO(9) }], tasks: [{ id: uid("t"), title: "تقديم نموذج 2 يناير", due: dISO(26), done: false }] }),
      mk({ name: "صيدلية الشروق (وهمي)", trn: "000000004", activity: "صيدلية", entity: "individual", system: "general", employees: 3, withholdingAgent: false,
        docs: okSome, custom: [{ id: uid("u"), name: "ترخيص مزاولة", exp: dISO(120) }], tasks: [{ id: uid("t"), title: "جرد آخر العام", due: dISO(5), done: false }] }),
      mk({ name: "ورشة الصفا (وهمي)", trn: "000000005", activity: "صيانة", entity: "individual", system: "none", employees: 0, withholdingAgent: false, docs: {}, custom: [], tasks: [] })
    ];
    db.employees = db.employees.filter(function (e) { return e.id !== "demo"; });
    db.employees.push({ id: "demo", name: "عرض تجريبي (وهمي)" });
    db.data.demo = { clients: clients };
    db.active = "demo"; save();
    renderEmployeeChip(); renderHome(); renderClients(); renderDue(); renderSettings();
    toast("تم تحميل بيانات وهمية للعرض");
  }
  function exitDemo() {
    if (!confirm("حذف العرض التجريبي والعودة لبياناتك؟")) return;
    db.employees = db.employees.filter(function (e) { return e.id !== "demo"; });
    delete db.data.demo;
    if (!db.employees.length) { db = freshDB(); } else db.active = db.employees[0].id;
    save(); renderEmployeeChip(); renderHome(); renderClients(); renderDue(); renderSettings();
    toast("تم حذف العرض التجريبي");
  }

  var ALERT_DAYS = 30;
  function expiryList(c) {
    var out = [];
    DOCS.forEach(function (d) {
      var st = c.docs && c.docs[d[0]];
      if (st && st.exp) out.push({ name: d[1], exp: st.exp, days: daysUntil(st.exp) });
    });
    (c.custom || []).forEach(function (x) {
      if (x.exp) out.push({ name: x.name, exp: x.exp, days: daysUntil(x.exp), cid: x.id });
    });
    out.sort(function (a, b) { return a.days - b.days; });
    return out;
  }
  function overdueList(c) {
    var out = [];
    var from = new Date(); from.setDate(from.getDate() - 60);
    var track = c.trackFrom || c.createdAt || "0000-00-00";
    T.obligations(c, from, 60).forEach(function (o) {
      var key = o.title + "|" + o.date;
      if (daysUntil(o.date) < 0 && o.date >= track && !(c.filed && c.filed[key]))
        out.push({ kind: "ob", title: o.title, date: o.date, key: key, days: -daysUntil(o.date) });
    });
    (c.tasks || []).forEach(function (t) {
      if (!t.done && t.due && daysUntil(t.due) < 0)
        out.push({ kind: "task", title: t.title, date: t.due, id: t.id, days: -daysUntil(t.due) });
    });
    out.sort(function (a, b) { return b.days - a.days; });
    return out;
  }
  function alertCount(c) {
    return expiryList(c).filter(function (e) { return e.days <= ALERT_DAYS; }).length + overdueList(c).length;
  }
  function expLabel(d) {
    if (d < 0) return "منتهية منذ " + (-d) + " يوم";
    if (d === 0) return "تنتهي النهاردة";
    return "تنتهي بعد " + d + " يوم";
  }

  function renderAlerts() {
    var items = [];
    prof().clients.forEach(function (c) {
      expiryList(c).forEach(function (e) {
        if (e.days <= ALERT_DAYS) items.push({ sev: e.days < 0 ? 0 : 1, sort: e.days, client: c, title: e.name + " — " + expLabel(e.days), meta: "ينتهي " + fmtHuman(e.exp) + " " + parseISO(e.exp).getFullYear(), badge: e.days < 0 ? "منتهية" : "تجديد", cls: e.days < 0 ? "red" : "gold" });
      });
      overdueList(c).forEach(function (o) {
        items.push({ sev: o.kind === "task" ? 0 : 2, sort: -o.days, client: c, title: o.title, meta: "متأخر " + o.days + " يوم · كان موعده " + fmtHuman(o.date), badge: "متأخر", cls: "red" });
      });
    });
    items.sort(function (a, b) { return a.sev - b.sev || a.sort - b.sort; });
    var card = $("#homeAlertsCard");
    if (!items.length) { card.classList.add("hidden"); return; }
    card.classList.remove("hidden");
    $("#homeAlerts").innerHTML = items.slice(0, 6).map(function (x) {
      return '<div class="item" data-client="' + x.client.id + '"><div class="item-main"><div class="item-title">' + esc(x.title) + "</div>" +
        '<div class="item-meta">' + esc(x.client.name) + " · " + esc(x.meta) + '</div></div><span class="badge ' + x.cls + '">' + x.badge + "</span></div>";
    }).join("") + (items.length > 6 ? '<div class="item-meta">و ' + (items.length - 6) + " تنبيه آخر في ملفات العملاء</div>" : "");
    $$("#homeAlerts .item").forEach(function (el) {
      el.addEventListener("click", function () { setTab("clients"); showClient(el.getAttribute("data-client")); });
    });
  }

  function renderHome() {
    var emp = activeEmployee();
    var h = new Date().getHours();
    var greet = h < 12 ? "صباح الخير" : (h < 17 ? "نهارك سعيد" : "مساء الخير");
    $("#homeGreeting").textContent = greet + "، " + emp.name;
    $("#homeDate").textContent = fmtHuman(todayISO()) + " " + new Date().getFullYear();

    var clients = prof().clients;
    var due14 = allObligations(14);
    var missing = clients.filter(function (c) { return missingDocs(c) > 0; }).length;
    countTo($("#statClients"), clients.length);
    countTo($("#statDue"), due14.length);
    countTo($("#statDocs"), missing);
    var totalDocs = clients.length * DOCS.length, okDocs = 0;
    clients.forEach(function (c) { DOCS.forEach(function (d) { if (c.docs && c.docs[d[0]] && c.docs[d[0]].ok) okDocs++; }); });
    var score = totalDocs ? Math.round(okDocs * 100 / totalDocs) : 0;
    var arc = $("#ringArc"); arc.style.strokeDashoffset = String(264 - 264 * score / 100);
    countTo($("#ringPct"), score, "%");
    $("#demoBanner").classList.toggle("hidden", db.active !== "demo");
    $("#demoStart").classList.toggle("hidden", db.active === "demo");

    renderAlerts();
    var box = $("#homeDue");
    if (!clients.length) {
      box.innerHTML = '<div class="empty">مفيش عملاء في ملفك لسه. ابدأ بإضافة عميل من قسم «العملاء».</div>';
      return;
    }
    var list = allObligations(45).slice(0, 5);
    if (!list.length) { box.innerHTML = '<div class="empty">مفيش استحقاقات في الفترة القادمة.</div>'; return; }
    box.innerHTML = list.map(function (o) {
      var d = daysUntil(o.date);
      var cls = d <= 3 ? "red" : (d <= 10 ? "gold" : "gray");
      var dd = parseISO(o.date);
      return '<div class="item">' +
        '<div class="date-pill"><b>' + dd.getDate() + "</b><span>" + MONTHS[dd.getMonth()] + "</span></div>" +
        '<div class="item-main"><div class="item-title">' + esc(o.title) + "</div>" +
        '<div class="item-meta">' + esc(o.clientName) + " · " + (d === 0 ? "النهاردة" : (d === 1 ? "غدًا" : "بعد " + d + " يوم")) + "</div></div>" +
        '<span class="badge ' + cls + '">' + (d <= 0 ? "عاجل" : d + " يوم") + "</span></div>";
    }).join("");
  }

  /* ================= ض.ق.م ================= */
  function readRate(sel, custom) {
    var v = sel.value;
    if (v === "custom") {
      var n = T.num(custom.value);
      return isFinite(n) && n >= 0 ? n / 100 : null;
    }
    return Number(v);
  }

  function calcVat() {
    var rate = readRate($("#vatRate"), $("#vatCustom"));
    if (rate == null) { $("#vatOut").innerHTML = errbox("اكتب سعر ضريبة صحيح."); return; }
    var r = T.vat({ amount: $("#vatAmount").value, rate: rate, inclusive: $("#vatInclusive").checked });
    if (!r) { $("#vatOut").innerHTML = errbox("اكتب مبلغًا صحيحًا أكبر من صفر."); return; }
    $("#vatOut").innerHTML =
      rrow("الصافي قبل الضريبة", money(r.net)) +
      rrow("الضريبة (" + pct(r.rate) + ")", money(r.tax)) +
      big("الإجمالي شامل الضريبة", money(r.total) + " ج.م");
  }

  function calcVatSettle() {
    var r = T.vatSettlement({
      sales: $("#vsSales").value, purchases: $("#vsPurchases").value,
      salesRate: Number($("#vsSalesRate").value), purchasesRate: Number($("#vsPurchasesRate").value)
    });
    if (!r) { $("#vsOut").innerHTML = errbox("اكتب قيمًا صحيحة للمبيعات والمشتريات."); return; }
    var html = rrow("ضريبة المبيعات (المستحقة على العملاء)", money(r.output)) +
      rrow("ضريبة المشتريات (المسموحة)", money(r.input));
    if (r.payable > 0) html += big("المستحق للمصلحة", money(r.payable) + " ج.م");
    else if (r.credit > 0) html += big("رصيد دائن لك", money(r.credit) + " ج.م", "credit");
    else html += big("لا مستحق ولا رصيد", "0.00 ج.م");
    html += '<p class="hint">الرصيد الدائن يُرحّل للفترة التالية، ويُرد بعد أربع فترات ضريبية متتالية (ثلاثة أشهر لمن حجم أعماله حتى 20 مليون جنيه) وفق تعديل 2026.</p>';
    $("#vsOut").innerHTML = html;
  }

  /* ================= ضريبة الدخل ================= */
  function calcIncome() {
    var kind = $("#incKind").value;
    var monthly = $("#incMonthly").checked;
    var r = T.incomeTax({
      kind: kind, amount: $("#incAmount").value, monthly: monthly,
      siMonthly: kind === "salary" ? $("#incSI").value : 0,
      otherExempt: $("#incOther").value
    });
    if (!r) { $("#incOut").innerHTML = errbox("اكتب مبلغًا صحيحًا."); return; }

    var html = rrow("الدخل السنوي", money(r.annual)) +
      (r.exempt ? rrow("الإعفاء الشخصي", "− " + money(r.exempt)) : "") +
      (r.siAnnual ? rrow("اشتراكات التأمين المخصومة", "− " + money(r.siAnnual)) : "") +
      (r.otherExempt ? rrow("إعفاءات أخرى", "− " + money(r.otherExempt)) : "") +
      rrow("الوعاء الخاضع (بعد التقريب لأقرب 10 أقل)", money(r.taxable), "total") +
      rrow("الضريبة السنوية", money(r.tax) + " ج.م", "total") +
      rrow("المتوسط الشهري", money(r.monthlyTax) + " ج.م") +
      rrow("السعر الفعلي على الدخل", pct(r.effectiveRate / 100));

    html += '<h3 class="sub">تفصيل الشرائح — عمود ' + esc(r.column.label) + "</h3>";
    html += '<table class="tbl"><thead><tr><th>الشريحة</th><th>السعر</th><th>المبلغ</th><th>الضريبة</th></tr></thead><tbody>';
    r.lines.forEach(function (l) {
      html += "<tr><td>" + int(l.from) + " — " + int(l.to) + "</td><td>" + pct(l.rate) + "</td><td>" + money(l.amount) + "</td><td>" + money(l.tax) + "</td></tr>";
    });
    html += "</tbody></table>";
    html += '<p class="hint">' + (kind === "salary"
      ? "الإعفاء الشخصي 20,000 جنيه يُخصم من دخل المرتبات فقط قبل تطبيق الجدول."
      : "النشاط التجاري والمهني لا يستفيد من الإعفاء الشخصي، والشريحة الصفرية متاحة في العمود الأول فقط.") + "</p>";
    $("#incOut").innerHTML = html;
  }

  function calcSimplified() {
    var r = T.simplifiedTax({ turnover: $("#simpTurnover").value });
    if (!r) { $("#simpOut").innerHTML = errbox("اكتب حجم أعمال صحيحًا."); return; }
    if (!r.eligible) { $("#simpOut").innerHTML = warnbox(r.reason + " يخضع للشرائح العادية."); return; }
    $("#simpOut").innerHTML =
      rrow("حجم الأعمال السنوي", money(r.turnover)) +
      rrow("نسبة الضريبة", pct(r.rate)) +
      big("الضريبة السنوية", money(r.tax) + " ج.م") +
      okbox("النظام المبسط: إقرار ض.ق.م <b>ربع سنوي</b>، وإعفاء من الخصم والدفعات المقدمة، والالتزام بضريبة المرتبات يقتصر على إقرار التسوية السنوي (قانون 6/2025).");
  }

  /* ================= الخصم والإضافة ================= */
  function calcWht() {
    var r = T.withholding({
      type: $("#whtType").value, amount: $("#whtAmount").value,
      supplierSimplified: $("#whtSimplified").checked
    });
    if (!r) { $("#whtOut").innerHTML = errbox("اكتب مبلغًا صحيحًا."); return; }
    if (r.exempt) {
      $("#whtOut").innerHTML = rrow("نوع التعامل", esc(r.label)) + rrow("المبلغ", money(r.amount)) + okbox(esc(r.reason)) + rrow("الصافي للمورد", money(r.net));
      return;
    }
    var now = new Date();
    var qEnd = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3 + 3, 0);
    var due = new Date(qEnd.getFullYear(), qEnd.getMonth() + 1, 0);
    $("#whtOut").innerHTML =
      rrow("نوع التعامل", esc(r.label) + " (" + pct(r.rate) + ")") +
      rrow("المبلغ قبل الضريبة", money(r.amount)) +
      rrow("المبلغ المخصوم", "− " + money(r.deduction), "total") +
      big("الصافي المستحق للمورد", money(r.net) + " ج.م") +
      '<p class="hint">يُورَّد الخصم مع نموذج 41 عن الربع الحالي في موعد غايته ' + fmtHuman(T.fmtDate(due)) + " " + due.getFullYear() + ". والمبلغ يُخصم من ضريبة المورد السنوية، فاطلب إشعار الخصم.</p>";
  }

  /* ================= التأمينات ================= */
  function calcSI() {
    var r = T.insurance({ monthlyWage: $("#siWage").value, year: Number($("#siYear").value) });
    if (!r) { $("#siOut").innerHTML = errbox("اكتب أجرًا صحيحًا."); return; }
    var html = rrow("الأجر المدخل", money(r.wage)) +
      rrow("أجر الاشتراك (" + int(r.min) + " — " + int(r.max) + ")", money(r.insurable)) +
      rrow("حصة العامل (" + pct(r.employeeRate) + ")", money(r.employee)) +
      rrow("حصة صاحب العمل (" + pct(r.employerRate) + ")", money(r.employer)) +
      big("إجمالي الاشتراك الشهري", money(r.total) + " ج.م") +
      rrow("سنويًا — حصة العامل", money(r.employeeAnnual)) +
      rrow("سنويًا — حصة صاحب العمل", money(r.employerAnnual)) +
      rrow("سنويًا — الإجمالي", money(r.totalAnnual), "total");
    if (r.clamped === "أقل من الحد الأدنى") html += warnbox("الأجر أقل من الحد الأدنى لأجر الاشتراك، فيُحسب الاشتراك على الحد الأدنى " + int(r.min) + " جنيه.");
    if (r.clamped === "أعلى من الحد الأقصى") html += warnbox("الأجر أعلى من الحد الأقصى، فيُحسب الاشتراك على " + int(r.max) + " جنيه.");
    $("#siOut").innerHTML = html;
  }

  /* ================= المواعيد ================= */
  function renderDue() {
    var sel = $("#dueClient");
    var keep = sel.value;
    var opts = '<option value="">كل العملاء</option>';
    prof().clients.forEach(function (c) {
      opts += '<option value="' + c.id + '"' + (c.id === keep ? " selected" : "") + ">" + esc(c.name) + "</option>";
    });
    sel.innerHTML = opts;
    var days = Number($("#dueWindow").value) || 60;
    var list = [];
    var chosen = keep ? [getClient(keep)].filter(Boolean) : prof().clients;
    chosen.forEach(function (c) {
      T.obligations(c, new Date(), days).forEach(function (o) { o.clientName = c.name; list.push(o); });
    });
    list.sort(function (a, b) { return a.time - b.time; });

    var box = $("#dueList");
    if (!list.length) { box.innerHTML = '<div class="empty">مفيش استحقاقات في الفترة دي.</div>'; return; }
    box.innerHTML = list.map(function (o) {
      var d = daysUntil(o.date);
      var cls = d <= 3 ? "red" : (d <= 10 ? "gold" : "gray");
      var dd = parseISO(o.date);
      return '<div class="item">' +
        '<div class="date-pill"><b>' + dd.getDate() + "</b><span>" + MONTHS[dd.getMonth()] + "</span></div>" +
        '<div class="item-main"><div class="item-title">' + esc(o.title) + "</div>" +
        '<div class="item-meta">' + esc(o.clientName) + " · " + fmtHuman(o.date) + "</div>" +
        '<div class="item-meta">' + esc(o.basis) + "</div></div>" +
        '<span class="badge ' + cls + '">' + (d <= 0 ? "النهاردة" : d + " يوم") + "</span></div>";
    }).join("");
  }

  /* ================= العملاء ================= */
  function systemLabel(s) {
    return s === "simplified" ? "نظام مبسط" : (s === "none" ? "غير مسجل" : "نظام عام");
  }

  function renderClients() {
    var box = $("#clientsList");
    var cs = prof().clients;
    if (!cs.length) {
      box.innerHTML = '<div class="empty">مفيش عملاء. اضغط «+ عميل جديد» وابدأ بملف العميل ومستنداته.</div>';
      $("#clientDetail").classList.add("hidden");
      return;
    }
    box.innerHTML = cs.map(function (c) {
      var next = T.obligations(c, new Date(), 120)[0];
      return '<div class="item" data-client="' + c.id + '">' +
        '<div class="item-main"><div class="item-title">' + esc(c.name) + "</div>" +
        '<div class="item-meta">' + esc(c.activity || "نشاط غير محدد") + " · " + esc(systemLabel(c.system)) +
        (next ? " · أقرب استحقاق " + fmtHuman(next.date) : "") + "</div></div>" +
        (alertCount(c) ? '<span class="badge red">' + alertCount(c) + " تنبيه</span> " : "") +
        '<span class="badge ' + (missingDocs(c) ? "gold" : "green") + '">' +
        (missingDocs(c) ? missingDocs(c) + " مستند ناقص" : "المستندات كاملة") + "</span></div>";
    }).join("");
    $$("#clientsList .item").forEach(function (el) {
      el.addEventListener("click", function () { showClient(el.getAttribute("data-client")); });
    });
  }

  function showClient(id, noscroll) {
    var c = getClient(id);
    var panel = $("#clientDetail");
    if (!c) { panel.classList.add("hidden"); return; }
    panel.classList.remove("hidden");
    var docs = DOCS.map(function (d) {
      var st = (c.docs && c.docs[d[0]]) || {};
      return '<div class="doc-row">' +
        '<input type="checkbox" id="doc-' + d[0] + '" data-doc="' + d[0] + '"' + (st.ok ? " checked" : "") + ">" +
        '<label for="doc-' + d[0] + '">' + d[1] + "</label>" +
        '<label class="mini">استلام<input type="date" data-docdate="' + d[0] + '" value="' + (st.date || "") + '"></label>' +
        '<label class="mini">ينتهي<input type="date" data-docexp="' + d[0] + '" value="' + (st.exp || "") + '"></label>' +
        "</div>";
    }).join("");

    var obs = T.obligations(c, new Date(), 120);
    var obsHtml = obs.length ? obs.map(function (o) {
      return '<div class="item"><div class="item-main"><div class="item-title">' + esc(o.title) + "</div>" +
        '<div class="item-meta">' + fmtHuman(o.date) + " " + parseISO(o.date).getFullYear() + "</div></div>" +
        '<span class="badge gray">' + daysUntil(o.date) + " يوم</span></div>";
    }).join("") : '<div class="empty">مفيش استحقاقات مسجلة.</div>';

    var customHtml = (c.custom || []).length ? c.custom.map(function (x) {
      var d = x.exp ? daysUntil(x.exp) : null;
      return '<div class="item"><div class="item-main"><div class="item-title">' + esc(x.name) + "</div>" +
        '<div class="item-meta">' + (x.exp ? "ينتهي " + fmtHuman(x.exp) + " " + parseISO(x.exp).getFullYear() + " · " + expLabel(d) : "بدون تاريخ انتهاء") + "</div></div>" +
        (d !== null && d <= ALERT_DAYS ? '<span class="badge ' + (d < 0 ? "red" : "gold") + '">' + (d < 0 ? "منتهية" : "تجديد") + "</span>" : "") +
        '<button class="line-del" data-cudel="' + x.id + '" type="button">×</button></div>';
    }).join("") : '<div class="empty">لا مستندات إضافية.</div>';
    var ods = overdueList(c);
    var overdueHtml = ods.length ? ods.map(function (o) {
      return '<div class="item"><div class="item-main"><div class="item-title">' + esc(o.title) + "</div>" +
        '<div class="item-meta">متأخر ' + o.days + " يوم · موعده " + fmtHuman(o.date) + "</div></div>" +
        '<button class="btn small ghost" ' + (o.kind === "ob" ? 'data-filed="' + esc(o.key) + '"' : 'data-tkdone="' + o.id + '"') + ' type="button">تم</button></div>';
    }).join("") : '<div class="okbox">لا متأخرات مسجلة منذ ' + fmtHuman(c.trackFrom || c.createdAt || todayISO()) + ".</div>";
    var tasksHtml = (c.tasks || []).length ? c.tasks.map(function (t) {
      var d = t.due ? daysUntil(t.due) : null;
      return '<div class="item"><div class="item-main"><div class="item-title" style="' + (t.done ? "text-decoration:line-through;opacity:.6" : "") + '">' + esc(t.title) + "</div>" +
        '<div class="item-meta">' + (t.due ? "الموعد " + fmtHuman(t.due) : "بدون موعد") + "</div></div>" +
        (t.done ? '<span class="badge green">تم</span>' : (d !== null && d < 0 ? '<span class="badge red">متأخر</span><button class="btn small ghost" data-tkdone="' + t.id + '" type="button">تم</button>' : '<button class="btn small ghost" data-tkdone="' + t.id + '" type="button">تم</button>')) +
        '<button class="line-del" data-tkdel="' + t.id + '" type="button">×</button></div>';
    }).join("") : '<div class="empty">لا مهام.</div>';

    panel.innerHTML =
      '<div class="card-head"><h2>' + esc(c.name) + "</h2>" +
      '<div class="row-btns"><button class="btn small ghost" id="editClient" type="button">تعديل</button>' +
      '<button class="btn small ghost" id="printClient" type="button">طباعة</button>' +
      '<button class="btn small ghost" id="delClient" type="button">حذف</button></div></div>' +
      '<div class="kv">' +
      rrow("الرقم الضريبي", esc(c.trn || "—")) +
      rrow("النشاط", esc(c.activity || "—")) +
      rrow("الشكل القانوني", c.entity === "company" ? "شخص اعتباري" : "شخص طبيعي") +
      rrow("النظام الضريبي", esc(systemLabel(c.system))) +
      rrow("عدد العاملين", int(Number(c.employees) || 0)) +
      rrow("جهة خصم وإضافة", c.withholdingAgent ? "نعم" : "لا") +
      (c.notes ? rrow("ملاحظات", esc(c.notes)) : "") +
      "</div>" +
      '<h3 class="sub">قائمة المستندات</h3><div class="docs">' + docs + "</div>" +
      '<h3 class="sub">مستندات إضافية (سجل تجاري، ترخيص، عقد...)</h3><div class="list" id="customList">' + customHtml + "</div>" +
      '<div class="grid3"><label>اسم المستند<input id="cuName" type="text" placeholder="مثال: سجل تجاري"></label>' +
      '<label>تاريخ الانتهاء<input id="cuExp" type="date"></label><div class="align-end"><button class="btn small" id="cuAdd" type="button">+ إضافة</button></div></div>' +
      '<p class="hint">ينبهك التطبيق قبل الانتهاء بـ 30 يومًا على الشاشة الرئيسية، لأي مستند له تاريخ انتهاء.</p>' +
      '<h3 class="sub">المتأخرات</h3><div class="list">' + overdueHtml + "</div>" +
      '<h3 class="sub">مهام العميل</h3><div class="list">' + tasksHtml + "</div>" +
      '<div class="grid3"><label>المهمة<input id="tkTitle" type="text" placeholder="مثال: تجهيز ميزانية 2025"></label>' +
      '<label>الموعد<input id="tkDue" type="date"></label><div class="align-end"><button class="btn small" id="tkAdd" type="button">+ مهمة</button></div></div>' +
      '<h3 class="sub">الاستحقاقات القادمة</h3><div class="list">' + obsHtml + "</div>";

    $("#editClient").addEventListener("click", function () { openClientForm(c); });
    $("#delClient").addEventListener("click", function () {
      if (!confirm("حذف ملف " + c.name + " نهائيًا؟")) return;
      var cs = prof().clients;
      var i = cs.indexOf(c); if (i > -1) cs.splice(i, 1);
      save(); panel.classList.add("hidden"); renderClients();
    });
    $("#printClient").addEventListener("click", function () { window.print(); });

    $$("[data-doc]", panel).forEach(function (cb) {
      cb.addEventListener("change", function () {
        var k = cb.getAttribute("data-doc");
        c.docs = c.docs || {};
        c.docs[k] = c.docs[k] || {};
        c.docs[k].ok = cb.checked;
        if (cb.checked && !c.docs[k].date) {
          c.docs[k].date = todayISO();
          var di = $('[data-docdate="' + k + '"]', panel); if (di) di.value = c.docs[k].date;
        }
        save();
      });
    });
    $$("[data-docdate]", panel).forEach(function (di) {
      di.addEventListener("change", function () {
        var k = di.getAttribute("data-docdate");
        c.docs = c.docs || {};
        c.docs[k] = c.docs[k] || {};
        c.docs[k].date = di.value;
        save();
      });
    });
    $$("[data-docexp]", panel).forEach(function (di) {
      di.addEventListener("change", function () {
        var k = di.getAttribute("data-docexp");
        c.docs = c.docs || {}; c.docs[k] = c.docs[k] || {};
        c.docs[k].exp = di.value; save(); showClient(id, true); renderAlerts();
      });
    });
    function again() { toast("تم الحفظ"); save(); showClient(id, true); renderAlerts(); }
    $("#cuAdd").addEventListener("click", function () {
      var n = $("#cuName").value.trim();
      if (!n) { alert("اكتب اسم المستند."); return; }
      c.custom = c.custom || [];
      c.custom.push({ id: uid("u"), name: n, exp: $("#cuExp").value || "" });
      again();
    });
    $$("[data-cudel]", panel).forEach(function (b) {
      b.addEventListener("click", function () {
        c.custom = (c.custom || []).filter(function (x) { return x.id !== b.getAttribute("data-cudel"); }); again();
      });
    });
    $("#tkAdd").addEventListener("click", function () {
      var n = $("#tkTitle").value.trim();
      if (!n) { alert("اكتب المهمة."); return; }
      c.tasks = c.tasks || [];
      c.tasks.push({ id: uid("t"), title: n, due: $("#tkDue").value || "", done: false });
      again();
    });
    $$("[data-tkdone]", panel).forEach(function (b) {
      b.addEventListener("click", function () {
        (c.tasks || []).forEach(function (t) { if (t.id === b.getAttribute("data-tkdone")) t.done = true; }); again();
      });
    });
    $$("[data-tkdel]", panel).forEach(function (b) {
      b.addEventListener("click", function () {
        c.tasks = (c.tasks || []).filter(function (t) { return t.id !== b.getAttribute("data-tkdel"); }); again();
      });
    });
    $$("[data-filed]", panel).forEach(function (b) {
      b.addEventListener("click", function () {
        c.filed = c.filed || {}; c.filed[b.getAttribute("data-filed")] = todayISO(); again();
      });
    });
    if (!noscroll) panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function openClientForm(c) {
    $("#clientDialogTitle").textContent = c ? "تعديل بيانات العميل" : "عميل جديد";
    $("#cfId").value = c ? c.id : "";
    $("#cfName").value = c ? c.name : "";
    $("#cfTrn").value = c ? c.trn || "" : "";
    $("#cfActivity").value = c ? c.activity || "" : "";
    $("#cfEntity").value = c ? c.entity || "individual" : "individual";
    $("#cfSystem").value = c ? c.system || "general" : "general";
    $("#cfEmployees").value = c ? (c.employees || 0) : 0;
    $("#cfWithholding").checked = c ? !!c.withholdingAgent : false;
    $("#cfNotes").value = c ? c.notes || "" : "";
    $("#cfTrack").value = c ? c.trackFrom || "" : "";
    var d = $("#clientDialog");
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }

  function saveClientForm(ev) {
    ev.preventDefault();
    var id = $("#cfId").value;
    var name = $("#cfName").value.trim();
    if (!name) { alert("اسم العميل مطلوب."); return; }
    var data = {
      name: name,
      trn: $("#cfTrn").value.trim(),
      activity: $("#cfActivity").value.trim(),
      entity: $("#cfEntity").value,
      system: $("#cfSystem").value,
      employees: Number(T.num($("#cfEmployees").value)) || 0,
      withholdingAgent: $("#cfWithholding").checked,
      notes: $("#cfNotes").value.trim(),
      trackFrom: $("#cfTrack").value || ""
    };
    var cs = prof().clients, c;
    if (id) { c = getClient(id); if (c) for (var k in data) c[k] = data[k]; }
    else {
      c = data; c.id = uid("c"); c.docs = {}; c.createdAt = todayISO();
      cs.push(c);
    }
    save(); toast("تم حفظ العميل");
    $("#clientDialog").close();
    renderClients();
    showClient(c.id);
  }

  /* ================= فحص الفاتورة ================= */
  var invLines = [{ desc: "", code: "", qty: "1", price: "", rate: "0.14" }];

  function renderInvLines() {
    var html = '<div class="line-row"><div class="line-head">الوصف</div><div class="line-head">الكود</div><div class="line-head">الكمية</div><div class="line-head">السعر</div><div class="line-head">الضريبة</div><div></div></div>';
    html += invLines.map(function (l, i) {
      return '<div class="line-row">' +
        '<input data-i="' + i + '" data-f="desc" type="text" placeholder="وصف الصنف" value="' + esc(l.desc) + '">' +
        '<input data-i="' + i + '" data-f="code" type="text" placeholder="EGS/GS1" value="' + esc(l.code) + '">' +
        '<input data-i="' + i + '" data-f="qty" type="text" inputmode="decimal" value="' + esc(l.qty) + '">' +
        '<input data-i="' + i + '" data-f="price" type="text" inputmode="decimal" placeholder="0" value="' + esc(l.price) + '">' +
        '<select data-i="' + i + '" data-f="rate">' +
        ["0.14", "0.05", "0"].map(function (r) { return '<option value="' + r + '"' + (l.rate === r ? " selected" : "") + ">" + (r === "0.14" ? "14%" : r === "0.05" ? "5%" : "0%") + "</option>"; }).join("") +
        "</select>" +
        '<button type="button" class="line-del" data-del="' + i + '">×</button>' +
        "</div>";
    }).join("");
    $("#invLines").innerHTML = html;
  }

  function invTotals() {
    var sub = 0, vat = 0;
    invLines.forEach(function (l) {
      var q = T.num(l.qty) || 0, p = T.num(l.price) || 0, r = Number(l.rate) || 0;
      var net = q * p;
      sub += net; vat += net * r;
    });
    return { sub: T.round2(sub), vat: T.round2(vat), total: T.round2(sub + vat) };
  }

  function checkInvoice() {
    var issues = [];
    function add(level, text) { issues.push({ level: level, text: text }); }
    var seller = $("#invSeller").value.trim();
    var sellerTrn = $("#invSellerTrn").value.trim();
    var buyer = $("#invBuyer").value.trim();
    var buyerTrn = $("#invBuyerTrn").value.trim();
    var number = $("#invNumber").value.trim();
    var date = $("#invDate").value;
    var currency = $("#invCurrency").value;
    var fx = $("#invFx").value.trim();
    var b2b = $("#invB2B").checked;

    if (seller) add("ok", "اسم البائع موجود"); else add("err", "اسم البائع مطلوب");
    if (/^\d{9}$/.test(sellerTrn)) add("ok", "الرقم الضريبي للبائع صحيح (9 أرقام)");
    else add("err", "الرقم الضريبي للبائع لازم يكون 9 أرقام");
    if (number) add("ok", "رقم الفاتورة موجود"); else add("err", "رقم الفاتورة المسلسل مطلوب");
    if (!date) add("err", "تاريخ الإصدار مطلوب");
    else if (date > todayISO()) add("warn", "تاريخ الفاتورة في المستقبل");
    else add("ok", "تاريخ الإصدار سليم");

    if (buyer) add("ok", "اسم المشتري موجود"); else add("err", "اسم المشتري مطلوب");
    if (b2b) {
      if (/^\d{9}$/.test(buyerTrn)) add("ok", "الرقم الضريبي للمشتري صحيح");
      else add("err", "في فاتورة B2B لازم رقم ضريبي صحيح للمشتري");
    } else if (buyerTrn && !/^\d{9}$/.test(buyerTrn)) {
      add("warn", "الرقم الضريبي للمشتري غير مكتمل");
    }

    if (currency !== "EGP" && !fx) add("warn", "فاتورة بعملة أجنبية بدون سعر صرف مسجل");
    else if (currency !== "EGP") add("ok", "سعر الصرف مسجل");

    var valid = invLines.filter(function (l) { return l.desc.trim() || T.num(l.price); });
    if (!valid.length) add("err", "الفاتورة بدون بنود");
    else add("ok", valid.length + " بند في الفاتورة");

    var noCode = valid.filter(function (l) { return !String(l.code).trim(); }).length;
    if (noCode) add("warn", noCode + " بند بدون كود صنف (EGS أو GS1)");
    var badLine = valid.filter(function (l) { return !(T.num(l.qty) > 0) || !(T.num(l.price) >= 0) || !l.desc.trim(); }).length;
    if (badLine) add("err", badLine + " بند ناقص (وصف أو كمية أو سعر)");

    var t = invTotals();
    var dSub = T.num($("#invSubtotal").value);
    var dVat = T.num($("#invVat").value);
    var dTot = T.num($("#invTotal").value);
    var tol = 0.05;
    if (!isFinite(dSub) && !isFinite(dVat) && !isFinite(dTot)) {
      add("warn", "لم تُدخل إجماليات الفاتورة للمطابقة");
    } else {
      if (isFinite(dSub) && Math.abs(dSub - t.sub) > tol) add("err", "الصافي المكتوب " + money(dSub) + " لا يطابق المحسوب " + money(t.sub));
      if (isFinite(dVat) && Math.abs(dVat - t.vat) > tol) add("err", "الضريبة المكتوبة " + money(dVat) + " لا تطابق المحسوبة " + money(t.vat));
      if (isFinite(dTot) && Math.abs(dTot - t.total) > tol) add("err", "الإجمالي المكتوب " + money(dTot) + " لا يطابق المحسوب " + money(t.total));
      if (isFinite(dSub) && isFinite(dVat) && isFinite(dTot) && Math.abs(dSub + dVat - dTot) > tol) add("err", "الإجمالي لا يساوي الصافي + الضريبة");
      if (!issues.some(function (x) { return x.level === "err" && /لا يطابق|لا يساوي/.test(x.text); })) add("ok", "الإجماليات متطابقة");
    }
    add("warn", "كود UUID ورمز QR يتولدان من منظومة المصلحة عند الإرسال، تأكد من وجودهما في ملف الرفع");

    var errs = issues.filter(function (x) { return x.level === "err"; }).length;
    var warns = issues.filter(function (x) { return x.level === "warn"; }).length;
    var html = (errs ? errbox("الفاتورة تحتاج تصحيح: " + errs + " خطأ" + (warns ? " و" + warns + " ملاحظة" : "")) :
      (warns ? warnbox("جاهزة للرفع مع " + warns + " ملاحظة") : okbox("الفاتورة جاهزة للرفع"))) +
      '<div class="list">' + issues.map(function (x) {
        var cls = x.level === "err" ? "red" : (x.level === "warn" ? "gold" : "green");
        var lbl = x.level === "err" ? "خطأ" : (x.level === "warn" ? "ملاحظة" : "سليم");
        return '<div class="item"><div class="item-main"><div class="item-title">' + esc(x.text) + "</div></div>" +
          '<span class="badge ' + cls + '">' + lbl + "</span></div>";
      }).join("") + "</div>";
    html += '<h3 class="sub">الإجماليات المحسوبة من البنود</h3>' +
      rrow("الصافي", money(t.sub)) + rrow("الضريبة", money(t.vat)) + rrow("الإجمالي", money(t.total), "total");
    $("#invOut").innerHTML = html;
  }

  /* ================= الإعدادات ================= */
  function renderSettings() {
    var box = $("#empList");
    box.innerHTML = db.employees.map(function (e) {
      var n = (db.data[e.id] && db.data[e.id].clients ? db.data[e.id].clients.length : 0);
      return '<div class="item"><div class="item-main"><div class="item-title">' + esc(e.name) + "</div>" +
        '<div class="item-meta">' + n + " عميل</div></div>" +
        (e.id === db.active ? '<span class="badge green">الحالي</span>' :
          '<button class="btn small ghost" data-switch="' + e.id + '" type="button">تبديل</button>') +
        (db.employees.length > 1 ? '<button class="line-del" data-delemp="' + e.id + '" type="button">×</button>' : "") +
        "</div>";
    }).join("");
    $$("[data-switch]").forEach(function (b) {
      b.addEventListener("click", function () { switchEmployee(b.getAttribute("data-switch")); });
    });
    $$("[data-delemp]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-delemp");
        var e = db.employees.filter(function (x) { return x.id === id; })[0];
        if (!e) return;
        if (!confirm("حذف الموظف «" + e.name + "» وكل عملائه من هذا الجهاز؟")) return;
        db.employees = db.employees.filter(function (x) { return x.id !== id; });
        delete db.data[id];
        if (db.active === id) db.active = db.employees[0].id;
        save(); renderSettings(); renderEmployeeChip();
      });
    });

    $("#verifiedOn2").textContent = T.DATA.verifiedOn;
    renderSources();
  }

  function renderSources() {
    var S = T.DATA;
    var srcs = [
      { t: "ض.ق.م — السعر العام 14% و5% للآلات والأجهزة الطبية", d: "قانون 67/2016 م3، وتعديلات قانون 149/2026", u: "https://portal.eta.gov.eg/ar/content/qwanyn-aldrybt-ly-alqymt-almdaft" },
      { t: "ض.ق.م — حد التسجيل 500,000 جنيه", d: "قانون 67/2016 م16", u: "https://eta.gov.eg/ar/news/altsjyl-aldryby-lmn-lm-tblgh-mbyathm-hd-altsjyl-la-yntj-nh-thsyl-drybt-qymt-mdaft-aw-alaltzam" },
      { t: "شرائح ضريبة الدخل والإعفاء 20,000", d: "قانون 91/2005 م8 و13 بعد تعديل 7/2024", u: "https://portal.eta.gov.eg/ar/content/qwanyn-aldrybt-ly-aldkhl" },
      { t: "النظام المبسط 0.4% — 1.5%", d: "قانون 6/2025 م10 و11 و12", u: "https://eta.gov.eg/sites/default/files/2025-02/law%5Fno.6.of%5F.2025.pdf" },
      { t: "الخصم والإضافة 1% و3% و5%", d: "قرار وزير المالية 405/2018 (م59 و70)", u: "https://ab-accountants.com/blog/withholding-tax-system-egypt/" },
      { t: "التأمينات — حدود 2026 وحصة الطرفين", d: "قانون 148/2019 وبيان الهيئة 30/11/2025", u: "https://www.nosi.gov.eg/ar/News/Pages/2025-11-30.aspx" },
      { t: "مواعيد السداد والتأخير في التأمينات", d: "قانون 148/2019 م121", u: "https://fahmqanon.com/laws/148-2019/121" },
      { t: "بيانات الفاتورة الإلكترونية", d: "قرار وزير المالية 188/2023 وم37 من قانون 206/2020", u: "https://www.egyin.com/article/36122/" }
    ];
    $("#sourcesList").innerHTML = srcs.map(function (s) {
      return '<div class="src"><b>' + esc(s.t) + "</b>" + esc(s.d) + '<br><a href="' + s.u + '" target="_blank" rel="noopener">' + s.u + "</a></div>";
    }).join("");
  }

  function renderEmployeeChip() { $("#employeeName").textContent = activeEmployee().name; }

  function switchEmployee(id) {
    if (!db.data[id]) db.data[id] = { clients: [] };
    db.active = id; save();
    renderEmployeeChip(); renderHome(); renderClients(); renderDue(); renderSettings();
    $("#empDialog").close();
  }

  function addEmployee() {
    var name = $("#empAddName").value.trim();
    if (!name) { alert("اكتب اسم الموظف."); return; }
    var id = uid("e");
    db.employees.push({ id: id, name: name });
    db.data[id] = { clients: [] };
    save(); $("#empAddName").value = ""; renderSettings(); renderEmployeeChip();
  }

  function openEmpDialog() {
    var box = $("#empDialogList");
    box.innerHTML = db.employees.map(function (e) {
      return '<div class="item"><div class="item-main"><div class="item-title">' + esc(e.name) + "</div>" +
        '<div class="item-meta">' + ((db.data[e.id] && db.data[e.id].clients) ? db.data[e.id].clients.length : 0) + " عميل</div></div>" +
        (e.id === db.active ? '<span class="badge green">الحالي</span>' :
          '<button class="btn small ghost" data-pick="' + e.id + '" type="button">اختيار</button>') + "</div>";
    }).join("");
    $$("[data-pick]").forEach(function (b) {
      b.addEventListener("click", function () { switchEmployee(b.getAttribute("data-pick")); });
    });
    var d = $("#empDialog");
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }

  /* ---------- نسخة احتياطية ---------- */
  function exportData() {
    var text = JSON.stringify(db, null, 2);
    var fname = "qaydhub-kit-" + todayISO() + ".json";
    if (window.QaydHubApp && window.QaydHubApp.saveJson) {
      try { window.QaydHubApp.saveJson(fname, text); toast("تم حفظ النسخة في مجلد التنزيلات"); }
      catch (e) { toast("تعذر حفظ الملف"); }
      return;
    }
    var blob = new Blob([text], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function importData(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var x = JSON.parse(fr.result);
        if (!x || !x.employees || !x.data) throw new Error("bad");
        if (!confirm("استبدال كل البيانات الحالية بالنسخة المستوردة؟")) return;
        db = x; if (!db.active) db.active = db.employees[0].id;
        save(); renderEmployeeChip(); renderHome(); renderClients(); renderDue(); renderSettings();
        $("#importMsg").textContent = "تم الاستيراد بنجاح.";
      } catch (e) {
        $("#importMsg").textContent = "الملف غير صالح.";
      }
    };
    fr.readAsText(file);
  }

  /* ================= التشغيل ================= */
  function init() {
    db = loadDB();
    if (!db.data[db.active]) db.active = db.employees[0].id;
    renderEmployeeChip();
    $("#verifiedOn").textContent = T.DATA.verifiedOn;
    renderInvLines();

    $$("#tabs button").forEach(function (b) {
      b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); });
    });
    $$("[data-goto]").forEach(function (b) {
      b.addEventListener("click", function () { setTab(b.getAttribute("data-goto")); });
    });

    // ض.ق.م
    $("#vatCalcBtn").addEventListener("click", calcVat);
    $("#vatRate").addEventListener("change", function () {
      $("#vatCustomWrap").classList.toggle("hidden", this.value !== "custom");
    });
    $("#vsCalcBtn").addEventListener("click", calcVatSettle);

    // الدخل
    $("#incCalcBtn").addEventListener("click", calcIncome);
    $("#incKind").addEventListener("change", function () {
      $("#incSIWrap").classList.toggle("hidden", this.value !== "salary");
    });
    $("#simpBtn").addEventListener("click", calcSimplified);

    // الخصم
    $("#whtBtn").addEventListener("click", calcWht);

    // التأمينات
    $("#siBtn").addEventListener("click", calcSI);

    // المواعيد
    $("#dueClient").addEventListener("change", renderDue);
    $("#dueWindow").addEventListener("change", renderDue);

    // العملاء
    $("#addClientBtn").addEventListener("click", function () { openClientForm(null); });
    $("#clientForm").addEventListener("submit", saveClientForm);
    $("#cfCancel").addEventListener("click", function () { $("#clientDialog").close(); });

    // الفاتورة
    $("#invLines").addEventListener("input", function (ev) {
      var el = ev.target;
      var i = el.getAttribute("data-i"), f = el.getAttribute("data-f");
      if (i == null || !f) return;
      invLines[+i][f] = el.value;
    });
    $("#invLines").addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-del]");
      if (!b) return;
      var i = +b.getAttribute("data-del");
      if (invLines.length === 1) { invLines[0] = { desc: "", code: "", qty: "1", price: "", rate: "0.14" }; }
      else invLines.splice(i, 1);
      renderInvLines();
    });
    $("#invAddLine").addEventListener("click", function () {
      invLines.push({ desc: "", code: "", qty: "1", price: "", rate: "0.14" });
      renderInvLines();
    });
    $("#invCheckBtn").addEventListener("click", checkInvoice);

    // الإعدادات
    $("#employeeChip").addEventListener("click", openEmpDialog);
    $("#empDialogClose").addEventListener("click", function () { $("#empDialog").close(); });
    $("#empAddBtn").addEventListener("click", addEmployee);
    $("#exportBtn").addEventListener("click", exportData);
    $("#importFile").addEventListener("change", function () { if (this.files[0]) importData(this.files[0]); });

    $("#demoStart").addEventListener("click", loadDemo);
    $("#demoExit").addEventListener("click", exitDemo);
    renderHome();

    if ("serviceWorker" in navigator && !(window.QaydHubApp && window.QaydHubApp.platform)) {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
