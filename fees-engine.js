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
  function getForeignTransition(fullAmount, state) {
    var kind = state.foreignTransitionKind;
    if (!kind) return null;

    var invalid = {valid: false, total: null, available: null, employedDays: null, nonEmployedDays: null, used: null};
    var date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(state.foreignTransitionDate || '');
    var used = allowance(state.foreignTransitionUsed, 0);
    if ((kind !== 'start' && kind !== 'end') || !date || used === null) return invalid;

    var year = Number(date[1]), month = Number(date[2]), day = Number(date[3]);
    var leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    var daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    if (!year || !daysInMonth || day < 1 || day > daysInMonth) return invalid;

    var employedDays = kind === 'start' ? daysInMonth - day + 1 : day - 1;
    var nonEmployedDays = daysInMonth - employedDays;
    // The effective day belongs to the status after the change.
    var prorated = Math.ceil(fullAmount * (nonEmployedDays * 10 + employedDays * 3) / (daysInMonth * 10));
    var total = Math.min(fullAmount, Math.max(prorated, used));
    return {
      valid: true,
      total: total,
      available: Math.max(0, total - used),
      employedDays: employedDays,
      nonEmployedDays: nonEmployedDays,
      used: used
    };
  }
  function getLimits(config, state) {
    var level = String(state.lv);
    var fullAmount = config.monthlyLimits[level];
    var transition = getForeignTransition(fullAmount, state);
    var careDefault = transition ? transition.available : Math.floor(fullAmount * (state.foreignCaregiver ? 0.3 : 1));
    var respiteDefault = config.respiteLimits[level];
    var rlimit = allowance(state.respiteAvailable, respiteDefault);
    var homeAllowed = transition
      ? transition.valid && transition.nonEmployedDays > 0 && state.transitionHomeConfirmed === true
      : !state.foreignCaregiver;
    return {
      careDefault: careDefault,
      respiteDefault: respiteDefault,
      limit: transition && !transition.valid ? null : allowance(state.careAvailable, careDefault),
      rlimit: rlimit,
      transition: transition,
      homeAllowed: homeAllowed,
      invalidRespiteLimit: rlimit > respiteDefault
    };
  }
  function selectionIssues(config, state, limits) {
    limits = limits || getLimits(config, state);
    var q = state.q || {};
    var hasHome = config.serviceItems.some(function (item) { return quantity(q[item.code]) > 0; });
    var hasIncludedRespite = config.otherItems.some(function (item) {
      return /^GA0[3-6]$/.test(item.code) && quantity(q[item.code]) > 0;
    });
    var hasRespiteBath = hasIncludedRespite && quantity(q.BD01) > 0;
    var hasRespiteTransport = hasIncludedRespite && quantity(q.BD03) > 0;
    var hasDayRespiteOverlap = quantity(state.days, 31) > 0 &&
      [q.GA03, q.GA04, q.GA06].some(function (count) { return quantity(count) > 0; });
    var hasHomeToiletingOverlap = quantity(q.BA24) > 0 && (quantity(q.BA01) > 0 || quantity(q.BA07) > 0);
    var issues = [];
    if (limits.transition && !limits.transition.valid) issues.push('foreign-transition');
    else if (!limits.homeAllowed && hasHome) issues.push('foreign-home');
    if (hasRespiteBath && !state.separateRespiteExtras) issues.push('respite-extras');
    if (hasRespiteTransport && !state.separateRespiteTransportDates) issues.push('respite-transport-date');
    if (hasDayRespiteOverlap && state.separateDayRespitePeriods !== true) issues.push('day-respite-period');
    if (hasHomeToiletingOverlap && state.separateHomeToiletingPeriods !== true) issues.push('home-toileting-period');
    if (limits.invalidRespiteLimit) issues.push('respite-allowance-limit');
    else if (limits.rlimit !== null) {
      var respiteSubtotal = config.otherItems.reduce(function (subtotal, item) {
        return item.code.startsWith('GA') ? subtotal + item.price * quantity(q[item.code]) : subtotal;
      }, 0);
      if (respiteSubtotal > limits.rlimit) issues.push('respite-excess-pending');
    }
    var nights = getOvernightLimit(config, state);
    if (nights.used === null || nights.used > nights.maximum) issues.push('invalid-overnight-used');
    else if (quantity(q.GA06) > nights.remaining) issues.push('overnight-limit');
    return {
      issues: issues,
      hasDayRespiteOverlap: hasDayRespiteOverlap,
      hasHomeToiletingOverlap: hasHomeToiletingOverlap,
      hasRespiteBath: hasRespiteBath,
      hasRespiteTransport: hasRespiteTransport,
      hasRespiteExtras: hasRespiteBath || hasRespiteTransport
    };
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
    var validation = selectionIssues(config, state, limits);
    if ((limits.limit === null && (!limits.transition || limits.transition.valid)) || limits.rlimit === null) {
      validation.issues.push('invalid-allowance');
    }
    var careLeft = limits.limit, respiteLeft = limits.rlimit;
    var r = {
      valid: validation.issues.length === 0,
      issues: validation.issues,
      hasDayRespiteOverlap: validation.hasDayRespiteOverlap,
      hasHomeToiletingOverlap: validation.hasHomeToiletingOverlap,
      hasRespiteExtras: validation.hasRespiteExtras,
      hasRespiteBath: validation.hasRespiteBath,
      hasRespiteTransport: validation.hasRespiteTransport,
      raw: 0, self: 0, gov: 0,
      careRaw: 0, respRaw: 0,
      limit: limits.limit, rlimit: limits.rlimit,
      excess: 0, rExcess: 0, careSelf: 0, respSelf: 0,
      det: [], hasFix: false
    };
    function add(item, count, category, unit, respite) {
      var qty = quantity(count);
      if (!qty) return;
      var subtotal = item.price * qty;
      r.det.push({code:item.code,cat:category,name:item.name,qty:qty,unit:unit,sub:subtotal});
      if (!r.valid) return;
      if (item.fixedCopay && subtotal > (respite ? respiteLeft : careLeft)) {
        r.valid = false;
        r.issues.push('shared-excess-pending');
        return;
      }
      r.raw += subtotal;
      if (respite) r.respRaw += subtotal; else r.careRaw += subtotal;
      for (var n = 0; n < qty; n++) {
        var available = respite ? respiteLeft : careLeft;
        var covered = Math.min(item.price, available);
        var excess = item.price - covered;
        var copay = item.fixedCopay
          ? item.fixedCopay[identity]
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
