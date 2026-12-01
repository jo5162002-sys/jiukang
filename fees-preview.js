// Keep the existing controls and palette; calculate all selected services locally.
(() => {
  const root = document.querySelector('#calculator');
  if (!root) return;
  const config = JSON.parse(document.querySelector('#fee-config').textContent);
  const identityButtons = [...root.querySelectorAll('[data-identity]')];
  const kindButtons = [...root.querySelectorAll('[data-service-kind]')];
  const dayTemplate = root.querySelector('[data-fee-settings]').cloneNode(true);
  const summary = root.querySelector('[data-fee-summary]');
  const initialState = () => ({idn:'general',lv:'2',tm:'full',days:0,q:{},foreignCaregiver:false,careAvailable:'',respiteAvailable:'',separateRespiteExtras:false,overnightUsed:0});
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
  const contextIndicator = root.querySelector('[data-fee-context-indicator]');
  const homeNotice = root.querySelector('#fee-home-notice');
  const clearHome = root.querySelector('[data-clear-home]');
  const overlap = document.createElement('div');
  overlap.className = 'fee-confirmation';
  overlap.hidden = true;
  overlap.innerHTML = '<p id="fee-separate-help">日間及夜間喘息已含交通接送及協助沐浴。同次服務請勿再選社區沐浴或交通；若是其他日期或另一次服務，請確認後繼續試算。</p><label class="fee-check"><input id="fee-separate-services" type="checkbox" aria-describedby="fee-separate-help"><span>我確認所選社區沐浴／交通為非喘息同次的服務。</span></label>';
  const overlapInput = overlap.querySelector('input');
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
  function render() {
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
      b.disabled=state.foreignCaregiver && b.dataset.serviceKind==='home';
    });
    const limits=window.JiukangFees.getLimits(config,state);
    employmentInputs.forEach(input=>{
      input.checked=(input.value==='yes')===state.foreignCaregiver;
      input.closest('label').classList.toggle('is-selected',input.checked);
    });
    employmentStatus.hidden=!state.foreignCaregiver;
    homeDescription.textContent=state.foreignCaregiver?'此聘僱情況不適用補助試算':defaultHomeDescription;
    careInput.value=state.careAvailable;
    respiteInput.value=state.respiteAvailable;
    careInput.placeholder=`預設 ${fmt(limits.careDefault)}`;
    respiteInput.placeholder=`預設 ${fmt(limits.respiteDefault)}`;
    careInput.setAttribute('aria-invalid',String(limits.limit===null));
    respiteInput.setAttribute('aria-invalid',String(limits.rlimit===null));
    contextNote.textContent=`${state.foreignCaregiver?'已聘僱外籍看護或幫傭，照顧預設額度為30%。':'未聘僱外籍看護或幫傭。'}照顧${state.careAvailable===''?'預設本月額度尚未使用、無保留額度':'依已填核定餘額'}；喘息${state.respiteAvailable===''?'預設本年額度尚未使用':'依已填年度餘額'}。`;
    const adjusted=state.careAvailable!=='' || state.respiteAvailable!=='' || Number(state.overnightUsed)!==0;
    contextIndicator.hidden=!adjusted;
    root.querySelector('#fee-default-limits').textContent=`第 ${state.lv} 級預設：照顧及專業服務 $${fmt(limits.careDefault)}／月；喘息 $${fmt(limits.respiteDefault)}／年。`;
    const hasHome=config.serviceItems.some(item=>(state.q[item.code]||0)>0);
    homeNotice.hidden=!state.foreignCaregiver || !hasHome;
    clearHome.hidden=!state.foreignCaregiver || !hasHome;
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
      const amount=Math.floor(config.monthlyLimits[option.value]*(state.foreignCaregiver?0.3:1));
      option.textContent=`第 ${option.value} 級（照顧月額度 $${fmt(amount)}${state.foreignCaregiver?'／30%':''}）`;
    });
    panel.querySelectorAll('[data-fee-code]').forEach(row => {
      const count=state.q[row.dataset.feeCode]||0;
      row.querySelector('[data-quantity]').textContent=count;
      row.querySelector('[data-quantity-change="-1"]').disabled=count===0;
      const maximum=row.dataset.feeCode==='GA06'?nights.remaining:9999;
      row.querySelector('[data-quantity-change="1"]').disabled=count>=maximum || (state.foreignCaregiver && kind==='home');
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
      warning.textContent=`超過給付額度部分：$${fmt(result.excess+result.rExcess)}，已計入自付額。`;
      empty.append(document.createTextNode('\n'),warning);
    }
    overlap.hidden=!result.hasRespiteExtras;
    overlapInput.checked=state.separateRespiteExtras;
    const messages={
      'foreign-home':'此聘僱情況不適用已選的居家補助試算。請確認聘僱情況或取消居家項目；例外核定或自費服務請另洽久康。',
      'respite-extras':'請先確認沐浴／交通並非喘息同次服務，或移除重複項目，再查看金額。',
      'invalid-allowance':'可用額度請填入0或以上的整數；留空則使用預設額度。',
      'invalid-overnight-used':'本月已住宿日數請填0至15的整數，再查看金額。',
      'overnight-limit':'已住宿與本次預計住宿合計不得超過每月15日；請減少夜間住宿次數後再試算。'
    };
    status.textContent=result.issues.map(issue=>messages[issue]).join(' ');
    status.hidden=result.valid;
    if(result.issues.some(issue=>['foreign-home','invalid-allowance','invalid-overnight-used','overnight-limit'].includes(issue))) {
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
        if(excess>0){const warning=document.createElement('strong');warning.className='fee-excess-warning';warning.textContent=`；超額 $${fmt(excess)}（已計入自付）`;line.append(warning);}
        allowanceView.append(line);
      });
    }
    rawValue.textContent=result.valid?'$'+fmt(result.raw):'—';
    selfValue.textContent=result.valid?'$'+fmt(result.self):'—';
    govtValue.textContent=result.valid?'$'+fmt(result.gov):'—';
    summary.setAttribute('aria-live','polite');
  }
  function switchKind(next) {
    if(state.foreignCaregiver && next==='home')return;
    kind=next;
    const replacement=next==='day'?dayTemplate.cloneNode(true):document.querySelector('#fee-'+next).content.firstElementChild.cloneNode(true);
    settings().replaceWith(replacement);render();
  }
  root.addEventListener('click', e=>{
    const button=e.target.closest('button');if(!button || button.disabled)return;
    if(button.hasAttribute('data-open-fee-context')) {
      if(clearHome.hidden)root.querySelector('.fee-context').open=true;
      const target=(!clearHome.hidden?clearHome:null) || root.querySelector('.fee-context [aria-invalid="true"]') || root.querySelector('#fee-overnight-used');
      target.focus();target.scrollIntoView({block:'center'});return;
    }
    if(button.dataset.identity)state.idn=button.dataset.identity;
    else if(button.dataset.serviceKind){switchKind(button.dataset.serviceKind);return;}
    else if(button.dataset.period)state.tm=button.dataset.period;
    else if(button.dataset.dayChange)state.days=clamped(state.days+Number(button.dataset.dayChange),31);
    else if(button.dataset.quantityChange){
      const code=button.closest('[data-fee-code]').dataset.feeCode;
      const change=Number(button.dataset.quantityChange);
      const maximum=code==='GA06' && change>0?window.JiukangFees.getOvernightLimit(config,state).remaining:9999;
      state.q[code]=clamped((state.q[code]||0)+change,maximum);
      if(code.startsWith('GA') || code==='BD01' || code==='BD03')state.separateRespiteExtras=false;
    } else if(button.hasAttribute('data-clear-home')) {
      config.serviceItems.forEach(item=>delete state.q[item.code]);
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
      if(next===state.foreignCaregiver)return;
      const hadCustomBalance=state.careAvailable!=='';
      state.foreignCaregiver=next;state.careAvailable='';
      contextStatus.textContent=hadCustomBalance?'聘僱情況已變更，照顧餘額已重設；如有核定餘額請重新填寫。':'';
      if(state.foreignCaregiver && kind==='home'){switchKind('day');return;}
    } else if(e.target===overlapInput)state.separateRespiteExtras=overlapInput.checked;
    else if(e.target.matches('[data-fee-settings] select')){
      state.lv=e.target.value;state.careAvailable='';state.respiteAvailable='';
      contextStatus.textContent='等級已變更，兩項額度已恢復預設值；若有個別核定餘額，請重新填寫。';
    } else return;
    render();
  });
  root.addEventListener('input', e=>{
    if(e.target.id==='fee-overnight-used'){
      state.overnightUsed=e.target.validity.badInput?NaN:e.target.value;
      render();
    } else if(e.target===careInput || e.target===respiteInput){
      const key=e.target===careInput?'careAvailable':'respiteAvailable';
      state[key]=e.target.validity.badInput?NaN:e.target.value;
      render();
    } else if(e.target.matches('[data-fee-settings="day"] input[type="number"], [data-fee-settings="day"] input[type="range"]')){
      state.days=clamped(e.target.value,31);render();
    }
  });
  render();
})();
