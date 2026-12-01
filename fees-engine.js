(function (root) {
  'use strict';
  function quantity(value, maximum) {
    var number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(maximum || 9999, Math.floor(number))) : 0;
  }
  function allowance(value, fallback) {
    if (value === undefined || value === null || value === '') return fallback;
    var number = Number(value);
    return Number.isSafeInteger(number) && number >= 0 ? number : null;
  }
  function getLimits(config, state) {
    var level = String(state.lv);
    var careDefault = Math.floor(config.monthlyLimits[level] * (state.foreignCaregiver ? 0.3 : 1));
    var respiteDefault = config.respiteLimits[level];
    return {
      careDefault: careDefault,
      respiteDefault: respiteDefault,
      limit: allowance(state.careAvailable, careDefault),
      rlimit: allowance(state.respiteAvailable, respiteDefault)
    };
  }
  function selectionIssues(config, state) {
    var q = state.q || {};
    var hasHome = config.serviceItems.some(function (item) { return quantity(q[item.code]) > 0; });
    var hasRespite = config.otherItems.some(function (item) { return item.code.startsWith('GA') && quantity(q[item.code]) > 0; });
    var hasRespiteExtras = hasRespite && (quantity(q.BD01) > 0 || quantity(q.BD03) > 0);
    var issues = [];
    if (state.foreignCaregiver && hasHome) issues.push('foreign-home');
    if (hasRespiteExtras && !state.separateRespiteExtras) issues.push('respite-extras');
    var nights = getOvernightLimit(config, state);
    if (nights.used === null || nights.used > nights.maximum) issues.push('invalid-overnight-used');
    else if (quantity(q.GA06) > nights.remaining) issues.push('overnight-limit');
    return {issues: issues, hasRespiteExtras: hasRespiteExtras};
  }
  function getOvernightLimit(config, state) {
    var item = config.otherItems.find(function (item) { return item.code === 'GA06'; });
    var maximum = item && item.maxPerMonth || 15;
    var used = allowance(state.overnightUsed, 0);
    return {maximum:maximum,used:used,remaining:used === null ? 0 : Math.max(0, maximum-used)};
  }
  // Copayments are truncated per service unit. B/C and G allowances are separate.
  function calculate(config, state) {
    var identity = state.idn, level = String(state.lv);
    var rate = config.copayRates[identity].rate;
    var limits = getLimits(config, state);
    var validation = selectionIssues(config, state);
    if (limits.limit === null || limits.rlimit === null) validation.issues.push('invalid-allowance');
    var careLeft = limits.limit, respiteLeft = limits.rlimit;
    var r = {valid:validation.issues.length === 0,issues:validation.issues,hasRespiteExtras:validation.hasRespiteExtras,raw:0,self:0,gov:0,careRaw:0,respRaw:0,limit:limits.limit,rlimit:limits.rlimit,excess:0,rExcess:0,careSelf:0,respSelf:0,det:[],hasFix:false};
    function add(item, count, category, unit, respite) {
      var qty = quantity(count);
      if (!qty) return;
      var subtotal = item.price * qty;
      r.det.push({code:item.code,cat:category,name:item.name,qty:qty,unit:unit,sub:subtotal});
      if (!r.valid) return;
      r.raw += subtotal;
      if (respite) r.respRaw += subtotal; else r.careRaw += subtotal;
      for (var n = 0; n < qty; n++) {
        var available = respite ? respiteLeft : careLeft;
        var covered = Math.min(item.price, available);
        var excess = item.price - covered;
        var copay = item.fixedCopay
          ? Math.floor(item.fixedCopay[identity] * covered / item.price)
          : Math.floor(covered * rate + 1e-9);
        if (item.fixedCopay) r.hasFix = true;
        r.self += copay + excess;
        if (respite) {respiteLeft -= covered;r.respSelf += copay;r.rExcess += excess;}
        else {careLeft -= covered;r.careSelf += copay;r.excess += excess;}
      }
    }
    add({code:'day',price:config.dayCareRates[level][state.tm],name:'日間照顧（第 '+level+' 級／'+(state.tm==='full'?'全日':'半日')+'）'},quantity(state.days,31),'日間照顧','天',false);
    config.serviceItems.forEach(function(item){add(item,(state.q||{})[item.code],'居家照顧',item.unit||'次',false)});
    config.otherItems.forEach(function(item){var respite=item.code.startsWith('GA');add(item,(state.q||{})[item.code],respite?'喘息服務':'其他服務',item.unit,respite)});
    if (r.valid) r.gov = r.raw - r.self;
    else ['raw','self','gov','careRaw','respRaw','careSelf','respSelf','excess','rExcess'].forEach(function(key){r[key]=null;});
    return r;
  }
  root.JiukangFees = {calculate:calculate,getLimits:getLimits,selectionIssues:selectionIssues,getOvernightLimit:getOvernightLimit};
})(typeof window !== 'undefined' ? window : globalThis);
