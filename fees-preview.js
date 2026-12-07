// Keep the existing controls and palette; calculate all selected services locally.
(() => {
  const root = document.querySelector('#calculator');
  if (!root) return;
  const config = JSON.parse(document.querySelector('#fee-config').textContent);
  const identityButtons = [...root.querySelectorAll('[data-identity]')];
  const kindButtons = [...root.querySelectorAll('[data-service-kind]')];
  const dayTemplate = root.querySelector('[data-fee-settings]').cloneNode(true);
  const summary = root.querySelector('[data-fee-summary]');
  const initialState = () => ({
    idn:'general',lv:'2',tm:'full',days:0,q:{},foreignCaregiver:false,
    foreignTransitionKind:'',foreignTransitionDate:'',foreignTransitionUsed:'',transitionHomeConfirmed:false,
    careAvailable:'',respiteAvailable:'',separateRespiteExtras:false,separateRespiteTransportDates:false,
    separateDayRespitePeriods:false,separateHomeToiletingPeriods:false,overnightUsed:0
  });
  let state = initialState();
  let kind = 'day';
  const labels = {day:'日間照顧',home:'居家照顧',other:'其他服務'};
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const clamped = (v,max) => Math.min(max,Math.max(0,Math.floor(Number(v)||0)));
  const empty = summary.querySelector('.text-center');
  const valueAfter = label => [...summary.querySelectorAll('div,span')].find(n => n.childElementCount===0 && n.textContent.trim()===label)?.nextElementSibling;
  const rawValue = valueAfter('總費用（未補助）');
  const selfValue = valueAfter('民眾自付額');
  const govtValue = valueAfter('政府補助金額');
  const activeIdentity = identityButtons[0].className;
  const inactiveIdentity = identityButtons[1].className;
  const activeKind = kindButtons[0].className;
  const inactiveKind = kindButtons[1].className;
  const identityDot = identityButtons[0].querySelector('.absolute')?.cloneNode(true);
  const employmentInputs = [...root.querySelectorAll('input[name="fee-employment"]')];
  const employmentStatus = root.querySelector('#fee-employment-status');
  const homeDescription = root.querySelector('[data-home-description]');
  const defaultHomeDescription = homeDescription.textContent;
  const careInput = root.querySelector('#fee-care-available');
  const respiteInput = root.querySelector('#fee-respite-available');
  const contextNote = root.querySelector('#fee-context-note');
  const contextStatus = root.querySelector('#fee-context-status');
  const contextDetails = root.querySelector('.fee-context');
  const transitionDetails = root.querySelector('.fee-transition');
  const transitionKind = root.querySelector('#fee-transition-kind');
  const transitionFields = root.querySelector('#fee-transition-fields');
  const transitionDate = root.querySelector('#fee-transition-date');
  const transitionUsed = root.querySelector('#fee-transition-used');
  const transitionHome = root.querySelector('#fee-transition-home');
  const transitionResult = root.querySelector('#fee-transition-result');
  const contextIndicator = root.querySelector('[data-fee-context-indicator]');
  const homeNotice = root.querySelector('#fee-home-notice');
  const clearHome = root.querySelector('[data-clear-home]');
  const overlap = document.createElement('div');
  overlap.className = 'fee-confirmation';
  overlap.hidden = true;
  overlap.innerHTML = `
    <div data-respite-transport>
      <p id="fee-transport-help">同一機構為同一個案在同一天提供喘息和接送時，BD03 不予核給。請扣除與喘息同日的接送趟次。</p>
      <label class="fee-check"><input id="fee-separate-transport-dates" type="checkbox" aria-describedby="fee-transport-help"><span>我確認所選 BD03 接送與喘息安排在不同日期。</span></label>
    </div>
    <div data-respite-bath>
      <p id="fee-separate-help">喘息服務已含協助沐浴。若另有經核定的獨立沐浴服務，可併入試算。</p>
      <label class="fee-check"><input id="fee-separate-services" type="checkbox" aria-describedby="fee-separate-help"><span>我確認所選社區沐浴並非喘息同次的服務。</span></label>
    </div>
    <div data-day-respite-periods>
      <p id="fee-day-respite-periods-help">同一位長輩的日間照顧與喘息服務若在同一時段，不可併計。請先移除重疊的服務。</p>
      <label class="fee-check"><input id="fee-separate-day-respite-periods" type="checkbox" aria-describedby="fee-day-respite-periods-help"><span>我確認所選日照與喘息的服務時段沒有重疊。</span></label>
    </div>
    <div data-home-toileting-periods>
      <p id="fee-home-toileting-periods-help">若協助排泄（BA24）是在基本身體清潔（BA01）或協助沐浴及洗頭（BA07）過程中提供，請移除該次 BA24。</p>
      <label class="fee-check"><input id="fee-separate-home-toileting-periods" type="checkbox" aria-describedby="fee-home-toileting-periods-help"><span>我確認所選 BA24 是另外安排的獨立服務。</span></label>
    </div>`;
  const overlapInput = overlap.querySelector('#fee-separate-services');
  const transportInput = overlap.querySelector('#fee-separate-transport-dates');
  const bathConfirmation = overlap.querySelector('[data-respite-bath]');
  const transportConfirmation = overlap.querySelector('[data-respite-transport]');
  const dayRespiteConfirmation = overlap.querySelector('[data-day-respite-periods]');
  const homeToiletingConfirmation = overlap.querySelector('[data-home-toileting-periods]');
  const dayRespiteInput = overlap.querySelector('#fee-separate-day-respite-periods');
  const homeToiletingInput = overlap.querySelector('#fee-separate-home-toileting-periods');
  const allowanceView = document.createElement('div');
  allowanceView.className = 'fee-allowances';
  allowanceView.setAttribute('data-fee-allowances','');
  const allowanceDetails = document.createElement('details');
  allowanceDetails.className = 'fee-allowance-details';
  const allowanceLabel = document.createElement('summary');
  allowanceLabel.textContent = '查看額度明細';
  allowanceDetails.append(allowanceLabel, allowanceView);
  const status = document.createElement('p');
  status.className = 'fee-calculation-status';
  status.setAttribute('role','status');
  empty.after(overlap, status);
  empty.parentElement.append(allowanceDetails);

  function settings(){return root.querySelector('[data-fee-settings]');}
  function setDayCount(value) {
    const days = clamped(value,31);
    if (days !== state.days) state.separateDayRespitePeriods = false;
    state.days = days;
  }
  function renderTransition(transition) {
    transitionKind.value = state.foreignTransitionKind;
    transitionFields.hidden = !transition;
    transitionDate.value = state.foreignTransitionDate;
    transitionUsed.value = Number.isNaN(state.foreignTransitionUsed) ? '' : state.foreignTransitionUsed;
    transitionHome.checked = state.transitionHomeConfirmed;
    transitionHome.disabled = !transition?.valid || transition.nonEmployedDays === 0;
    transitionDate.setAttribute('aria-invalid',String(Boolean(transition && !state.foreignTransitionDate)));
    transitionUsed.setAttribute('aria-invalid',String(Boolean(transition && state.foreignTransitionDate && !transition.valid)));
    let resultText = '';
    if (transition && !transition.valid) {
      resultText = '請填異動生效日，異動前已扣額度須為 0 或以上的整數。';
    } else if (transition) {
      resultText = `未聘期間 ${transition.nonEmployedDays} 日、聘僱期間 ${transition.employedDays} 日。當月額度估算 $${fmt(transition.total)}，扣除異動前已用額度後可用 $${fmt(transition.available)}。`;
      if (state.careAvailable !== '') resultText += '總表採用您填寫的核定餘額。';
    }
    if (transitionResult.textContent !== resultText) transitionResult.textContent = resultText;
  }

  function render() {
    const limits = window.JiukangFees.getLimits(config,state);
    const {transition} = limits;
    identityButtons.forEach(b => {
      const active = b.dataset.identity === state.idn;
      b.className = active ? activeIdentity : inactiveIdentity;
      b.setAttribute('aria-pressed',String(active));
      b.querySelector('.absolute')?.remove();
      if(active && identityDot)b.prepend(identityDot.cloneNode(true));
    });
    kindButtons.forEach(b => {
      const active = b.dataset.serviceKind === kind;
      b.className=active?activeKind:inactiveKind;
      b.setAttribute('aria-pressed',String(active));
      b.disabled=!limits.homeAllowed && b.dataset.serviceKind==='home';
    });
    renderTransition(transition);
    employmentInputs.forEach(input=>{
      input.checked=!transition && (input.value==='yes')===state.foreignCaregiver;
      input.closest('label').classList.toggle('is-selected',input.checked);
    });
    employmentStatus.hidden=!transition && !state.foreignCaregiver;
    employmentStatus.textContent=transition?'已選外籍看護轉換當月，請依核定的服務期間試算。':'已依聘僱情況調整試算。';
    const unavailableHome=transition?'須確認居家服務的核定期間':'此聘僱情況不適用補助試算';
    homeDescription.textContent=limits.homeAllowed?defaultHomeDescription:unavailableHome;
    careInput.value=state.careAvailable;
    respiteInput.value=state.respiteAvailable;
    careInput.placeholder=limits.careDefault===null?'請先完成異動資料':`預設 ${fmt(limits.careDefault)}`;
    respiteInput.placeholder=`預設 ${fmt(limits.respiteDefault)}`;
    respiteInput.max=limits.respiteDefault;
    careInput.setAttribute('aria-invalid',String(limits.limit===null && (!transition || transition.valid)));
    respiteInput.setAttribute('aria-invalid',String(limits.rlimit===null || limits.invalidRespiteLimit));
    const employmentNote=transition?'依外看轉換當月計算照顧額度。':state.foreignCaregiver?'已聘僱外籍看護或幫傭，照顧預設額度為 30%。':'未聘僱外籍看護或幫傭。';
    const careNote=state.careAvailable!==''?'照顧依已填核定餘額。':transition?'預設扣除異動前已用額度。':'照顧預設本月額度尚未使用，且無保留額度。';
    const respiteNote=state.respiteAvailable===''?'喘息預設本年度額度尚未使用。':'喘息依已填年度餘額。';
    contextNote.textContent=employmentNote+careNote+respiteNote;
    contextIndicator.hidden=!transition && state.careAvailable==='' && state.respiteAvailable==='' && Number(state.overnightUsed)===0;
    const defaultCare=limits.careDefault===null?'照顧及專業服務待填':`照顧及專業服務 $${fmt(limits.careDefault)}${transition?'（轉換當月可用估算）':'／月'}`;
    root.querySelector('#fee-default-limits').textContent=`第 ${state.lv} 級預設 ${defaultCare}。喘息 $${fmt(limits.respiteDefault)}／年。`;
    const hasHome=config.serviceItems.some(item=>(state.q[item.code]||0)>0);
    homeNotice.hidden=limits.homeAllowed || !hasHome;
    clearHome.hidden=homeNotice.hidden;
    const panel=settings();
    const nights=window.JiukangFees.getOvernightLimit(config,state);
    const usedNightsInput=root.querySelector('#fee-overnight-used');
    if(usedNightsInput){
      usedNightsInput.value=Number.isNaN(state.overnightUsed)?'':state.overnightUsed;
      usedNightsInput.setAttribute('aria-invalid',String(nights.used===null || nights.used>nights.maximum));
      root.querySelector('[data-overnight-remaining]').textContent=nights.used===null || nights.used>nights.maximum
        ? '已住宿日數請填0至15的整數。'
        : `本月尚可安排${nights.remaining}日`;
    }
    panel.querySelector('select').value=state.lv;
    panel.querySelectorAll('select option').forEach(option=>{
      const fullMonthForeign=state.foreignCaregiver && !transition;
      const amount=Math.floor(config.monthlyLimits[option.value]*(fullMonthForeign?0.3:1));
      option.textContent=`第 ${option.value} 級（${transition?'標準月額度':'照顧月額度'} $${fmt(amount)}${fullMonthForeign?'／30%':''}）`;
    });
    panel.querySelectorAll('[data-fee-code]').forEach(row => {
      const count=state.q[row.dataset.feeCode]||0;
      row.querySelector('[data-quantity]').textContent=count;
      row.querySelector('[data-quantity-change="-1"]').disabled=count===0;
      const maximum=row.dataset.feeCode==='GA06'?nights.remaining:9999;
      row.querySelector('[data-quantity-change="1"]').disabled=count>=maximum || (!limits.homeAllowed && kind==='home');
      row.classList.toggle('border-accent',count>0);
      row.classList.toggle('bg-accent-pale',count>0);
      row.classList.toggle('border-gray-100',count===0);
      row.classList.toggle('bg-white',count===0);
    });
    if(kind==='day') {
      panel.querySelectorAll('input').forEach(i=>i.value=state.days);
      panel.querySelector('[data-day-change="-1"]').disabled=state.days===0;
      panel.querySelector('[data-day-change="1"]').disabled=state.days===31;
      panel.querySelectorAll('[data-period]').forEach(b=>{
        const selected=b.dataset.period===state.tm;
        b.classList.toggle('border-accent',selected);b.classList.toggle('bg-accent-pale',selected);
        b.classList.toggle('border-gray-100',!selected);b.classList.toggle('text-primary-light',!selected);
        b.setAttribute('aria-pressed',String(selected));
      });
      const unit=config.dayCareRates[state.lv][state.tm];
      const row=panel.querySelector('.mt-4.flex.items-center.justify-between');
      row.children[0].textContent=`單價 $${fmt(unit)} / ${state.tm==='full'?'全日':'半日'}`;
      row.children[1].textContent=`費用 $${fmt(unit*state.days)}`;
    }
    const result=window.JiukangFees.calculate(config,state);
    const categories=[...new Set(result.det.map(x=>x.cat))];
    summary.dataset.summaryKind=categories.length>1?'combined':kind;
    summary.querySelector('h2').textContent=categories.length>1?'費用試算總表（合併使用）':`費用試算總表（${categories[0]||labels[kind]}）`;
    empty.textContent=result.det.length ? result.det.map(x=>`${x.name} × ${x.qty}${x.unit}：$${fmt(x.sub)}`).join('\n') : '請先選擇服務項目';
    empty.style.whiteSpace='pre-line';
    if(result.valid && result.excess+result.rExcess>0) {
      const warning=document.createElement('strong');
      warning.className='fee-excess-warning';
      warning.textContent=`超額差額估算 $${fmt(result.excess+result.rExcess)}，已計入預估自付額。實際超額收費依主管機關核定的項目及金額。`;
      empty.append(document.createTextNode('\n'),warning);
    }
    overlap.hidden=!(result.hasRespiteExtras || result.hasDayRespiteOverlap || result.hasHomeToiletingOverlap);
    bathConfirmation.hidden=!result.hasRespiteBath;
    transportConfirmation.hidden=!result.hasRespiteTransport;
    dayRespiteConfirmation.hidden=!result.hasDayRespiteOverlap;
    homeToiletingConfirmation.hidden=!result.hasHomeToiletingOverlap;
    overlapInput.checked=state.separateRespiteExtras;
    transportInput.checked=state.separateRespiteTransportDates;
    dayRespiteInput.checked=state.separateDayRespitePeriods;
    homeToiletingInput.checked=state.separateHomeToiletingPeriods;
    const messages={
      'foreign-home':transition
        ? '本次居家服務須全數安排在未聘期間且經照管中心核定。請確認期間，或取消不適用的項目。'
        : '整月聘僱的情況不適用已選的居家補助試算。經核定的照顧空窗可另依異動日期試算。',
      'foreign-transition':'請先完成外籍看護異動日期及異動前已扣額度。',
      'respite-extras':'請確認社區沐浴屬獨立服務，或移除該項目。',
      'respite-transport-date':'請確認 BD03 接送與喘息在不同日期，或移除重複的接送趟次。確認前暫不顯示補助金額。',
      'day-respite-period':'請確認日照與喘息的服務時段沒有重疊，或移除重疊的項目。',
      'home-toileting-period':'請確認 BA24 是獨立服務，或移除已包含於 BA01、BA07 的協助排泄次數。',
      'invalid-allowance':'可用額度請填入 0 或以上的整數，留空則使用預設額度。',
      'respite-allowance-limit':`第 ${state.lv} 級喘息年度餘額上限為 $${fmt(limits.respiteDefault)}。請填寫本年度實際核定餘額。`,
      'shared-excess-pending':'共用服務超額算法待確認。家務協助（共用）或代購（共用）遇到額度不足時，暫不顯示自付及補助合計，請依核定照顧計畫與收費確認。',
      'respite-excess-pending':'喘息最後一組額度不足，扣額、自付與補助待確認，暫不顯示合計。',
      'invalid-overnight-used':'本月已住宿日數請填 0 至 15 的整數，再查看金額。',
      'overnight-limit':'已住宿與本次預計住宿合計不得超過每月 15 日，請減少夜間住宿次數後再試算。'
    };
    status.textContent=result.issues.map(issue=>messages[issue]).join(' ');
    status.hidden=result.valid;
    if(result.issues.some(issue=>['foreign-home','foreign-transition','invalid-allowance','respite-allowance-limit','invalid-overnight-used','overnight-limit'].includes(issue))) {
      const adjust=document.createElement('button');
      adjust.type='button';adjust.dataset.openFeeContext='';adjust.textContent='調整試算條件';
      status.append(document.createTextNode(' '),adjust);
    }
    allowanceView.replaceChildren();
    allowanceDetails.hidden=!result.valid || result.det.length===0;
    if(result.valid) {
      const rows=[['照顧及專業（本月）',result.careRaw,result.limit,result.excess],['喘息服務（本年）',result.respRaw,result.rlimit,result.rExcess]];
      rows.forEach(([label,used,available,excess])=>{
        const line=document.createElement('p');
        line.textContent=`${label}：本次選取 $${fmt(used)} ／ 可用 $${fmt(available)}`;
        if(excess>0){const warning=document.createElement('strong');warning.className='fee-excess-warning';warning.textContent=`，超額估算 $${fmt(excess)}`;line.append(warning);}
        allowanceView.append(line);
      });
    }
    rawValue.textContent=result.valid?'$'+fmt(result.raw):'—';
    selfValue.textContent=result.valid?'$'+fmt(result.self):'—';
    govtValue.textContent=result.valid?'$'+fmt(result.gov):'—';
    summary.setAttribute('aria-live','polite');
  }
  function switchKind(next) {
    if(next==='home' && !window.JiukangFees.getLimits(config,state).homeAllowed)return;
    kind=next;
    const replacement=next==='day'?dayTemplate.cloneNode(true):document.querySelector('#fee-'+next).content.firstElementChild.cloneNode(true);
    settings().replaceWith(replacement);render();
  }
  root.addEventListener('click', e=>{
    const button=e.target.closest('button');if(!button || button.disabled)return;
    if(button.hasAttribute('data-open-fee-context')) {
      contextDetails.open=true;
      if (state.foreignTransitionKind) transitionDetails.open=true;
      const invalid = contextDetails.querySelector('[aria-invalid="true"]');
      const target = invalid || (!clearHome.hidden
        ? (state.foreignTransitionKind && !transitionHome.disabled ? transitionHome : clearHome)
        : root.querySelector('#fee-overnight-used'));
      target.focus();target.scrollIntoView({block:'center'});return;
    }
    if(button.dataset.identity)state.idn=button.dataset.identity;
    else if(button.dataset.serviceKind){switchKind(button.dataset.serviceKind);return;}
    else if(button.dataset.period){
      if (button.dataset.period !== state.tm) state.separateDayRespitePeriods = false;
      state.tm=button.dataset.period;
    }
    else if(button.dataset.dayChange)setDayCount(state.days+Number(button.dataset.dayChange));
    else if(button.dataset.quantityChange){
      const code=button.closest('[data-fee-code]').dataset.feeCode;
      const change=Number(button.dataset.quantityChange);
      const maximum=code==='GA06' && change>0?window.JiukangFees.getOvernightLimit(config,state).remaining:9999;
      state.q[code]=clamped((state.q[code]||0)+change,maximum);
      if(code.startsWith('GA')){
        state.separateRespiteExtras=false;
        state.separateRespiteTransportDates=false;
        state.separateDayRespitePeriods=false;
      }
      if(code==='BD01')state.separateRespiteExtras=false;
      if(code==='BD03')state.separateRespiteTransportDates=false;
      if(code==='BA01' || code==='BA07' || code==='BA24')state.separateHomeToiletingPeriods=false;
    } else if(button.hasAttribute('data-clear-home')) {
      config.serviceItems.forEach(item=>delete state.q[item.code]);
      state.separateHomeToiletingPeriods=false;
      contextStatus.textContent='已取消居家照顧項目，保留日照與其他服務。';
    } else if(button.classList.contains('reset-btn')) {
      state=initialState();contextStatus.textContent='已清除全部試算內容與條件。';
      root.querySelectorAll('details').forEach(details=>details.open=false);
      switchKind('day');return;
    } else return;
    render();
  });
  root.addEventListener('change', e=>{
    if(employmentInputs.includes(e.target)){
      const next=e.target.value==='yes';
      if(next===state.foreignCaregiver && !state.foreignTransitionKind)return;
      const hadCustomBalance=state.careAvailable!=='';
      state.foreignCaregiver=next;state.careAvailable='';
      state.foreignTransitionKind='';state.foreignTransitionDate='';state.foreignTransitionUsed='';state.transitionHomeConfirmed=false;
      contextStatus.textContent=hadCustomBalance?'聘僱情況已變更，照顧餘額已重設，請重新填寫核定餘額。':'';
      if(state.foreignCaregiver && kind==='home'){switchKind('day');return;}
    } else if(e.target===transitionKind || e.target===transitionDate){
      const hadCustomBalance=state.careAvailable!=='';
      const previousMonth = state.foreignTransitionDate.slice(0,7);
      const changedMonth = previousMonth && previousMonth !== transitionDate.value.slice(0,7);
      state.foreignTransitionKind=transitionKind.value;
      state.foreignTransitionDate=transitionDate.value;
      state.transitionHomeConfirmed=false;
      state.careAvailable='';
      if (changedMonth) state.foreignTransitionUsed='';
      contextStatus.textContent=changedMonth
        ? '已清除前一個月的已扣額度，請填寫新月份的已扣額度。有手填的核定餘額時，也請重新填寫。'
        : hadCustomBalance?'異動條件已變更，照顧餘額已重設，請重新填寫核定餘額。':'';
      if (!state.foreignTransitionKind) {
        state.foreignTransitionDate='';
        state.foreignTransitionUsed='';
      }
    } else if(e.target===transitionHome)state.transitionHomeConfirmed=transitionHome.checked;
    else if(e.target===overlapInput)state.separateRespiteExtras=overlapInput.checked;
    else if(e.target===transportInput)state.separateRespiteTransportDates=transportInput.checked;
    else if(e.target===dayRespiteInput)state.separateDayRespitePeriods=dayRespiteInput.checked;
    else if(e.target===homeToiletingInput)state.separateHomeToiletingPeriods=homeToiletingInput.checked;
    else if(e.target.matches('[data-fee-settings] select')){
      state.lv=e.target.value;state.careAvailable='';state.respiteAvailable='';state.transitionHomeConfirmed=false;
      contextStatus.textContent='等級已變更，兩項額度已恢復預設值；若有個別核定餘額，請重新填寫。';
    } else return;
    render();
  });
  root.addEventListener('input', e=>{
    if(e.target.id==='fee-overnight-used'){
      state.overnightUsed=e.target.validity.badInput?NaN:e.target.value;
      render();
    } else if(e.target===transitionUsed){
      state.foreignTransitionUsed=transitionUsed.validity.badInput?NaN:transitionUsed.value;
      render();
    } else if(e.target===careInput || e.target===respiteInput){
      const key=e.target===careInput?'careAvailable':'respiteAvailable';
      state[key]=e.target.validity.badInput?NaN:e.target.value;
      render();
    } else if(e.target.matches('[data-fee-settings="day"] input[type="number"], [data-fee-settings="day"] input[type="range"]')){
      setDayCount(e.target.value);render();
    }
  });
  render();
})();
