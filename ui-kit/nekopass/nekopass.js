(()=>{
  const root=document.querySelector('.np-lab');
  if(!root)return;
  const screenButtons=[...root.querySelectorAll('[data-screen]')];
  const views=[...root.querySelectorAll('[data-view]')];
  const quickToggle=root.querySelector('[data-quick-access]');
  const quick=root.querySelector('[data-quick]');
  const unlockZone=root.querySelector('[data-unlock-zone]');
  const unlockHandle=root.querySelector('[data-unlock-handle]');
  const mockupHead=root.querySelector('[data-mockup-head]');
  const dashboardScroll=root.querySelector('[data-dashboard-scroll]');
  const grid=root.querySelector('[data-tile-grid]');
  const editButton=root.querySelector('[data-edit-tiles]');
  const editbar=root.querySelector('[data-editbar]');
  const finishEdit=root.querySelector('[data-finish-edit]');
  const visibilityButton=root.querySelector('[data-visibility]');
  const sheet=root.querySelector('[data-sheet]');
  const closeSheet=root.querySelector('[data-close-sheet]');
  const visibilityList=root.querySelector('[data-visibility-list]');
  const toastBox=root.querySelector('[data-toast-box]');
  let editing=false,toastTimer=0,dragging=null,dropTarget=null,pointerDrag=null,autoScrollRaf=0;
  const originalOrder=[...grid.children];

  const iconUse=node=>node.querySelector('use')?.getAttribute('href')||'#np-grid';
  const tileName=node=>node.querySelector('strong')?.textContent?.trim()||'Kafelek';

  function showToast(text){
    clearTimeout(toastTimer);
    toastBox.textContent=text;
    toastBox.hidden=false;
    toastTimer=setTimeout(()=>toastBox.hidden=true,1500);
  }

  function showScreen(name){
    views.forEach(v=>v.hidden=v.dataset.view!==name);
    screenButtons.forEach(b=>b.classList.toggle('is-active',b.dataset.screen===name));
    if(name!=='dashboard')setEditing(false);
  }
  screenButtons.forEach(b=>b.addEventListener('click',()=>showScreen(b.dataset.screen)));

  // Password list prototype: local demo entries only; no secrets are rendered.
  const passwordTile=root.querySelector('[data-open-passwords]');
  const passwordList=root.querySelector('[data-password-list]');
  const passwordSearch=root.querySelector('[data-password-search]');
  const passwordEmpty=root.querySelector('[data-password-empty]');
  const passwordRows=[...root.querySelectorAll('[data-password-entry]')];
  const passwordViewToggle=root.querySelector('[data-password-view-toggle]');
  function renderPasswordList(){
    const query=(passwordSearch.value||'').trim().toLocaleLowerCase('pl');
    const showLabel=!!root.querySelector('[data-show-account-label]')?.checked;
    const sorted=[...passwordRows].sort((a,b)=>a.dataset.passwordName.localeCompare(b.dataset.passwordName,'pl'));
    sorted.forEach(row=>{
      const subtitle=showLabel&&row.dataset.passwordLabel?row.dataset.passwordLabel:row.dataset.passwordLogin;
      row.querySelector('[data-password-subtitle]').textContent=subtitle;
      const haystack=[row.dataset.passwordName,row.dataset.passwordLogin,row.dataset.passwordLabel].join(' ').toLocaleLowerCase('pl');
      row.hidden=!haystack.includes(query);
      passwordList.insertBefore(row,passwordEmpty);
    });
    passwordEmpty.hidden=sorted.some(row=>!row.hidden);
  }
  passwordTile?.addEventListener('click',e=>{
    if(!editing&&!e.target.closest('[data-add]')){renderPasswordList();showScreen('passwords');}
  });
  passwordSearch?.addEventListener('input',renderPasswordList);

  root.querySelector('[data-show-account-label]')?.addEventListener('change',renderPasswordList);
  passwordViewToggle?.addEventListener('click',()=>{
    const compact=!passwordList.classList.contains('is-compact');
    passwordList.classList.toggle('is-compact',compact);
    const nextMode=compact?'normal':'compact';
    passwordViewToggle.querySelector('use').setAttribute('href',compact?'#np-list-normal':'#np-list-compact');
    passwordViewToggle.setAttribute('aria-label',compact?'Przełącz na widok normalny':'Przełącz na widok kompaktowy');
    passwordViewToggle.title=compact?'Widok normalny':'Widok kompaktowy';
  });

  // Password details use mock data only. No actual vault or secret is persisted.
  const demoUrls={
    Google:'https://accounts.google.com',
    Microsoft:'https://login.live.com',
    GitHub:'https://github.com/login',
    Allegro:'https://allegro.pl',
    'Forum Neko':'https://example.com'
  };
  const demoPassword='NekoDemo#2026';
  const passwordDetailValue=root.querySelector('[data-password-detail-value]');
  const passwordValueRow=root.querySelector('[data-password-value-row]');
  const passwordVisibilityButton=root.querySelector('[data-toggle-password-visibility]');
  const passwordHistory=root.querySelector('[data-password-history]');
  const passwordHistoryToggle=root.querySelector('[data-password-history-toggle]');
  const passwordDetailUrl=root.querySelector('[data-password-detail-url]');
  const passwordDetailAccount=root.querySelector('[data-password-detail-account]');
  let activePasswordRow=null;
  let passwordLinkedAccount='';
  let detailPasswordVisible=false;
  function setPasswordVisible(visible){
    detailPasswordVisible=visible;
    passwordDetailValue.textContent=visible?demoPassword:'••••••••••••';
    passwordValueRow.classList.toggle('is-masked',!visible);
    passwordVisibilityButton.setAttribute('aria-label',visible?'Ukryj hasło':'Pokaż hasło');
    passwordVisibilityButton.title=visible?'Ukryj hasło':'Pokaż hasło';
  }
  function openPasswordDetail(row){
    activePasswordRow=row;
    passwordLinkedAccount=row.dataset.passwordAccount!==undefined?row.dataset.passwordAccount:(row.dataset.passwordName==='Forum Neko'?'':row.dataset.passwordName);
    const name=row.dataset.passwordName;
    root.querySelector('[data-password-detail-name]').textContent=name;
    root.querySelector('[data-password-detail-login]').textContent=row.dataset.passwordLogin;
    root.querySelector('[data-password-detail-label]').textContent=row.dataset.passwordLabel||'Brak etykiety';
    root.querySelector('[data-password-detail-created]').textContent=row.dataset.passwordDate.split('-').reverse().join('.');
    root.querySelector('[data-password-detail-updated]').textContent='20.11.2026';
    const icon=row.querySelector('.np-service-icon');
    const destination=root.querySelector('[data-password-detail-icon]');
    destination.className=icon.className;
    destination.innerHTML=icon.innerHTML;
    passwordDetailUrl.href=row.dataset.passwordUrl||demoUrls[name]||'https://example.com';
    passwordDetailUrl.textContent=new URL(passwordDetailUrl.href).hostname;
    passwordDetailAccount.textContent=passwordLinkedAccount||'Brak';
    passwordHistory.hidden=true;
    passwordHistoryToggle.setAttribute('aria-expanded','false');
    setPasswordVisible(false);
    showScreen('password-detail');
  }
  passwordRows.forEach(row=>row.addEventListener('click',()=>openPasswordDetail(row)));
  root.querySelector('[data-back-passwords]').addEventListener('click',()=>{setPasswordVisible(false);showScreen('passwords')});
  passwordVisibilityButton.addEventListener('click',()=>setPasswordVisible(!detailPasswordVisible));
  async function copyDemo(text,kind){
    if(!navigator.clipboard?.writeText){showToast('Kopiowanie niedostępne w tym podglądzie');return;}
    try{await navigator.clipboard.writeText(text);showToast('Skopiowano '+kind+' (dane demonstracyjne)')}
    catch{showToast('Brak dostępu do schowka w podglądzie')}
  }
  root.querySelector('[data-copy-password-login]').addEventListener('click',()=>{
    if(activePasswordRow)copyDemo(activePasswordRow.dataset.passwordLogin,'login');
  });
  root.querySelector('[data-copy-password-value]').addEventListener('click',()=>copyDemo(demoPassword,'hasło'));
  root.querySelector('[data-copy-password-url]').addEventListener('click',()=>copyDemo(passwordDetailUrl.href,'adres URL'));
  root.querySelector('[data-open-password-url]').addEventListener('click',()=>{
    if(passwordDetailUrl.href)window.open(passwordDetailUrl.href,'_blank','noopener,noreferrer');
  });
  passwordHistoryToggle.addEventListener('click',()=>{
    const expanded=passwordHistory.hidden;
    passwordHistory.hidden=!expanded;
    passwordHistoryToggle.setAttribute('aria-expanded',String(expanded));
  });

  root.querySelector('[data-delete-password]').addEventListener('click',()=>showToast('Makieta: potwierdzenie usunięcia hasła'));
  // Interactive add/edit mockup. Form values are demo-only and stay in this page.
  const passwordForm=root.querySelector('[data-password-form]');
  const formName=root.querySelector('[data-password-form-name]');
  const formLabel=root.querySelector('[data-password-form-label]');
  const formLogin=root.querySelector('[data-password-form-login]');
  const formValue=root.querySelector('[data-password-form-value]');
  const formUrl=root.querySelector('[data-password-form-url]');
  const formTitle=root.querySelector('[data-password-form-title]');
  const formMessage=root.querySelector('[data-password-form-message]');
  const formAccountLabel=root.querySelector('[data-password-form-account-label]');
  const formAccountMenu=root.querySelector('[data-password-form-account-menu]');
  const formAccountTrigger=root.querySelector('[data-password-form-account-trigger]');
  const formAccountOptions=[...root.querySelectorAll('[data-password-form-account-value]')];
  let formMode='add',formReturn='passwords',formAccount='';
  const exampleSecret='Demo#Pass2026!';
  function setFormAccount(value){
    formAccount=value;
    const active=formAccountOptions.find(b=>b.dataset.passwordFormAccountValue===value)||formAccountOptions[0];
    formAccountLabel.textContent=active.querySelector('span:nth-child(2)').textContent;
    formAccountOptions.forEach(b=>b.setAttribute('aria-checked',String(b===active)));
    formAccountMenu.hidden=true;
    formAccountTrigger.setAttribute('aria-expanded','false');
    entryIconRefresh('password');
  }
  function openPasswordForm(mode,origin='passwords'){
    formMode=mode;formReturn=origin;
    passwordForm.reset();
    formMessage.hidden=true;
    formValue.type='password';
    root.querySelector('[data-password-form-visibility]').setAttribute('aria-label','Pokaż hasło');
    formTitle.textContent=mode==='edit'?'Edytuj hasło':'Dodaj hasło';
    passwordForm.querySelector('[type=submit]').textContent=mode==='edit'?'Zapisz zmiany':'Zapisz hasło';
    entryIconState.password=mode==='edit'&&activePasswordRow?(activePasswordRow.dataset.passwordIcon||'default'):'default';
    entryIconImage.password='';
    if(mode==='edit'&&activePasswordRow){
      formName.value=activePasswordRow.dataset.passwordName;
      formLabel.value=activePasswordRow.dataset.passwordLabel||'';
      formLogin.value=activePasswordRow.dataset.passwordLogin||'';
      formValue.value=exampleSecret;
      formUrl.value=passwordDetailUrl.href;
      setFormAccount(passwordLinkedAccount);
    }else{
      setFormAccount('');
    }
    showScreen('password-form');
  }
  root.querySelector('[data-add-password]').addEventListener('click',()=>openPasswordForm('add'));
  root.querySelector('[data-edit-password]').addEventListener('click',()=>openPasswordForm('edit','password-detail'));
  formAccountTrigger.addEventListener('click',()=>{
    formAccountMenu.hidden=!formAccountMenu.hidden;
    formAccountTrigger.setAttribute('aria-expanded',String(!formAccountMenu.hidden));
  });
  formAccountOptions.forEach(button=>button.addEventListener('click',()=>setFormAccount(button.dataset.passwordFormAccountValue)));
  document.addEventListener('pointerdown',event=>{
    if(!event.target.closest('[data-password-form-account]')&&!formAccountMenu.hidden){
      formAccountMenu.hidden=true;formAccountTrigger.setAttribute('aria-expanded','false');
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!formAccountMenu.hidden){
      formAccountMenu.hidden=true;formAccountTrigger.setAttribute('aria-expanded','false');formAccountTrigger.focus();
    }
  });
  root.querySelector('[data-password-form-visibility]').addEventListener('click',event=>{
    const visible=formValue.type==='password';
    formValue.type=visible?'text':'password';
    event.currentTarget.setAttribute('aria-label',visible?'Ukryj hasło':'Pokaż hasło');
    event.currentTarget.title=visible?'Ukryj hasło':'Pokaż hasło';
  });
  root.querySelector('[data-password-form-generate]').addEventListener('click',()=>{
    formValue.value=exampleSecret;
    formMessage.hidden=true;
  });
  function exitPasswordForm(){formAccountMenu.hidden=true;showScreen(formReturn);}
  root.querySelector('[data-password-form-back]').addEventListener('click',exitPasswordForm);
  function savePasswordForm(){
    if(!passwordForm.reportValidity())return;
    const name=formName.value.trim(),login=formLogin.value.trim(),label=formLabel.value.trim();
    if(!name||!formValue.value.trim())return;
    if(formMode==='edit'&&activePasswordRow){
      activePasswordRow.dataset.passwordName=name;
      activePasswordRow.dataset.passwordLabel=label;
      activePasswordRow.dataset.passwordLogin=login;
      activePasswordRow.dataset.passwordUrl=formUrl.value.trim()||'https://example.com';
      activePasswordRow.dataset.passwordAccount=formAccount;
      activePasswordRow.dataset.passwordIcon=entryIconState.password;
      iconVisual(activePasswordRow.querySelector('.np-service-icon'),savedEntryIcon('password',formAccount),entryIconImage.password);
      activePasswordRow.querySelector('.np-password-text strong').textContent=name;
      const previousName=root.querySelector('[data-password-detail-name]');
      previousName.textContent=name;
      root.querySelector('[data-password-detail-label]').textContent=label||'Brak etykiety';
      root.querySelector('[data-password-detail-login]').textContent=login;
      passwordDetailUrl.href=formUrl.value.trim()||'https://example.com';
      passwordDetailUrl.textContent=new URL(passwordDetailUrl.href).hostname;
      passwordLinkedAccount=formAccount;
      passwordDetailAccount.textContent=formAccount||'Brak';
      const detailIcon=root.querySelector('[data-password-detail-icon]');
      const listIcon=activePasswordRow.querySelector('.np-service-icon');
      detailIcon.className=listIcon.className;
      detailIcon.innerHTML=listIcon.innerHTML;
      renderPasswordList();
      showScreen('password-detail');
      showToast('Makieta: zapisano zmiany hasła');
    }else{
      const row=document.createElement('button');
      row.type='button';row.className='np-password-row';
      row.setAttribute('data-password-entry','');
      row.dataset.passwordName=name;
      row.dataset.passwordLogin=login;
      row.dataset.passwordLabel=label;
      row.dataset.passwordDate='2026-11-30';
      row.dataset.passwordUrl=formUrl.value.trim()||'https://example.com';
      row.dataset.passwordAccount=formAccount;
      row.dataset.passwordIcon=entryIconState.password;
      const icon=document.createElement('span');
      icon.className='np-service-icon';
      iconVisual(icon,savedEntryIcon('password',formAccount),entryIconImage.password);
      const labelWrap=document.createElement('span');
      labelWrap.className='np-password-text';
      const nameEl=document.createElement('strong');
      nameEl.textContent=name;
      const subtitle=document.createElement('small');
      subtitle.setAttribute('data-password-subtitle','');
      subtitle.textContent=label||login;
      labelWrap.append(nameEl,subtitle);
      const chevron=document.createElementNS('http://www.w3.org/2000/svg','svg');
      chevron.setAttribute('class','np-chevron');
      const use=document.createElementNS('http://www.w3.org/2000/svg','use');
      use.setAttribute('href','#np-back');chevron.append(use);
      row.append(icon,labelWrap,chevron);
      row.addEventListener('click',()=>openPasswordDetail(row));
      passwordRows.push(row);
      passwordList.insertBefore(row,passwordEmpty);
      renderPasswordList();
      openPasswordDetail(row);
      passwordLinkedAccount=formAccount;
      passwordDetailAccount.textContent=formAccount||'Brak';
      showToast('Makieta: dodano wpis demonstracyjny');
    }
  }
  passwordForm.addEventListener('submit',event=>{event.preventDefault();savePasswordForm()});
  root.querySelector('[data-password-form-cancel-header]').addEventListener('click',exitPasswordForm);
  // Dashboard tile "+" opens the form too, without changing other tiles' behavior.
  grid.addEventListener('click',event=>{
    const button=event.target.closest('[data-add="passwords"]');
    if(button&&!editing){event.preventDefault();event.stopImmediatePropagation();openPasswordForm('add');}
  },true);
  renderPasswordList();

  // OTP preview: static example codes and a 30-second visual countdown.
  // This is deliberately not a TOTP implementation and stores no OTP secrets.
  const otpTile=root.querySelector('[data-open-otp]');
  const otpSearch=root.querySelector('[data-otp-search]');
  const otpRows=[...root.querySelectorAll('[data-otp-entry]')];
  const otpEmpty=root.querySelector('[data-otp-empty]');
  function renderOtpList(){
    const query=(otpSearch.value||'').trim().toLocaleLowerCase('pl');
    const showLabel=!!root.querySelector('[data-show-account-label]')?.checked;
    let visible=0;
    otpRows.forEach(row=>{
      const match=[row.dataset.otpName,row.dataset.otpLogin].join(' ').toLocaleLowerCase('pl').includes(query);
      row.hidden=!match;
      if(match)visible++;
      row.querySelector('.np-otp-subtitle').textContent=row.dataset.otpLogin;
    });
    otpEmpty.hidden=visible!==0;
  }
  function updateOtpCountdown(){
    const seconds=30-Math.floor(Date.now()/1000)%30;
    otpRows.forEach(row=>{
      row.querySelector('[data-otp-seconds]').textContent=seconds+'s';
    });
  }
  otpTile?.addEventListener('click',event=>{
    if(editing||event.target.closest('[data-add]'))return;
    renderOtpList();updateOtpCountdown();showScreen('otp');
  });
  otpSearch?.addEventListener('input',renderOtpList);

  otpRows.forEach(row=>{
    row.querySelector('[data-copy-otp]').addEventListener('click',()=>{
      const code=row.querySelector('[data-otp-code]').textContent.replace(/\s/g,'');
      copyDemo(code,'przykładowy kod OTP');
    });
  });
  // OTP detail preview reuses values from the chosen list row.
  let activeOtpRow=null;
  let activeOtpAccount='';
  function openOtpDetail(row){
    activeOtpRow=row;
    activeOtpAccount=row.dataset.otpAccount!==undefined?row.dataset.otpAccount:(row.dataset.otpName==='Forum Neko'?'':row.dataset.otpName);
    root.querySelector('[data-otp-detail-name]').textContent=row.dataset.otpName;
    root.querySelector('[data-otp-detail-login]').textContent=row.dataset.otpLogin;
    root.querySelector('[data-otp-detail-label]').textContent=row.dataset.otpLabel||'Brak etykiety';
    root.querySelector('[data-otp-detail-account]').textContent=activeOtpAccount||'Brak';
    root.querySelector('[data-otp-detail-created]').textContent='12.11.2026';
    root.querySelector('[data-otp-detail-code]').textContent=row.querySelector('[data-otp-code]').textContent;
    const sourceIcon=row.querySelector('.np-service-icon');
    const targetIcon=root.querySelector('[data-otp-detail-icon]');
    targetIcon.className=sourceIcon.className;
    targetIcon.innerHTML=sourceIcon.innerHTML;
    updateOtpCountdown();
    showScreen('otp-detail');
  }
  otpRows.forEach(row=>row.addEventListener('click',event=>{
    if(event.target.closest('[data-copy-otp]'))return;
    openOtpDetail(row);
  }));
  root.querySelector('[data-back-otp]').addEventListener('click',()=>showScreen('otp'));
  root.querySelector('[data-otp-detail-copy]').addEventListener('click',()=>{
    if(activeOtpRow)copyDemo(activeOtpRow.querySelector('[data-otp-code]').textContent.replace(/\s/g,''),'przykładowy kod OTP');
  });
  root.querySelector('[data-otp-detail-copy-login]').addEventListener('click',()=>{
    if(activeOtpRow)copyDemo(activeOtpRow.dataset.otpLogin,'login');
  });

  root.querySelector('[data-delete-otp]').addEventListener('click',()=>showToast('Makieta: potwierdzenie usunięcia OTP'));
  // OTP add/edit interaction. Never retain entered secrets in the preview.
  // Generated codes remain static illustrations; QR scan is a UI placeholder.
  const otpForm=root.querySelector('[data-otp-form]');
  const otpFormName=root.querySelector('[data-otp-form-name]');
  const otpFormLabel=root.querySelector('[data-otp-form-label]');
  const otpFormLogin=root.querySelector('[data-otp-form-login]');
  const otpFormSecret=root.querySelector('[data-otp-form-secret]');
  const otpFormTitle=root.querySelector('[data-otp-form-title]');
  const otpFormAccountTrigger=root.querySelector('[data-otp-form-account-trigger]');
  const otpFormAccountLabel=root.querySelector('[data-otp-form-account-label]');
  const otpFormAccountMenu=root.querySelector('[data-otp-form-account-menu]');
  const otpFormAccountOptions=[...root.querySelectorAll('[data-otp-form-account-value]')];
  let otpFormMode='add',otpFormAccount='',otpFormReturn='otp';
  function setOtpFormAccount(value){
    const option=otpFormAccountOptions.find(button=>button.dataset.otpFormAccountValue===value)||otpFormAccountOptions[0];
    otpFormAccount=option.dataset.otpFormAccountValue;
    otpFormAccountLabel.textContent=option.querySelector('span:nth-child(2)').textContent;
    otpFormAccountOptions.forEach(button=>button.setAttribute('aria-checked',String(button===option)));
    otpFormAccountMenu.hidden=true;
    otpFormAccountTrigger.setAttribute('aria-expanded','false');
    entryIconRefresh('otp');
  }
  function openOtpForm(mode,origin='otp'){
    otpFormMode=mode;otpFormReturn=origin;
    otpForm.reset();
    entryIconState.otp=mode==='edit'&&activeOtpRow?(activeOtpRow.dataset.otpIcon||'default'):'default';
    entryIconImage.otp='';
    otpFormSecret.type='password';
    otpFormSecret.required=mode==='add';
    otpFormSecret.placeholder=mode==='edit'?'Pozostaw puste, aby zachować obecny':'Wprowadź klucz lub zeskanuj QR';
    otpFormTitle.textContent=mode==='edit'?'Edytuj OTP':'Dodaj OTP';
    root.querySelector('[data-otp-form-submit]').textContent=mode==='edit'?'Zapisz zmiany':'Zapisz OTP';
    const eye=root.querySelector('[data-otp-form-visibility]');
    eye.title='Pokaż klucz';eye.setAttribute('aria-label','Pokaż klucz');
    if(mode==='edit'&&activeOtpRow){
      otpFormName.value=activeOtpRow.dataset.otpName;
      otpFormLabel.value=activeOtpRow.dataset.otpLabel||'';
      otpFormLogin.value=activeOtpRow.dataset.otpLogin||'';
      setOtpFormAccount(activeOtpAccount);
    }else{
      setOtpFormAccount('');
    }
    showScreen('otp-form');
  }
  function closeOtpForm(){
    otpFormSecret.value='';otpFormSecret.type='password';
    otpFormAccountMenu.hidden=true;
    otpFormAccountTrigger.setAttribute('aria-expanded','false');
    showScreen(otpFormReturn);
  }
  root.querySelector('[data-add-otp]').addEventListener('click',()=>openOtpForm('add'));
  root.querySelector('[data-edit-otp]').addEventListener('click',()=>openOtpForm('edit','otp-detail'));
  root.querySelector('[data-otp-form-back]').addEventListener('click',closeOtpForm);
  otpFormAccountTrigger.addEventListener('click',()=>{
    otpFormAccountMenu.hidden=!otpFormAccountMenu.hidden;
    otpFormAccountTrigger.setAttribute('aria-expanded',String(!otpFormAccountMenu.hidden));
  });
  otpFormAccountOptions.forEach(button=>button.addEventListener('click',()=>setOtpFormAccount(button.dataset.otpFormAccountValue)));
  document.addEventListener('pointerdown',event=>{
    if(!event.target.closest('[data-otp-form-account]')&&!otpFormAccountMenu.hidden){
      otpFormAccountMenu.hidden=true;
      otpFormAccountTrigger.setAttribute('aria-expanded','false');
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!otpFormAccountMenu.hidden){
      otpFormAccountMenu.hidden=true;
      otpFormAccountTrigger.setAttribute('aria-expanded','false');
      otpFormAccountTrigger.focus();
    }
  });
  root.querySelector('[data-otp-form-visibility]').addEventListener('click',event=>{
    const visible=otpFormSecret.type==='password';
    otpFormSecret.type=visible?'text':'password';
    event.currentTarget.title=visible?'Ukryj klucz':'Pokaż klucz';
    event.currentTarget.setAttribute('aria-label',event.currentTarget.title);
  });
  root.querySelector('[data-otp-form-scan]').addEventListener('click',()=>showToast('Makieta: skanowanie QR będzie dostępne w aplikacji Android'));
  function attachOtpRowEvents(row){
    row.querySelector('[data-copy-otp]').addEventListener('click',()=>{
      copyDemo(row.querySelector('[data-otp-code]').textContent.replace(/\s/g,''),'przykładowy kod OTP');
    });
    row.addEventListener('click',event=>{
      if(!event.target.closest('[data-copy-otp]'))openOtpDetail(row);
    });
  }
  function saveOtpForm(){
    if(!otpForm.reportValidity())return;
    const name=otpFormName.value.trim(),login=otpFormLogin.value.trim(),label=otpFormLabel.value.trim();
    if(!name)return;
    if(otpFormMode==='edit'&&activeOtpRow){
      activeOtpRow.dataset.otpName=name;
      activeOtpRow.dataset.otpLogin=login;
      activeOtpRow.dataset.otpLabel=label;
      activeOtpRow.dataset.otpAccount=otpFormAccount;
      activeOtpRow.dataset.otpIcon=entryIconState.otp;
      iconVisual(activeOtpRow.querySelector('.np-service-icon'),savedEntryIcon('otp',otpFormAccount),entryIconImage.otp);
      activeOtpRow.querySelector('.np-otp-name').textContent=name;
      activeOtpRow.querySelector('[data-copy-otp]').setAttribute('aria-label','Kopiuj kod '+name);
      activeOtpAccount=otpFormAccount;
      otpFormSecret.value='';
      renderOtpList();openOtpDetail(activeOtpRow);
      showToast('Makieta: zapisano zmiany OTP');
    }else{
      const row=document.createElement('div');
      row.className='np-otp-entry';
      row.setAttribute('data-otp-entry','');
      row.dataset.otpName=name;row.dataset.otpLogin=login;
      row.dataset.otpLabel=label;row.dataset.otpAccount=otpFormAccount;
      row.dataset.otpIcon=entryIconState.otp;
      row.innerHTML='<span class="np-service-icon"><svg><use href="#np-globe"/></svg></span><div class="np-otp-content"><div class="np-otp-identity"><strong class="np-otp-name"></strong><small class="np-otp-subtitle"></small></div></div><div class="np-otp-code-line"><span class="np-otp-code" data-otp-code>482 193</span><span class="np-otp-timer"><svg><use href="#np-otp"/></svg><span data-otp-seconds>17s</span></span></div><button type="button" class="np-otp-copy" data-copy-otp title="Kopiuj kod OTP"><svg><use href="#np-copy"/></svg></button>';
      iconVisual(row.querySelector('.np-service-icon'),savedEntryIcon('otp',otpFormAccount),entryIconImage.otp);
      row.querySelector('.np-otp-name').textContent=name;
      row.querySelector('.np-otp-subtitle').textContent=login;
      row.querySelector('[data-copy-otp]').setAttribute('aria-label','Kopiuj kod '+name);
      attachOtpRowEvents(row);
      otpRows.push(row);
      root.querySelector('[data-otp-list]').insertBefore(row,otpEmpty);
      otpFormSecret.value='';
      renderOtpList();openOtpDetail(row);
      showToast('Makieta: dodano przykładowy wpis OTP');
    }
  }
  otpForm.addEventListener('submit',event=>{event.preventDefault();saveOtpForm()});
  root.querySelector('[data-otp-form-cancel-header]').addEventListener('click',closeOtpForm);
  grid.addEventListener('click',event=>{
    const button=event.target.closest('[data-add="otp"]');
    if(button&&!editing){event.preventDefault();event.stopImmediatePropagation();openOtpForm('add');}
  },true);

  // Keep the detail timer synchronized with the visible OTP list.
  const originalUpdateOtpCountdown=updateOtpCountdown;
  function refreshOtpDetailsCountdown(){
    originalUpdateOtpCountdown();
    if(activeOtpRow){
      root.querySelector('[data-otp-detail-seconds]').textContent=activeOtpRow.querySelector('[data-otp-seconds]').textContent;
    }
  }
  setInterval(()=>{
    if(!root.querySelector('[data-view="otp"]').hidden||!root.querySelector('[data-view="otp-detail"]').hidden)refreshOtpDetailsCountdown();
  },1000);
  renderOtpList();
  refreshOtpDetailsCountdown();


  // Notes are in-memory demo records: no vault or persistence in this prototype.
  const noteList=root.querySelector('[data-note-list]');
  const noteSearch=root.querySelector('[data-note-search]');
  const noteForm=root.querySelector('[data-note-form]');
  const noteTitle=root.querySelector('[data-note-title]');
  const noteContent=root.querySelector('[data-note-content]');
  const noteAccount=root.querySelector('[data-note-account]');
  const noteEmpty=root.querySelector('[data-note-empty]');
  const noteViewToggle=root.querySelector('[data-notes-view-toggle]');
  const noteTile=root.querySelector('[data-open-notes]');
  const demoNotes=[
    {id:1,title:'Kody odzyskiwania',body:'Przykładowa notatka demonstracyjna. Nie zapisuj tutaj prawdziwych kodów.',account:'Google',date:'16.11.2026'},
    {id:2,title:'Konfiguracja serwera',body:'Parametry testowego środowiska i uwagi do konfiguracji.',account:'GitHub',date:'15.11.2026'},
    {id:3,title:'Numer klienta',body:'Przykładowe dane do kontaktu z pomocą techniczną.',account:'',date:'12.11.2026'},
    {id:4,title:'Ważne informacje',body:'Notatki, które chcę mieć pod ręką.',account:'',date:'10.11.2026'},
    {id:5,title:'Konto Microsoft',body:'Informacje pomocnicze do konta demonstracyjnego.',account:'Microsoft',date:'08.11.2026'},
    {id:6,title:'Lista kontrolna',body:'Przejrzeć kopię zapasową i ustawienia bezpieczeństwa.',account:'',date:'05.11.2026'},
    {id:7,title:'Dane do faktury',body:'Przykładowy opis zapisany w notatce.',account:'',date:'02.11.2026'},
    {id:8,title:'Przypomnienia',body:'Sprawy do uporządkowania.',account:'',date:'28.10.2026'}
  ];
  let notes=demoNotes.map(n=>({...n}));
  let noteSequence=9,activeNoteId=null,noteFormMode='add',noteFormReturn='notes',noteDetailReturn='notes';
  const displayNoteAccount=value=>value||'Brak (wpis samodzielny)';
  const linkedNoteForAccount=name=>notes.find(n=>n.account===name)||null;
  function refreshNoteAccounts(){
    const value=noteAccount.value;
    noteAccount.replaceChildren(new Option('Brak (wpis samodzielny)',''));
    root.querySelectorAll('[data-open-account] .np-account-copy strong').forEach(el=>{
      const name=el.textContent.trim();
      if(name&&!Array.from(noteAccount.options).some(option=>option.value===name)){
        noteAccount.add(new Option(name,name));
      }
    });
    noteAccount.value=Array.from(noteAccount.options).some(option=>option.value===value)?value:'';
  }
  function updateAccountNotePreview(){
    const row=activeAccountRow;
    if(!row)return;
    const name=row.querySelector('.np-account-copy strong')?.textContent?.trim()||'';
    const note=linkedNoteForAccount(name);
    const group=root.querySelector('[data-related-type="note"]');
    group.hidden=!note;
    const button=group.querySelector('[data-open-related-note]');
    if(note&&button){
      button.querySelector('strong').textContent=note.title;
      button.dataset.noteId=String(note.id);
    }
  }
  function renderNotes(){
    const query=noteSearch.value.trim().toLocaleLowerCase('pl');
    const compact=noteList.classList.contains('is-compact');
    noteList.replaceChildren();
    const filtered=notes.filter(n=>(n.title+' '+n.body+' '+n.account).toLocaleLowerCase('pl').includes(query))
      .sort((a,b)=>a.title.localeCompare(b.title,'pl'));
    for(const n of filtered){
      const button=document.createElement('button');
      button.type='button';
      button.className='np-note-row';
      const glyph=document.createElement('span');
      glyph.className='np-service-icon';
      glyph.innerHTML='<svg><use href="#np-note"/></svg>';
      const text=document.createElement('span');
      text.className='np-password-text';
      const title=document.createElement('strong');
      title.textContent=n.title;
      const subtitle=document.createElement('small');
      subtitle.textContent=n.account||n.body.slice(0,74)||'Bez treści';
      text.append(title,subtitle);
      const arrow=document.createElementNS('http://www.w3.org/2000/svg','svg');
      arrow.setAttribute('class','np-chevron');
      const use=document.createElementNS('http://www.w3.org/2000/svg','use');
      use.setAttribute('href','#np-back');
      arrow.append(use);
      button.append(glyph,text,arrow);
      button.addEventListener('click',()=>openNoteDetail(n.id,'notes'));
      noteList.append(button);
    }
    noteEmpty.hidden=filtered.length>0;
    noteViewToggle.setAttribute('aria-label',compact?'Widok normalny':'Widok kompaktowy');
    noteViewToggle.title=compact?'Widok normalny':'Widok kompaktowy';
    noteViewToggle.querySelector('use').setAttribute('href',compact?'#np-list-normal':'#np-list-compact');
    const counter=noteTile.querySelector('small');
    if(counter)counter.textContent=notes.length+' '+(notes.length===1?'notatka':notes.length>=2&&notes.length<=4?'notatki':'notatek');
  }
  function openNoteDetail(id,origin='notes'){
    const note=notes.find(n=>n.id===Number(id));
    if(!note)return;
    activeNoteId=note.id;
    noteDetailReturn=origin;
    root.querySelector('[data-note-detail-title]').textContent=note.title;
    root.querySelector('[data-note-detail-body]').textContent=note.body;
    root.querySelector('[data-note-detail-account]').textContent=displayNoteAccount(note.account);
    root.querySelector('[data-note-detail-date]').textContent=note.date;
    showScreen('note-detail');
  }
  function openNoteForm(mode='add',origin='notes',linkedAccount=''){
    noteFormMode=mode;
    noteFormReturn=origin;
    refreshNoteAccounts();
    noteForm.reset();
    root.querySelector('[data-note-form-title]').textContent=mode==='edit'?'Edytuj notatkę':'Dodaj notatkę';
    root.querySelector('[data-note-submit]').textContent=mode==='edit'?'Zapisz zmiany':'Zapisz notatkę';
    if(mode==='edit'){
      const note=notes.find(n=>n.id===activeNoteId);
      if(!note)return;
      noteTitle.value=note.title;
      noteContent.value=note.body;
      noteAccount.value=note.account;
    }else{
      noteAccount.value=linkedAccount;
    }
    showScreen('note-form');
  }
  function closeNoteForm(){
    noteForm.reset();
    showScreen(noteFormReturn);
  }
  function saveNoteForm(event){
    event.preventDefault();
    if(!noteForm.reportValidity())return;
    const title=noteTitle.value.trim(),body=noteContent.value.trim();
    if(!title){noteTitle.focus();return;}
    if(!body){noteContent.focus();return;}
    if(noteFormMode==='edit'){
      const note=notes.find(n=>n.id===activeNoteId);
      if(!note)return;
      Object.assign(note,{title,body,account:noteAccount.value});
    }else{
      const note={id:noteSequence++,title,body,account:noteAccount.value,date:new Date().toLocaleDateString('pl-PL')};
      notes.push(note);
      activeNoteId=note.id;
    }
    renderNotes();
    updateAccountNotePreview();
    openNoteDetail(activeNoteId,noteFormReturn==='account-detail'?'account-detail':'notes');
    showToast('Makieta: zapisano notatkę');
  }
  noteTile.addEventListener('click',event=>{
    if(!editing&&!event.target.closest('[data-add]')){renderNotes();showScreen('notes');}
  });
  root.querySelector('[data-notes-back]').addEventListener('click',()=>showScreen('dashboard'));
  root.querySelector('[data-note-detail-back]').addEventListener('click',()=>showScreen(noteDetailReturn));
  root.querySelector('[data-note-add]').addEventListener('click',()=>openNoteForm());
  root.querySelector('[data-note-edit]').addEventListener('click',()=>openNoteForm('edit','note-detail'));
  root.querySelector('[data-note-form-back]').addEventListener('click',closeNoteForm);
  root.querySelector('[data-note-form-cancel]').addEventListener('click',closeNoteForm);
  root.querySelector('[data-note-form]').addEventListener('submit',saveNoteForm);
  root.querySelector('[data-note-delete]').addEventListener('click',()=>{
    const note=notes.find(n=>n.id===activeNoteId);
    if(!note)return;
    if(!window.confirm('Usunąć notatkę "'+note.title+'"?'))return;
    notes=notes.filter(n=>n.id!==activeNoteId);
    activeNoteId=null;
    renderNotes();
    updateAccountNotePreview();
    showScreen('notes');
    showToast('Makieta: usunięto notatkę');
  });
  noteSearch.addEventListener('input',renderNotes);
  noteViewToggle.addEventListener('click',()=>{noteList.classList.toggle('is-compact');renderNotes();});
  grid.addEventListener('click',event=>{
    const button=event.target.closest('[data-add="notes"]');
    if(button&&!editing){event.preventDefault();event.stopImmediatePropagation();openNoteForm();}
  },true);
  root.querySelector('[data-open-related-note]').addEventListener('click',event=>{
    const note=notes.find(n=>n.id===Number(event.currentTarget.dataset.noteId));
    if(note)openNoteDetail(note.id,'account-detail');
  });
  renderNotes();

  // Accounts list and detail navigation (mockup only).
  const accountSearch=root.querySelector('[data-account-search]');
  const accountRows=[...root.querySelectorAll('[data-open-account]')];
  const accountEmpty=root.querySelector('[data-account-empty]');
  const accountLabelToggle=root.querySelector('[data-show-account-label]');
  let activeAccountRow=null;
  function renderPasswordIdentity(accountRow){
    const passwordGroup=root.querySelector('[data-related-type="password"]');
    const passwordRow=passwordGroup?.querySelector('.np-related-row');
    const titleNode=passwordRow?.querySelector('strong');
    const detailNode=passwordRow?.querySelector('small');
    if(!titleNode)return;
    const label=accountLabelToggle?.checked?(accountRow.dataset.passwordLabel||'').trim():'';
    const login=(accountRow.dataset.passwordLogin||'').trim();
    titleNode.textContent=label||login||'Hasło';
    if(detailNode)detailNode.hidden=false;
  }
  if(accountLabelToggle)accountLabelToggle.addEventListener('change',()=>{
    if(activeAccountRow)renderPasswordIdentity(activeAccountRow);
  });
  const attachDialog=root.querySelector('[data-attach-dialog]');
  const deleteDialog=root.querySelector('[data-delete-dialog]');
  const deleteConfirm=root.querySelector('[data-delete-confirm]');
  const relatedMenu=root.querySelector('[data-related-menu]');
  let deleteChoice='preserve';

  grid.addEventListener('click',e=>{
    const tile=e.target.closest('[data-open-accounts]');
    if(tile&&!editing&&!e.target.closest('[data-add]'))showScreen('accounts');
  });
  root.querySelectorAll('[data-back-dashboard]').forEach(b=>b.addEventListener('click',()=>showScreen('dashboard')));
  root.querySelectorAll('[data-back-accounts]').forEach(b=>b.addEventListener('click',()=>showScreen('accounts')));
  function openAccountDetail(row){
    const title=row.querySelector('.np-account-copy strong')?.textContent?.trim()||'Konto';
    const count=Number(row.dataset.accountCount||0);
    const types=new Set((row.dataset.accountTypes||'').split(' ').filter(Boolean));
    activeAccountRow=row;
    root.querySelector('[data-detail-account-name]').textContent=title;
    const rowIcon=row.querySelector('.np-service-icon');
    const detailIcon=root.querySelector('[data-detail-service-icon]');
    detailIcon.className=rowIcon.className+' np-service-icon--large';
    detailIcon.innerHTML=rowIcon.innerHTML;
    root.querySelectorAll('[data-related-type]').forEach(group=>{
      const type=group.dataset.relatedType;
      group.hidden=!types.has(type);
      const relatedRow=group.querySelector('.np-related-row');
      const titleNode=relatedRow?.querySelector('strong');
      const labels={otp:title+' Authenticator',passkey:'Ten telefon',note:'Kody odzyskiwania'};
      if(type==='password'){
        renderPasswordIdentity(row);
      }else if(titleNode){
        titleNode.textContent=labels[type]||title;
      }
      if(relatedRow)relatedRow.dataset.relatedToast=type==='password'?(row.dataset.passwordLogin||'Hasło'):labels[type]||title;
    });
    root.querySelector('[data-delete-title]').textContent='Usunąć konto '+title+'?';
    root.querySelector('[data-delete-count]').textContent=String(count);
    root.querySelector('[data-delete-confirm-title]').textContent='Usunąć również '+count+' wpis'+(count===1?'?':count>=2&&count<=4?'y?':'ów?');
    updateAccountNotePreview();
    showScreen('account-detail');
  }
  accountRows.forEach(row=>row.addEventListener('click',()=>openAccountDetail(row)));
  if(accountSearch)accountSearch.addEventListener('input',()=>{
    const query=accountSearch.value.trim().toLocaleLowerCase('pl');
    let visible=0;
    accountRows.forEach(row=>{
      const match=(row.dataset.accountSearchText||row.textContent).toLocaleLowerCase('pl').includes(query);
      row.hidden=!match;if(match)visible++;
    });
    accountEmpty.hidden=visible!==0;
  });
  // Account add/edit shares the existing password/OTP form vocabulary.
  const accountForm=root.querySelector('[data-account-form]');
  const accountFormName=root.querySelector('[data-account-form-name]');
  const accountFormLabel=root.querySelector('[data-account-form-label]');
  const accountFormTitle=root.querySelector('[data-account-form-title]');
  const accountFormSubmit=root.querySelector('[data-account-form-submit]');
  const iconDialog=root.querySelector('[data-icon-dialog]');
  const iconDomain=root.querySelector('[data-icon-domain]');
  const iconDomainPanel=root.querySelector('[data-icon-domain-panel]');
  const iconDomainResult=root.querySelector('[data-icon-domain-result]');
  const iconFile=root.querySelector('[data-icon-file]');
  const iconDialogTitle=root.querySelector('[data-icon-dialog-title]');
  const iconDialogClose=root.querySelector('[data-icon-dialog-close]');
  const iconDialogApply=root.querySelector('[data-icon-dialog-apply]');
  const iconUpload=root.querySelector('[data-icon-upload]');
  const iconFileName=root.querySelector('[data-icon-file-name]');
  const iconCatalog=root.querySelector('[data-icon-catalog]');
  const iconCatalogItems=root.querySelector('[data-icon-catalog-items]');
  const iconCatalogTabs=[...root.querySelectorAll('[data-icon-catalog-tab]')];
  let iconCatalogTab='services';
  let iconPickerOwner='account';
  const entryIconState={password:'default',otp:'default'};
  const entryIconImage={password:'',otp:''};
  const serviceCatalog=[
    ['google','Google','G'],['github','GitHub','GH'],['microsoft','Microsoft','M'],
    ['apple','Apple','A'],['amazon','Amazon','a'],['facebook','Facebook','f'],
    ['instagram','Instagram','I'],['youtube','YouTube','Y'],['netflix','Netflix','N'],
    ['spotify','Spotify','S'],['discord','Discord','D'],['reddit','Reddit','R'],
    ['linkedin','LinkedIn','in'],['tiktok','TikTok','T'],['x','X','X'],
    ['steam','Steam','St'],['paypal','PayPal','P'],['allegro','Allegro','A'],
    ['dropbox','Dropbox','Db'],['cloudflare','Cloudflare','Cf']
  ];
  const symbolCatalog=[
    ['default','Domyślna','globe'],['mail','Poczta','mail'],['key','Klucz','key'],
    ['shop','Zakupy','shop'],['cloud','Chmura','cloud'],['code','Kod','code'],
    ['users','Grupa','users'],['note','Notatka','note'],
    ['archive','Archiwum','archive'],['briefcase','Aktówka','shape-briefcase'],
    ['bookmark','Zakładka','shape-bookmark'],['card','Karta','card'],
    ['address','Adres','address'],['shield','Tarcza','shield'],
    ['camera','Aparat','shape-camera'],['crown','Korona','shape-crown'],
    ['flag','Flaga','shape-flag'],['gift','Prezent','shape-gift'],
    ['heart','Serce','shape-heart'],['home','Dom','shape-home'],
    ['leaf','Liść','shape-leaf'],['lightning','Błyskawica','shape-lightning'],
    ['moon','Księżyc','shape-moon'],['music','Muzyka','shape-music'],
    ['pin','Pinezka','shape-pin'],['phone','Telefon','shape-phone'],
    ['puzzle','Puzzle','shape-puzzle'],['star','Gwiazda','shape-star'],
    ['sun','Słońce','shape-sun'],
    ['circle','Koło','geo-circle'],['circle-filled','Koło pełne','geo-circle-filled'],
    ['square','Kwadrat','geo-square'],['square-filled','Kwadrat pełny','geo-square-filled'],
    ['triangle','Trójkąt','geo-triangle'],['triangle-filled','Trójkąt pełny','geo-triangle-filled'],
    ['diamond','Romb','geo-diamond'],['hexagon','Sześciokąt','geo-hexagon'],
    ['pentagon','Pięciokąt','geo-pentagon'],['octagon','Ośmiokąt','geo-octagon'],
    ['oval','Owal','geo-oval'],['cross','Krzyż','geo-cross']
  ];
  const letterCatalog='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter=>({id:'letter:'+letter,label:letter}));
  const accountIconImages=new WeakMap();
  const knownDomains={
    'google.com':'google','microsoft.com':'microsoft',
    'outlook.com':'microsoft','github.com':'github','allegro.pl':'allegro'
  };
  let accountFormMode='add',accountFormReturn='accounts',accountFormIcon='default';
  let accountFormImage='',accountFormDomain='';
  let draftIcon='default',draftImage='',draftDomain='',draftChoice='default';
  function iconVisual(target,key,image){
    const styles={
      google:['np-service-icon--google','G'],
      microsoft:['np-service-icon--microsoft','<svg><use href="#np-cloud"/></svg>'],
      github:['np-service-icon--github','<svg><use href="#np-code"/></svg>'],
      allegro:['np-service-icon--allegro','<svg><use href="#np-shop"/></svg>']
    };
    target.className='np-service-icon'+(styles[key]?' '+styles[key][0]:'');
    if(key==='custom'&&image){
      target.replaceChildren();
      const img=document.createElement('img');
      img.alt='';
      img.src=image;
      target.append(img);
    }else if(key==='custom'){
      // Neutral placeholder only: never decode an imported file in the mockup.
      target.innerHTML='<svg><use href="#np-image"/></svg>';
    }else if(styles[key]){
      target.innerHTML=styles[key][1];
    }else if(/^letter:[0-9A-Z]$/.test(key)){
      target.textContent=key.slice(7);
      target.classList.add('np-service-icon--letter');
    }else if(key.startsWith('symbol:')){
      const token=key.slice(7);
      const symbol=symbolCatalog.find(item=>item[0]===token);
      target.innerHTML='<svg><use href="#np-'+(symbol?symbol[2]:'globe')+'"/></svg>';
    }else if(serviceCatalog.some(item=>item[0]===key)){
      const item=serviceCatalog.find(item=>item[0]===key);
      target.textContent=item[2];
    }else{
      target.innerHTML='<svg><use href="#np-globe"/></svg>';
    }
  }
  function iconDescription(key){
    if(key==='custom')return 'Własna grafika';
    if(key==='default')return 'Ikona domyślna';
    if(/^letter:[0-9A-Z]$/.test(key))return (/^[0-9]$/.test(key.slice(7))?'Cyfra ':'Litera ')+key.slice(7);
    if(key.startsWith('symbol:'))return symbolCatalog.find(item=>item[0]===key.slice(7))?.[1]||'Symbol';
    return serviceCatalog.find(item=>item[0]===key)?.[1]||'Ikona serwisu';
  }
  function findLinkedAccount(name){
    return accountRows.find(row=>row.querySelector('.np-account-copy strong')?.textContent?.trim()===name);
  }
  function linkedIcon(name){
    const row=findLinkedAccount(name);
    if(!row)return 'default';
    return row.dataset.accountIcon||(['Google','GitHub','Microsoft','Allegro'].includes(name)?name.toLowerCase():'default');
  }
  function refreshLinkedEntryIcons(name){
    for(const row of passwordRows){
      const linked=row.dataset.passwordAccount!==undefined?row.dataset.passwordAccount:(row.dataset.passwordName==='Forum Neko'?'':row.dataset.passwordName);
      if(linked===name)iconVisual(row.querySelector('.np-service-icon'),linkedIcon(name),'');
    }
    for(const row of otpRows){
      const linked=row.dataset.otpAccount!==undefined?row.dataset.otpAccount:(row.dataset.otpName==='Forum Neko'?'':row.dataset.otpName);
      if(linked===name)iconVisual(row.querySelector('.np-service-icon'),linkedIcon(name),'');
    }
  }
  function entryIconRefresh(type){
    const account=type==='account'?'':type==='password'?formAccount:otpFormAccount;
    const field=root.querySelector('[data-entry-icon-field="'+type+'"]');
    const trigger=root.querySelector('[data-entry-icon-trigger="'+type+'"]');
    const value=type==='account'?accountFormIcon:account?linkedIcon(account):entryIconState[type];
    iconVisual(root.querySelector('[data-entry-icon-preview="'+type+'"]'),value,account?'':type==='account'?accountFormImage:entryIconImage[type]);
    root.querySelector('[data-entry-icon-label="'+type+'"]').textContent=account?'Ikona konta: '+account:iconDescription(value);
    trigger.disabled=!!account;
    field.classList.toggle('is-inherited',!!account);
  }
  function choosePickerIcon(value,image='',domain=''){
    if(iconPickerOwner==='account'){chooseAccountIcon(value,image,domain);return;}
    entryIconState[iconPickerOwner]=value;
    entryIconImage[iconPickerOwner]=image;
    entryIconRefresh(iconPickerOwner);
  }
  function savedEntryIcon(type,account){
    return account?linkedIcon(account):entryIconState[type];
  }
  function entryIconForRow(type,row){
    const name=type==='password'?row.dataset.passwordAccount:row.dataset.otpAccount;
    return name?linkedIcon(name):(type==='password'?row.dataset.passwordIcon:row.dataset.otpIcon)||'default';
  }
  function refreshFormIcon(){entryIconRefresh('account');}
  function chooseAccountIcon(value,image='',domain=''){
    accountFormIcon=value;accountFormImage=image;accountFormDomain=domain;
    refreshFormIcon();
  }
  function inferAccountDomain(name){
    return ({google:'google.com',microsoft:'microsoft.com',github:'github.com',allegro:'allegro.pl'})[name.toLocaleLowerCase('pl').trim()]||'';
  }
  function resolvedDomain(value){
    const domain=value.trim().toLowerCase();
    if(!domain)return '';
    try{
      const hostname=new URL(domain.includes('://')?domain:'https://'+domain).hostname.replace(/\.$/,'');
      return hostname;
    }catch{return '';}
  }
  let dialogMode='list',fileSelectionReady=false;
  function closeIconDialog(){
    iconDialog.classList.remove('is-catalog-open');
    iconDialog.hidden=true;
    iconFile.value='';
    root.querySelectorAll('[data-entry-icon-menu]').forEach(menu=>menu.hidden=true);
    root.querySelector('[data-entry-icon-trigger="'+iconPickerOwner+'"]')?.focus();
  }
  function openIconDialog(mode){
    dialogMode=mode;
    draftIcon=iconPickerOwner==='account'?accountFormIcon:entryIconState[iconPickerOwner];
    draftImage=iconPickerOwner==='account'?accountFormImage:entryIconImage[iconPickerOwner];
    draftDomain=iconPickerOwner==='account'?accountFormDomain:'';
    fileSelectionReady=false;
    iconFileName.textContent='Wybierz plik grafiki';
    const pickerName=iconPickerOwner==='password'?formName.value:iconPickerOwner==='otp'?otpFormName.value:accountFormName.value;
    iconDomain.value=draftDomain||inferAccountDomain(pickerName);
    iconDomainResult.hidden=true;
    iconCatalog.hidden=mode!=='list';
    iconUpload.hidden=mode!=='custom';
    iconDomainPanel.hidden=mode!=='automatic';
    iconDialogTitle.textContent=mode==='list'?'Wybór ikony':mode==='custom'?'Wybierz własną grafikę':'Rozpoznaj ikonę';
    iconDialogClose.setAttribute('aria-label','Zamknij');
    iconDialogClose.querySelector('use').setAttribute('href','#np-close');
    iconDialog.setAttribute('aria-label',mode==='list'?'Wybierz ikonę z listy':mode==='custom'?'Wybierz własną grafikę':'Rozpoznaj ikonę');
    iconDialog.setAttribute('aria-labelledby','np-icon-dialog-title');
    iconDialog.querySelector('.np-icon-dialog').classList.toggle('np-icon-dialog--catalog',mode==='list');
    iconDialog.classList.toggle('is-catalog-open',mode==='list');
    iconDialogApply.textContent=mode==='list'?'Wybierz':mode==='custom'?'Zastosuj':'Rozpoznaj';
    iconDialog.hidden=false;
    root.querySelectorAll('[data-entry-icon-menu]').forEach(menu=>menu.hidden=true);
    if(mode==='list'){iconCatalogTab='services';renderIconCatalog();iconCatalogTabs[0].focus();}
    if(mode==='automatic')iconDomain.focus();
    if(mode==='custom')root.querySelector('[data-icon-file-pick]').focus();
  }
  for(const type of ['account','password','otp']){
    const trigger=root.querySelector('[data-entry-icon-trigger="'+type+'"]');
    const menu=root.querySelector('[data-entry-icon-menu="'+type+'"]');
    trigger.addEventListener('click',()=>{
      if(trigger.disabled)return;
      iconPickerOwner=type;
      for(const other of root.querySelectorAll('[data-entry-icon-menu]'))if(other!==menu)other.hidden=true;
      menu.hidden=!menu.hidden;
    });
    menu.querySelectorAll('[data-entry-icon-action]').forEach(button=>button.addEventListener('click',()=>{
      iconPickerOwner=type;menu.hidden=true;openIconDialog(button.dataset.entryIconAction);
    }));
    document.addEventListener('pointerdown',event=>{
      if(!event.target.closest('[data-entry-icon-field="'+type+'"]'))menu.hidden=true;
    });
  }
  const iconCatalogLabels={services:'Serwisy',letters:'Alfabet',symbols:'Symbole'};
  iconCatalogTabs.forEach(button=>button.addEventListener('click',()=>{
    iconCatalogTab=button.dataset.iconCatalogTab;
    renderIconCatalog();
  }));
  function renderIconCatalog(){
    iconCatalogTabs.forEach(button=>{
      const active=button.dataset.iconCatalogTab===iconCatalogTab;
      button.classList.toggle('is-active',active);
      button.setAttribute('aria-selected',String(active));
      button.tabIndex=active?0:-1;
    });
    iconCatalogItems.setAttribute('aria-label',iconCatalogLabels[iconCatalogTab]);
    iconCatalogItems.replaceChildren();
    const entries=(iconCatalogTab==='letters'?letterCatalog:
      iconCatalogTab==='symbols'?symbolCatalog.filter(([id])=>id!=='default').map(([id,label])=>({id:'symbol:'+id,label})):
      serviceCatalog.map(([id,label])=>({id,label})))
      .sort((a,b)=>a.label.localeCompare(b.label,'pl',{sensitivity:'base'}));
    for(const entry of entries){
      const button=document.createElement('button');
      button.type='button';
      button.className='np-icon-catalog-entry';
      button.setAttribute('aria-label',entry.id.startsWith('letter:')?(/^[0-9]$/.test(entry.label)?'Cyfra ':'Litera ')+entry.label:entry.label);
      const image=document.createElement('span');
      iconVisual(image,entry.id,'');
      const name=document.createElement('span');name.textContent=entry.label;
      button.append(image,name);
      button.addEventListener('click',()=>{
        choosePickerIcon(entry.id,'','');
        closeIconDialog();
      });
      iconCatalogItems.append(button);
    }
    iconCatalogItems.scrollTop=0;
  }
  root.querySelector('[data-icon-dialog-close]').addEventListener('click',closeIconDialog);
  root.querySelector('[data-icon-dialog-cancel]').addEventListener('click',closeIconDialog);
  iconDialog.addEventListener('click',event=>{if(event.target===iconDialog)closeIconDialog()});
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!iconDialog.hidden){event.preventDefault();closeIconDialog();}
  });
  root.querySelector('[data-icon-file-pick]').addEventListener('click',()=>iconFile.click());
  iconFile.addEventListener('change',()=>{
    const file=iconFile.files?.[0];
    if(!file)return;
    const types=['image/png','image/jpeg','image/webp'];
    if(!types.includes(file.type)||file.size>1024*1024||file.size===0){
      iconFileName.textContent='Wybierz plik grafiki';
      fileSelectionReady=false;
      showToast('Wybierz PNG, JPG lub WebP do 1 MB');
      iconFile.value='';
      return;
    }
    // Browser preview does not decode or render untrusted file bytes.
    // Android implementation must validate and rasterize in an isolated process.
    fileSelectionReady=true;
    iconFileName.textContent=file.name;
    iconFile.value='';
  });
  iconDomain.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();iconDialogApply.click();}
  });
  iconDomain.addEventListener('input',()=>{iconDomainResult.hidden=true;});
  iconDialogApply.addEventListener('click',()=>{
    if(dialogMode==='list'){
      choosePickerIcon(draftIcon,'','');
      closeIconDialog();
    }else if(dialogMode==='custom'){
      if(!fileSelectionReady){root.querySelector('[data-icon-file-pick]').focus();return;}
      choosePickerIcon('custom','','');
      closeIconDialog();
    }else if(dialogMode==='automatic'){
      const hostname=resolvedDomain(iconDomain.value);
      const match=Object.entries(knownDomains).find(([domain])=>hostname===domain||hostname.endsWith('.'+domain));
      if(!match){
        iconDomainResult.hidden=false;
        iconDomainResult.textContent=hostname?'Nie znaleziono ikony dla tej domeny':'Wprowadź poprawną domenę';
        iconDomain.focus();
        return;
      }
      choosePickerIcon(match[1],'',hostname);
      closeIconDialog();
    }
  });
  function inferAccountIcon(row){
    if(row.dataset.accountIcon)return row.dataset.accountIcon;
    const icon=row.querySelector('.np-service-icon');
    for(const name of ['google','microsoft','github','allegro']){
      if(icon?.classList.contains('np-service-icon--'+name))return name;
    }
    return 'default';
  }
  function openAccountForm(mode,origin='accounts'){
    accountFormMode=mode;accountFormReturn=origin;
    accountForm.reset();
    accountFormTitle.textContent=mode==='edit'?'Edytuj konto':'Dodaj konto';
    accountFormSubmit.textContent=mode==='edit'?'Zapisz zmiany':'Zapisz konto';
    if(mode==='edit'&&activeAccountRow){
      accountFormName.value=activeAccountRow.querySelector('.np-account-copy strong')?.textContent?.trim()||'';
      accountFormLabel.value=activeAccountRow.dataset.accountLabel||'';
      const iconType=inferAccountIcon(activeAccountRow);
      chooseAccountIcon(iconType,accountIconImages.get(activeAccountRow)||'',activeAccountRow.dataset.accountDomain||'');
    }else{
      chooseAccountIcon('default');
    }
    showScreen('account-form');
  }
  function updateAccountIcon(row){
    iconVisual(row.querySelector('.np-service-icon'),accountFormIcon,accountFormImage);
    if(accountFormIcon==='custom'&&accountFormImage)accountIconImages.set(row,accountFormImage);
    else accountIconImages.delete(row);
  }
  function saveAccountForm(){
    if(!accountForm.reportValidity())return;
    const name=accountFormName.value.trim();
    if(!name){accountFormName.focus();return;}
    const label=accountFormLabel.value.trim();
    let row=activeAccountRow;
    if(accountFormMode!=='edit'||!row){
      row=document.createElement('button');
      row.type='button';
      row.className='np-account-row';
      row.setAttribute('data-open-account','');
      row.dataset.accountCount='0';
      row.dataset.accountTypes='';
      const icon=document.createElement('span');icon.className='np-service-icon';
      const copy=document.createElement('span');copy.className='np-account-copy';
      const title=document.createElement('strong');copy.append(title);
      const date=document.createElement('span');
      date.className='np-account-date';
      date.title='Data utworzenia konta';
      date.textContent='Utworzono '+new Date().toLocaleDateString('pl-PL',{day:'2-digit',month:'2-digit',year:'numeric'});
      const chevron=document.createElementNS('http://www.w3.org/2000/svg','svg');
      chevron.setAttribute('class','np-chevron');
      const use=document.createElementNS('http://www.w3.org/2000/svg','use');
      use.setAttribute('href','#np-back');chevron.append(use);
      row.append(icon,copy,date,chevron);
      row.addEventListener('click',()=>openAccountDetail(row));
      root.querySelector('[data-account-list]').insertBefore(row,accountEmpty);
      accountRows.push(row);
    }
    row.querySelector('.np-account-copy strong').textContent=name;
    row.dataset.accountLabel=label;
    row.dataset.accountIcon=accountFormIcon;
    row.dataset.accountDomain=accountFormDomain;
    row.dataset.accountSearchText=(name+' '+label).toLocaleLowerCase('pl');
    updateAccountIcon(row);
    refreshLinkedEntryIcons(name);
    if(accountSearch)accountSearch.dispatchEvent(new Event('input'));
    if(row.hidden){
      accountSearch.value='';
      accountSearch.dispatchEvent(new Event('input'));
    }
    openAccountDetail(row);
  }
  root.querySelector('[data-add-account]').addEventListener('click',()=>openAccountForm('add'));
  root.querySelector('[data-edit-account]').addEventListener('click',()=>openAccountForm('edit','account-detail'));
  root.querySelector('[data-account-form-back]').addEventListener('click',()=>showScreen(accountFormReturn));
  accountForm.addEventListener('submit',event=>{event.preventDefault();saveAccountForm();});
  root.querySelector('[data-account-form-cancel-header]').addEventListener('click',()=>showScreen(accountFormReturn));
  grid.addEventListener('click',event=>{
    const button=event.target.closest('[data-add="accounts"]');
    if(button&&!editing){event.preventDefault();event.stopImmediatePropagation();openAccountForm('add');}
  },true);
  root.querySelectorAll('[data-related-toast]').forEach(b=>b.addEventListener('click',()=>showToast('Makieta: szczegóły — '+b.dataset.relatedToast)));
  root.querySelector('[data-add-related-menu]').addEventListener('click',()=>{relatedMenu.hidden=!relatedMenu.hidden});
  root.querySelectorAll('[data-new-related]').forEach(b=>b.addEventListener('click',()=>{
    relatedMenu.hidden=true;
    if(b.dataset.newRelated==='note'){
      const account=activeAccountRow?.querySelector('.np-account-copy strong')?.textContent?.trim()||'';
      openNoteForm('add','account-detail',account);
      return;
    }
    showToast('Makieta: dodaj '+b.dataset.newRelated+' do konta');
  }));
  root.querySelector('[data-attach-existing]').addEventListener('click',()=>{relatedMenu.hidden=true;attachDialog.hidden=false});
  root.querySelector('[data-close-attach]').addEventListener('click',()=>attachDialog.hidden=true);
  attachDialog.addEventListener('click',e=>{if(e.target===attachDialog)attachDialog.hidden=true});
  root.querySelectorAll('[data-attach-item]').forEach(b=>b.addEventListener('click',()=>{
    attachDialog.hidden=true;showToast('Makieta: wpis przypięty do konta');
  }));

  function openDeleteDialog(){
    deleteChoice='preserve';
    root.querySelectorAll('[data-delete-choice]').forEach(option=>{
      const selected=option.dataset.deleteChoice==='preserve';
      option.classList.toggle('is-selected',selected);
      option.setAttribute('aria-pressed',String(selected));
    });
    root.querySelector('[data-confirm-delete]').textContent='Usuń konto i zachowaj dane';
    deleteDialog.hidden=false;
  }
  root.querySelectorAll('[data-delete-account]').forEach(b=>b.addEventListener('click',openDeleteDialog));
  root.querySelectorAll('[data-close-delete]').forEach(b=>b.addEventListener('click',()=>deleteDialog.hidden=true));
  deleteDialog.addEventListener('click',e=>{if(e.target===deleteDialog)deleteDialog.hidden=true});
  root.querySelectorAll('[data-delete-choice]').forEach(option=>option.addEventListener('click',()=>{
    deleteChoice=option.dataset.deleteChoice;
    root.querySelectorAll('[data-delete-choice]').forEach(other=>{
      const selected=other===option;
      other.classList.toggle('is-selected',selected);
      other.setAttribute('aria-pressed',String(selected));
    });
    root.querySelector('[data-confirm-delete]').textContent=deleteChoice==='all'?'Dalej':'Usuń konto i zachowaj dane';
  }));
  root.querySelector('[data-confirm-delete]').addEventListener('click',()=>{
    if(deleteChoice==='all'){deleteDialog.hidden=true;deleteConfirm.hidden=false;return}
    deleteDialog.hidden=true;showScreen('accounts');showToast('Makieta: konto usunięte, powiązane dane zachowane');
  });
  root.querySelector('[data-cancel-delete-all]').addEventListener('click',()=>{
    deleteConfirm.hidden=true;deleteDialog.hidden=false;
  });
  root.querySelector('[data-confirm-delete-all]').addEventListener('click',()=>{
    deleteConfirm.hidden=true;showScreen('accounts');showToast('Makieta: konto i powiązane dane przeniesione do Kosza');
  });

  root.querySelectorAll('[data-shortcut]').forEach(b=>b.addEventListener('click',()=>showToast('Makieta: auth → '+b.textContent.trim())));
  quickToggle.addEventListener('change',()=>{quick.hidden=!quickToggle.checked});
  quick.hidden=!quickToggle.checked;

  grid.addEventListener('click',e=>{
    const add=e.target.closest('[data-add]');
    if(!add||!grid.contains(add)||editing)return;
    e.stopPropagation();
    showToast('Makieta: Dodaj — '+tileName(add.closest('.np-tile')));
  });
  root.querySelectorAll('[data-toast]').forEach(b=>b.addEventListener('click',()=>showToast(b.dataset.toast)));

  function setEditing(next){
    editing=!!next;
    grid.classList.toggle('is-editing',editing);
    editbar.hidden=!editing;
    editButton.setAttribute('aria-pressed',String(editing));
    [...grid.children].forEach(tile=>tile.setAttribute('draggable',String(editing)));
    if(!editing){sheet.hidden=true;cancelPendingHold();clearDragState()}
  }
  editButton.addEventListener('click',()=>setEditing(!editing));
  finishEdit.addEventListener('click',()=>setEditing(false));

  function renderVisibility(){
    visibilityList.replaceChildren(...[...grid.children].map(tile=>{
      const row=document.createElement('div'); row.className='np-vis-row';
      const icon=document.createElement('span'); icon.className='np-tile__icon';
      icon.innerHTML='<svg><use href="'+iconUse(tile)+'"></use></svg>';
      const label=document.createElement('strong'); label.textContent=tileName(tile);
      const toggle=document.createElement('button'); toggle.type='button';
      const visible=!tile.hidden; toggle.setAttribute('aria-pressed',String(visible));
      toggle.setAttribute('aria-label',(visible?'Ukryj ':'Pokaż ')+tileName(tile));
      toggle.addEventListener('click',()=>{
        const visibleTiles=[...grid.children].filter(x=>!x.hidden);
        if(!tile.hidden && visibleTiles.length<=1){showToast('Co najmniej jeden kafel musi pozostać widoczny');return}
        tile.hidden=!tile.hidden;
        toggle.setAttribute('aria-pressed',String(!tile.hidden));
        toggle.setAttribute('aria-label',(tile.hidden?'Pokaż ':'Ukryj ')+tileName(tile));
      });
      row.append(icon,label,toggle); return row;
    }));
  }
  visibilityButton.addEventListener('click',()=>{renderVisibility();sheet.hidden=false});
  closeSheet.addEventListener('click',()=>sheet.hidden=true);
  sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.hidden=true});

  function clearDragState(){
    cancelAnimationFrame(autoScrollRaf); autoScrollRaf=0;
    [...grid.children].forEach(t=>t.classList.remove('is-dragging','is-drop-target'));
    dragging=null;dropTarget=null;pointerDrag=null;
  }
  // A drop candidate is valid only when the pointer is actually inside that tile.
  // Never auto-select the nearest neighbour while the pointer remains on the source.
  function tileUnderPointer(x,y){
    const element=document.elementFromPoint(x,y);
    const tile=element?.closest('.np-tile');
    if(!tile||tile.parentElement!==grid||tile.hidden||tile===dragging)return null;
    return tile;
  }
  function markDropTarget(target){
    dropTarget=target||null;
    [...grid.children].forEach(t=>t.classList.toggle('is-drop-target',t===dropTarget));
  }
  function commitDrop(){
    if(!dragging||!dropTarget||dragging===dropTarget)return;
    if(dragging.parentElement!==grid||dropTarget.parentElement!==grid)return;
    // Swap exactly two positions without shifting intermediate tiles.
    const marker=document.createComment('np-swap');
    grid.replaceChild(marker,dragging);
    grid.replaceChild(dragging,dropTarget);
    grid.replaceChild(dropTarget,marker);
  }
  function edgeScroll(clientY){
    cancelAnimationFrame(autoScrollRaf);
    const r=dashboardScroll.getBoundingClientRect();
    const edge=78;
    let velocity=0;
    if(clientY<r.top+edge)velocity=-Math.max(2,(r.top+edge-clientY)/5);
    else if(clientY>r.bottom-edge)velocity=Math.max(2,(clientY-(r.bottom-edge))/5);
    if(!velocity)return;
    const tick=()=>{dashboardScroll.scrollTop+=velocity;autoScrollRaf=requestAnimationFrame(tick)};
    autoScrollRaf=requestAnimationFrame(tick);
  }

  grid.addEventListener('dragstart',e=>{
    const tile=e.target.closest('.np-tile'); if(!editing||!tile)return;
    dragging=tile; tile.classList.add('is-dragging');
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/plain',tile.dataset.tile||'tile');
  });
  grid.addEventListener('dragover',e=>{
    if(!editing||!dragging)return;e.preventDefault();
    const target=tileUnderPointer(e.clientX,e.clientY);
    markDropTarget(target);
    edgeScroll(e.clientY);
  });
  grid.addEventListener('drop',e=>{
    e.preventDefault();
    markDropTarget(tileUnderPointer(e.clientX,e.clientY));
    commitDrop();clearDragState();
  });
  grid.addEventListener('dragend',clearDragState);

  // Touch: hold to pick up. Remaining on the source or releasing outside
  // another tile must never reorder anything. Pointercancel always aborts.
  let pendingHold=null;
  function cancelPendingHold(){
    if(pendingHold)clearTimeout(pendingHold.timer);
    pendingHold=null;
  }
  grid.addEventListener('pointerdown',e=>{
    const tile=e.target.closest('.np-tile');
    if(!editing||!tile||tile.hidden||e.pointerType==='mouse')return;
    cancelPendingHold();
    const pending={tile,id:e.pointerId,startX:e.clientX,startY:e.clientY,timer:0};
    pending.timer=setTimeout(()=>{
      if(pendingHold!==pending)return;
      pointerDrag={tile,id:pending.id,startX:pending.startX,startY:pending.startY,moved:false};
      dragging=tile;
      tile.classList.add('is-dragging');
      tile.setPointerCapture?.(pending.id);
      pendingHold=null;
    },240);
    pendingHold=pending;
  });
  grid.addEventListener('pointermove',e=>{
    if(pendingHold&&pendingHold.id===e.pointerId){
      if(Math.hypot(e.clientX-pendingHold.startX,e.clientY-pendingHold.startY)>9)cancelPendingHold();
    }
    if(!pointerDrag||pointerDrag.id!==e.pointerId)return;
    e.preventDefault();
    if(Math.hypot(e.clientX-pointerDrag.startX,e.clientY-pointerDrag.startY)>12)pointerDrag.moved=true;
    markDropTarget(pointerDrag.moved?tileUnderPointer(e.clientX,e.clientY):null);
    if(pointerDrag.moved)edgeScroll(e.clientY);
  },{passive:false});
  grid.addEventListener('pointerup',e=>{
    if(pendingHold&&pendingHold.id===e.pointerId)cancelPendingHold();
    if(!pointerDrag||pointerDrag.id!==e.pointerId)return;
    markDropTarget(pointerDrag.moved?tileUnderPointer(e.clientX,e.clientY):null);
    if(pointerDrag.moved)commitDrop();
    clearDragState();
  });
  grid.addEventListener('pointercancel',e=>{
    if(pendingHold&&pendingHold.id===e.pointerId)cancelPendingHold();
    if(pointerDrag&&pointerDrag.id===e.pointerId)clearDragState();
  });

  // Mockup revision: always show the current patolusia/main HEAD instead of a stale app commit.
  fetch('https://api.github.com/repos/pathofthenyaa/patolusia/commits/main',{headers:{Accept:'application/vnd.github+json'}})
    .then(r=>r.ok?r.json():Promise.reject())
    .then(data=>{if(mockupHead&&data?.sha)mockupHead.textContent='HEAD '+data.sha.slice(0,6)})
    .catch(()=>{if(mockupHead)mockupHead.textContent='HEAD ?'});

  // Unlock gesture: drag the control upward. A tap intentionally does nothing.
  if(unlockHandle&&unlockZone){
    let unlockDrag=null;
    const MAX=132, THRESHOLD=96;
    const setUnlockOffset=(offset)=>{
      const y=Math.max(-MAX,Math.min(0,offset));
      unlockHandle.style.transform='translateY('+y+'px)';
      unlockHandle.classList.toggle('is-ready',Math.abs(y)>=THRESHOLD);
      return y;
    };
    unlockHandle.addEventListener('pointerdown',e=>{
      unlockDrag={id:e.pointerId,startY:e.clientY,y:0};
      unlockHandle.setPointerCapture?.(e.pointerId);
      unlockZone.classList.add('is-dragging');
      e.preventDefault();
    });
    unlockHandle.addEventListener('pointermove',e=>{
      if(!unlockDrag||unlockDrag.id!==e.pointerId)return;
      unlockDrag.y=setUnlockOffset(e.clientY-unlockDrag.startY);
      e.preventDefault();
    },{passive:false});
    const endUnlock=e=>{
      if(!unlockDrag||unlockDrag.id!==e.pointerId)return;
      const success=Math.abs(unlockDrag.y)>=THRESHOLD;
      unlockDrag=null;
      unlockZone.classList.remove('is-dragging');
      if(success){
        unlockHandle.style.transition='transform .12s ease';
        unlockHandle.style.transform='translateY(-148px)';
        setTimeout(()=>{
          unlockHandle.style.transition='';
          unlockHandle.style.transform='';
          unlockHandle.classList.remove('is-ready');
          showScreen('dashboard');
        },120);
      }else{
        unlockHandle.style.transition='transform .18s cubic-bezier(.2,.8,.2,1)';
        unlockHandle.style.transform='';
        unlockHandle.classList.remove('is-ready');
        setTimeout(()=>unlockHandle.style.transition='',190);
      }
    };
    unlockHandle.addEventListener('pointerup',endUnlock);
    unlockHandle.addEventListener('pointercancel',endUnlock);
    unlockHandle.addEventListener('click',e=>e.preventDefault());
  }

  // Preview opens on the tile dashboard; this does not alter Android app startup.
  showScreen('dashboard');
})();