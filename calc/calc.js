/* قيد هب · نواة حساب المرتبات المصرية 2026
 * مصادر: قانون التأمينات 148/2019 + بيان الهيئة 30/11/2025 (حد الاشتراك 2700–16700 من يناير 2026)
 * وقانون الدخل 91/2005 كما عدله 7/2024 (المادة 8 والإعفاء الشخصي 20,000). */
(function (root) {
  "use strict";
  const SI_EMPLOYEE = 0.11, SI_EMPLOYER = 0.1875;
  const SI_MIN = 2700, SI_MAX = 16700; // من 1 يناير 2026
  const PERSONAL_EXEMPTION = 20000;

  // الشرائح لصافي سنوي لا يتجاوز 600 ألف (بعد الإعفاء)
  const BASE_BRACKETS = [
    [40000, 0.00], [55000, 0.10], [70000, 0.15],
    [200000, 0.20], [400000, 0.225], [Infinity, 0.25]
  ];
  // أعمدة الدخول الأعلى: [حد الدخل الأقصى للعمود, [شرائح: حد أعلى، سعر]] بلا شريحة 0%
  const HIGH_COLUMNS = [
    [700000,  [[55000, 0.10], [70000, 0.15], [200000, 0.20], [400000, 0.225], [Infinity, 0.25]]],
    [800000,  [[70000, 0.15], [200000, 0.20], [400000, 0.225], [Infinity, 0.25]]],
    [900000,  [[200000, 0.20], [400000, 0.225], [Infinity, 0.25]]],
    [1200000, [[400000, 0.225], [Infinity, 0.25]]],
    [Infinity, [[1200000, 0.25], [Infinity, 0.275]]]
  ];

  function annualTax(taxableAnnual) {
    // taxableAnnual: صافي الدخل السنوي بعد الإعفاء الشخصي
    let t = Math.max(0, Math.floor(taxableAnnual / 10) * 10); // تقريب لأقرب 10 أدنى
    if (t === 0) return 0;
    let brackets = BASE_BRACKETS;
    if (t > 600000) {
      for (const [colMax, cols] of HIGH_COLUMNS) {
        if (t <= colMax) { brackets = cols; break; }
      }
    }
    let tax = 0, prev = 0;
    for (const [cap, rate] of brackets) {
      if (t > prev) {
        tax += (Math.min(t, cap) - prev) * rate;
        prev = cap;
      } else break;
    }
    return tax;
  }

  function compute(monthlyGross) {
    const g = Number(monthlyGross) || 0;
    if (g <= 0) return null;
    const siWage = Math.min(Math.max(g, SI_MIN), SI_MAX);
    const siEmployee = siWage * SI_EMPLOYEE;
    const siEmployer = siWage * SI_EMPLOYER;
    const annualNetBeforeExemption = (g - siEmployee) * 12;
    const taxable = Math.max(0, annualNetBeforeExemption - PERSONAL_EXEMPTION);
    const taxAnnual = annualTax(taxable);
    const taxMonthly = taxAnnual / 12;
    const net = g - siEmployee - taxMonthly;
    return {
      gross: g, siWage, siEmployee, siEmployer,
      annualNetBeforeExemption, taxable, taxAnnual, taxMonthly, net
    };
  }

  const api = { compute, annualTax, SI_MIN, SI_MAX, SI_EMPLOYEE, SI_EMPLOYER, PERSONAL_EXEMPTION };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PayrollCalc = api;
})(typeof self !== "undefined" ? self : this);
