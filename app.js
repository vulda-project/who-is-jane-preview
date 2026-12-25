(function () {
  "use strict";
  const cfg = window.JANE_CONFIG || {};
  const app = document.getElementById("app");
  let data = null;
  let selectedShow = null;
  let selectedDay = null;
  let challengeId = sessionStorage.getItem("jane_challenge_id") || null;
  let ticketToken = sessionStorage.getItem("jane_ticket_token") || "";
  let adminSession = JSON.parse(sessionStorage.getItem("jane_admin_session") || "null");
  let staffRole = null;
  let lastSearchKey = "";
  let adminShows = [];
  let boothShowId = null;
  let boothRows = null;
  let castShowId = null;
  let turnstileId = null;
  let lastRoute = null;
  let lookupMessage = "";
  const BOOKING_DEADLINE = Date.parse("2027-02-27T00:00:00+09:00");
  const PAGE_ROUTES = ['complete','cancelled','reserve','lookup','verify','manage','admin'];
  let introSeen = false;
  let introOverlay = null;
  let introBackground = [];

  const updateHomeHeader = () => {
    const header = document.querySelector('body.is-home header');
    if (!header) return;
    const intro = document.querySelector('body.is-home .hero');
    document.body.classList.toggle('has-left-intro', !!intro && window.scrollY >= intro.offsetHeight - 78);
    const light = document.getElementById('schedule')?.getBoundingClientRect();
    const middle = header.offsetHeight / 2;
    document.body.classList.toggle('header-on-light', !!light && light.top <= middle && light.bottom > middle);
  };
  window.addEventListener('scroll', updateHomeHeader, {passive:true});
  window.addEventListener('hashchange', updateHomeHeader);
  window.addEventListener('resize', updateHomeHeader);
  new MutationObserver(updateHomeHeader).observe(document.getElementById('app'), {childList:true,subtree:true});
  const tripleRoles = ["안중근", "이토", "설희", "링링", "유동하"];
  const tripleTeams = [
    ["최승순", "김철호", "안선화", "김채경", "이성훈"],
    ["손용진", "조덕호", "임인영", "안영애", "오규환"],
    ["김태수", "이승도", "홍수현", "김정", "추진호"],
  ];
  const doubleRoles = ["조도선", "우덕순"];
  const doublePairs = [["윤한상", "최창순"], ["이해인", "박성진"]];
  const castNames = (roles, groups, role) => groups.map(group => group[roles.indexOf(role)]).join(" · ");
  const castBoard = [
    {role:"안중근",actors:castNames(tripleRoles,tripleTeams,"안중근"),x:"0%",y:"0%",asset:"cast-concepts.jpg"},
    {role:"설희",actors:castNames(tripleRoles,tripleTeams,"설희"),x:"100%",y:"0%",asset:"cast-concepts.jpg"},
    {role:"이토",actors:castNames(tripleRoles,tripleTeams,"이토"),x:"50%",y:"0%",asset:"cast-concepts.jpg"},
    {role:"링링",actors:castNames(tripleRoles,tripleTeams,"링링"),x:"0%",y:"100%",asset:"cast-concepts.jpg"},
    {role:"유동하",actors:castNames(tripleRoles,tripleTeams,"유동하"),x:"25%",y:"0%",asset:"cast-ensemble.jpg"},
    {role:"조도선",actors:castNames(doubleRoles,doublePairs,"조도선"),x:"0%",y:"0%",asset:"cast-ensemble.jpg"},
    {role:"우덕순",actors:castNames(doubleRoles,doublePairs,"우덕순"),x:"50%",y:"100%",asset:"cast-concepts.jpg"},
    {role:"왕웨이",actors:"김성훈 · 김승환",x:"50%",y:"0%",asset:"cast-ensemble.jpg"},
    {role:"와다",actors:"오명석 · 백용수",x:"75%",y:"0%",asset:"cast-ensemble.jpg"},
    {role:"외무대신",actors:"이상훈",x:"100%",y:"0%",asset:"cast-ensemble.jpg"},
    {role:"조마리아",actors:"박근영 · 이은희",x:"100%",y:"100%",asset:"cast-concepts.jpg"},
    {role:"김내관",actors:"김태연",x:"0%",y:"50%",asset:"cast-ensemble.jpg"},
    {role:"최재형",actors:"임호준",x:"25%",y:"50%",asset:"cast-ensemble.jpg"},
    {role:"주인 게이샤",actors:"오수연 · 신진욱",x:"100%",y:"100%",asset:"cast-ensemble.jpg"},
  ];
  const maleEnsemble = ["이석진","정이석","장영준","서성종"], femaleEnsemble = ["김지원","정혜영","신서현"];
  const fixedEnsemble = [...maleEnsemble,...femaleEnsemble];
  // Temporary illustrations until each actor's photo arrives; women's roles decide which set an actor uses.
  const femaleRoles = ["설희","링링","조마리아","주인 게이샤"];
  const maleArt = [["50%","50%"],["75%","50%"],["100%","50%"]], femaleArt = [["0%","100%"],["25%","100%"],["50%","100%"],["75%","100%"]];
  const singer = "이성수";
  const roleAliases={남앙1:"앙상블",남앙2:"앙상블",남앙3:"앙상블",남앙4:"앙상블",여앙1:"앙상블",여앙2:"앙상블",여앙3:"앙상블",여앙4:"앙상블",주인게이샤:"주인 게이샤"};
  for (const label of ["남성 앙상블","여성 앙상블",...Array.from({length:4},(_,i)=>`남성 앙상블 ${i+1}`),...Array.from({length:4},(_,i)=>`여성 앙상블 ${i+1}`)]) roleAliases[label]="앙상블";
  function roleName(role) { return roleAliases[role] || role; }
  function allCastRoles() {
    const roles=[...castBoard];
    const known=new Set([...castBoard.map(c=>c.role),"앙상블","싱어"]);
    for (const show of data.shows) for (const item of (show.casting||[])) {
      const name=roleName(item.role);
      if (name && !known.has(name)) {known.add(name);roles.push({role:name,actors:""});}
    }
    return roles;
  }

  function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[c]); }
  function notice(message, bad = false) {
    const target = document.getElementById("notice");
    if (!target) return;
    target.textContent = message;
    target.className = bad ? "alert" : "success";
    target.hidden = !message;
    target.scrollIntoView({block:"nearest"});
  }
  // Errors sit next to the button that was pressed; the page-top notice is out of view on a long form.
  function formError(form, message) {
    let box=form.querySelector(".form-error");
    if (!box) {box=document.createElement("p");box.className="form-error";box.setAttribute("role","alert");form.querySelector("button[type=submit],button:not([type])").before(box);}
    box.textContent=message;
    box.scrollIntoView({block:"nearest"});
  }
  function shell(html) { app.innerHTML = `<div id="notice" role="alert" hidden></div>${html}`; }
  function page(title, body, overline = "") {
    shell(`<section class="paper form-page"><p class="overline">${esc(overline)}</p><h1>${esc(title)}</h1>${body}</section>`);
  }
  function mountTurnstile() {
    const target=document.getElementById("turnstile");
    if (!target || !cfg.turnstileSiteKey || cfg.turnstileSiteKey.includes("TURNSTILE_")) return;
    if (!window.turnstile) {setTimeout(mountTurnstile,200);return;}
    if (target.dataset.mounted) return;
    turnstileId=window.turnstile.render(target,{sitekey:cfg.turnstileSiteKey});
    target.dataset.mounted="yes";
  }
  // A Turnstile token is single-use, so every failed submit needs a fresh one.
  function resetTurnstile() { if (window.turnstile && turnstileId!==null && document.getElementById("turnstile")?.dataset.mounted) window.turnstile.reset(turnstileId); }
  async function api(action, body = null, auth = "") {
    if (!cfg.apiUrl || !cfg.anonKey || cfg.apiUrl.includes("PROJECT_REF")) throw new Error("사이트 설정이 준비되지 않았습니다.");
    const r = await fetch(`${cfg.apiUrl}?action=${encodeURIComponent(action)}`, {
      method:body === null ? "GET" : "POST",
      headers:{apikey:cfg.anonKey,...(body === null ? {} : {"content-type":"application/json"}),...(auth ? {authorization:`Bearer ${auth}`} : {})},
      body:body === null ? undefined : JSON.stringify(body),cache:"no-store",
    });
    const result = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(result.error || "처리하지 못했습니다."),{status:r.status});
    return result;
  }
  function kst(iso) {
    if (!iso) return "시간 준비 중";
    return new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(iso));
  }
  function currentHash() { return (location.hash.slice(1) || "home").split("?")[0]; }
  async function refresh() { data = await api("public"); }
  function showTime(iso) {
    return iso ? new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(iso)) : "시간 준비 중";
  }
  function endTime(s) {
    const minutes=Number(data.settings.running_minutes);
    return s.starts_at && minutes>0 ? showTime(new Date(Date.parse(s.starts_at)+minutes*60000).toISOString()) : "";
  }
  function bookingState(s) {
    if (Date.now()>=BOOKING_DEADLINE) return "예약 마감";
    if (s.booked>=s.capacity) return "매진";
    return data.ready && s.booking_open && s.starts_at ? "예약 가능" : "예약 준비 중";
  }
  function contactLine() { return data?.settings.contact ? `<p>문의 ${esc(data.settings.contact)}</p>` : ""; }
  function card(s) {
    const state = bookingState(s), open = state==="예약 가능";
    return `<article class="show-card"><div class="show-card-top"><span class="eyebrow">${s.slot}회차</span><span class="status">${state}</span></div><h3>${esc(showTime(s.starts_at))}${endTime(s)?` <small class="show-end">– ${esc(endTime(s))} 종료 예정</small>`:""}</h3><div class="show-actions">${open ? `<button type="button" class="button" data-reserve="${s.id}">예약하기</button>` : ""}<a href="#cast" data-cast-for="${s.id}">이 회차 출연자 보기 <span aria-hidden="true">↗</span></a></div></article>`;
  }
  function scheduleCalendar() {
    const days = new Set(data.shows.map(show=>show.day));
    const start = new Date(`${[...days].sort()[0]}T12:00:00+09:00`);
    const end = new Date(`${[...days].sort().at(-1)}T12:00:00+09:00`);
    start.setDate(start.getDate()-start.getDay()-7);
    end.setDate(end.getDate()+(6-end.getDay())+7);
    const total = Math.round((end-start)/86400000)+1;
    const cells = Array.from({length:total},(_,index)=>{
      const date = new Date(start);
      date.setDate(start.getDate()+index);
      const year=date.getFullYear(), month=date.getMonth()+1, number=date.getDate();
      const key=`${year}-${String(month).padStart(2,"0")}-${String(number).padStart(2,"0")}`;
      const monthMark=number===1?`<small class="calendar-month-mark">${month}월</small>`:"";
      const label=`${year}년 ${month}월 ${number}일`;
      if (days.has(key)) return `<button type="button" class="calendar-day" data-show-day="${key}" aria-label="${label} 공연 보기" aria-pressed="false">${monthMark}<span>${number}</span></button>`;
      return `<span class="calendar-day is-inactive ${date<start||date>end?'is-outside':''}" aria-hidden="true">${monthMark}<span>${number}</span></span>`;
    }).join('');
    return `<div class="calendar-month"><h3>${start.getFullYear()}년 ${Number([...days].sort()[0].slice(5,7))}월<span class="calendar-range-end">–${Number([...days].sort().at(-1).slice(5,7))}월 공연 일정</span></h3><div class="calendar-weekdays" aria-hidden="true"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div><div class="calendar-days">${cells}</div></div>`;
  }
  function renderSelectedDay() {
    const days = [...new Set(data.shows.map(show=>show.day))].sort();
    if (!days.includes(selectedDay)) selectedDay = days[0] || null;
    document.querySelectorAll('[data-show-day]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.showDay===selectedDay)));
    const heading = document.getElementById('selected-day-title');
    const grid = document.getElementById('show-grid');
    if (!heading || !grid) return;
    if (!selectedDay) {heading.textContent="공연 일정 준비 중";grid.innerHTML="<p>등록된 공연이 없습니다.</p>";return;}
    const date = new Date(`${selectedDay}T12:00:00+09:00`);
    const weekday = new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",weekday:"long"}).format(date);
    heading.textContent=`${Number(selectedDay.slice(5,7))}월 ${Number(selectedDay.slice(8))}일 ${weekday}`;
    grid.innerHTML=data.shows.filter(show=>show.day===selectedDay).sort((a,b)=>a.slot-b.slot).map(card).join('');
  }
  function assignedActors(show, role) {
    return [...new Set((Array.isArray(show.casting)?show.casting:[]).filter(x=>roleName(x.role)===role).map(x=>x.actor).filter(Boolean))];
  }
  // Roles played by different actors on different days, or whose actors are not announced yet.
  function isShared(c) { return !c.actors || c.actors.includes(" · "); }
  // The seven fixed members perform every time; actors resting from their own role are entered per show as "앙상블",
  // because some of them work as stage crew that day instead.
  function ensembleFor(show) {
    const inRole=new Set((show.casting||[]).filter(x=>roleName(x.role)!=="앙상블").map(x=>x.actor));
    return [...new Set([...fixedEnsemble,...assignedActors(show,"앙상블")])].filter(name=>!inRole.has(name));
  }
  function renderEnsemble(show) {
    const names=ensembleFor(show), singers=assignedActors(show,"싱어");
    const actorsOf=female=>castBoard.filter(c=>femaleRoles.includes(c.role)===female).flatMap(c=>c.actors.split(" · "));
    const women=[...femaleEnsemble,...actorsOf(true)], men=[...maleEnsemble,...actorsOf(false)];
    let m=0,w=0;
    const card=name=>{
      const art=women.includes(name)?femaleArt[w++%femaleArt.length]:men.includes(name)?maleArt[m++%maleArt.length]:null;
      return cardHtml({role:"앙상블",...(art?{x:art[0],y:art[1],asset:"cast-ensemble.jpg"}:{})},name);
    };
    document.getElementById("cast-ensemble").innerHTML=`<h3 class="cast-ensemble-title">앙상블 · 싱어</h3><div class="cast-board">${names.map(card).join("")}${(singers.length?singers:[singer]).map(name=>cardHtml({role:"싱어",x:"50%",y:"50%",asset:"cast-group.jpg"},name)).join("")}</div>`;
  }
  function castCard(c, show) {
    const assigned=assignedActors(show,c.role);
    // Several candidates without an assignment stay undisclosed: only one of them performs in a given show.
    const shown=assigned.length?assigned.join(" · "):c.actors&&!isShared(c)?c.actors:"추후 공개";
    return cardHtml(c,shown);
  }
  function cardHtml(c, shown) {
    const art=c.asset?`<div class="cast-art" role="img" aria-label="${esc(c.role)} 배역 콘셉트 일러스트, 실제 배우 사진 아님" style="--cast-image:url('assets/${c.asset}');--cast-size:${c.asset==='cast-group.jpg'?'100% 100%':c.asset==='cast-ensemble.jpg'?'500% 300%':'300% 200%'};--cast-x:${c.x};--cast-y:${c.y}"></div>`:`<div class="cast-art cast-art--placeholder" role="img" aria-label="${esc(c.role)} 배역 이미지 준비 중"><span aria-hidden="true">WHO IS JANE?</span></div>`;
    return `<article class="cast-card">${art}<div class="cast-label"><h3>${esc(c.role)}</h3><span>${esc(shown)}</span></div></article>`;
  }
  function castSelector(s) {
    const when=new Date(s.starts_at);
    const weekday=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",weekday:"short"}).format(when);
    const time=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit",hour12:false}).format(when);
    return `<button type="button" class="cast-show" data-cast-show="${s.id}" aria-label="${esc(kst(s.starts_at))} ${s.slot}회차" aria-pressed="false"><strong>${esc(s.day.slice(5).replace("-","."))} <small>${esc(weekday)}</small></strong><span>${esc(time)} · ${s.slot}회차</span></button>`;
  }
  function renderCastSelection() {
    const show=data.shows.find(s=>s.id===castShowId)||data.shows[0];
    if (!show) return;
    castShowId=show.id;
    document.querySelectorAll('[data-cast-show]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.castShow)===show.id)));
    document.getElementById('cast-selection-note').textContent=`${kst(show.starts_at)} 회차 출연진입니다.`;
    const state=bookingState(show);
    document.querySelectorAll('.cast-reserve').forEach(box=>{box.innerHTML=state==="예약 가능"?`<button type="button" class="button" data-reserve="${show.id}" aria-label="${esc(kst(show.starts_at))} 회차 예약하기">이 회차 예약하기</button>`:`<span>${state}</span>`;});
    document.getElementById('cast-board').innerHTML=allCastRoles().map(c=>castCard(c,show)).join('');
    renderEnsemble(show);
  }
  function revealHome() {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if (entry.isIntersecting) {entry.target.classList.add('is-visible');observer.unobserve(entry.target);}
    }),{threshold:.08});
    document.querySelectorAll('.reveal').forEach(el=>{el.classList.add('will-reveal');observer.observe(el);});
  }
  async function writeCalligraphy(target) {
    if (!target || !window.JANE_STROKES || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const layer=document.createElement('div');
      layer.className='hero-hanzi-layer';
      layer.setAttribute('aria-hidden','true');
      const paths=[];
      const completedMasks=[];
      for (const [index,char] of Array.from('爲國獻身軍人本分').entries()) {
        const strokes=window.JANE_STROKES[char];
        if (!Array.isArray(strokes) || !strokes.length) throw new Error('획 데이터가 없습니다.');
        if (index%4===0) {
          const row=document.createElement('div');
          row.className='hero-hanzi-row';
          layer.appendChild(row);
        }
        const cell=document.createElement('span');
        cell.className='hero-hanzi-char';
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 109 109');
        svg.setAttribute('focusable','false');
        const mask=document.createElementNS('http://www.w3.org/2000/svg','mask');
        const maskId=`hero-stroke-${index}`;
        mask.setAttribute('id',maskId);
        mask.setAttribute('maskUnits','userSpaceOnUse');
        const complete=document.createElementNS('http://www.w3.org/2000/svg','rect');
        complete.setAttribute('width','109');
        complete.setAttribute('height','109');
        complete.setAttribute('fill','white');
        complete.setAttribute('opacity','0');
        completedMasks.push(complete);
        for (const d of strokes) {
          const path=document.createElementNS('http://www.w3.org/2000/svg','path');
          path.setAttribute('d',d);
          mask.appendChild(path);
          paths.push(path);
        }
        mask.appendChild(complete);
        const defs=document.createElementNS('http://www.w3.org/2000/svg','defs');
        defs.appendChild(mask);
        svg.appendChild(defs);
        const glyph=document.createElementNS('http://www.w3.org/2000/svg','text');
        glyph.setAttribute('x','54.5');
        glyph.setAttribute('y','87');
        glyph.setAttribute('text-anchor','middle');
        glyph.setAttribute('mask',`url(#${maskId})`);
        glyph.textContent=char;
        svg.appendChild(glyph);
        cell.appendChild(svg);
        layer.lastChild.appendChild(cell);
      }
      target.appendChild(layer);
      for (const path of paths) {
        const length=path.getTotalLength();
        path.style.strokeDasharray=String(length+2);
        path.style.strokeDashoffset=String(length+2);
      }
      target.classList.add('is-writing');
      await new Promise(resolve=>requestAnimationFrame(resolve));
      for (const path of paths) {
        if (!target.isConnected) return;
        const duration=Math.max(14,Math.min(55,Math.round(path.getTotalLength()*.38)));
        path.style.transition=`stroke-dashoffset ${duration}ms linear`;
        path.style.strokeDashoffset='0';
        await new Promise(resolve=>setTimeout(resolve,duration+2));
      }
      completedMasks.forEach(rect=>rect.setAttribute('opacity','1'));
      target.classList.add('is-finished');
    } catch (_) {
      target.classList.remove('is-writing');
      target.querySelector('.hero-hanzi-layer')?.remove();
    }
  }
  async function writeIntroCaption(overlay) {
    const write=async(node,delay)=>{
      const chars=Array.from(node.dataset.introText);
      for (let index=0;index<chars.length;index++) {
        if (!overlay.isConnected) return;
        node.textContent+=chars[index];
        await new Promise(resolve=>setTimeout(resolve,delay));
      }
    };
    await Promise.all([
      write(overlay.querySelector('.intro-reading span'),95),
      write(overlay.querySelector('.intro-meaning span'),75),
    ]);
  }
  function openAtTop() {
    window.scrollTo({top:0,behavior:'instant'});
    history.scrollRestoration='auto';
  }
  function closeIntro() {
    if (introOverlay?.classList.contains('is-exiting')) return;
    openAtTop();
    const overlay=introOverlay;
    const hadFocus=!!introOverlay?.contains(document.activeElement);
    // The page behind stays hidden and still until the overlay is completely gone, then the photos and title arrive.
    const startHomeMotion=()=>{
      document.body.classList.remove('intro-hold','intro-leaving');
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.body.classList.add('home-motion-ready');
    };
    if (overlay) {
      let finished=false;
      const finish=()=>{
        if (finished) return;
        finished=true;
        if (introOverlay===overlay) introOverlay=null;
        overlay.remove();
        startHomeMotion();
      };
      overlay.classList.add('is-exiting');
      document.body.classList.add('intro-leaving');
      overlay.addEventListener('transitionend',event=>{if (event.target===overlay) finish();});
      window.setTimeout(finish,1500);
    } else startHomeMotion();
    introBackground.forEach(element=>{element.inert=false;});
    introBackground=[];
    document.body.classList.remove('intro-playing');
    if (hadFocus) {
      const heading=document.querySelector('.hero-main h1');
      heading?.setAttribute('tabindex','-1');
      heading?.focus({preventScroll:true});
    }
  }
  async function playIntro() {
    if (introSeen) return;
    introSeen=true;
    if (location.hash && location.hash!=='#home') return;
    if (!window.JANE_STROKES || matchMedia('(prefers-reduced-motion: reduce)').matches) {openAtTop();return;}
    window.scrollTo({top:0,behavior:'instant'});
    const overlay=document.createElement('div');
    overlay.className='intro-overlay';
    overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('tabindex','-1');
    overlay.setAttribute('aria-label','위국헌신 군인본분');
    overlay.innerHTML='<div class="intro-script hero-script" role="img" aria-label="위국헌신 군인본분"><span class="hero-script-fallback">爲國獻身</span><span class="hero-script-fallback">軍人本分</span></div><div class="intro-caption"><p class="intro-reading" aria-label="위국헌신 군인본분"><span aria-hidden="true" data-intro-text="위국헌신 군인본분"></span></p><p class="intro-meaning" aria-label="나라를 위해 몸 바침은 군인의 본분이다."><span aria-hidden="true" data-intro-text="나라를 위해 몸 바침은 군인의 본분이다."></span></p></div><button class="intro-enter" type="button" aria-label="공연 소개 보기" hidden><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
    document.body.appendChild(overlay);
    document.body.classList.add('intro-playing','intro-hold');
    introOverlay=overlay;
    introBackground=[document.querySelector('header'),app,document.querySelector('footer')].filter(Boolean);
    introBackground.forEach(element=>{element.inert=true;});
    const enter=overlay.querySelector('.intro-enter');
    overlay.addEventListener('click',()=>{if(overlay.classList.contains('is-ready')) closeIntro();});
    overlay.addEventListener('keydown',event=>{if(event.key==='Escape' && overlay.classList.contains('is-ready')) closeIntro();});
    overlay.focus({preventScroll:true});
    await Promise.all([writeCalligraphy(overlay.querySelector('.intro-script')),writeIntroCaption(overlay)]);
    if (introOverlay!==overlay) return;
    await new Promise(resolve=>setTimeout(resolve,900));
    if (introOverlay!==overlay) return;
    overlay.classList.add('is-ready');
    enter.hidden=false;
    enter.focus({preventScroll:true});
    await new Promise(resolve=>setTimeout(resolve,1000));
    if (introOverlay===overlay) closeIntro();
  }
  function home() {
    const settings = data.settings;
    shell(`<section class="hero"><div class="hero-main"><div class="hero-title-wrap"><p class="hero-script-title" aria-hidden="true">WHO IS <span class="hero-script-jane">JANE</span></p><h1 class="hero-title">누가 <span class="hero-title-accent">죄인인가</span></h1></div><div id="story" class="hero-story"><p class="hero-context">나라가 무너지던 시대,<br>끝내 물러서지 않은 사람들</p><p class="hero-dateline">1909년, 하얼빈</p><p class="hero-story-lead">그날의 <span class="hero-choice-accent">선택</span>을 다시 마주합니다.</p></div><div class="hero-meta"><span>2027. 02. 27 — 03. 01</span><span>서일대학교 배양관</span></div><a class="hero-link" href="#schedule">공연 일정 · 예약 <span aria-hidden="true">↗</span></a></div><aside class="story-archive" aria-label="안중근 의사 자료 사진"><figure class="archive-portrait"><img src="ahn-jung-geun-portrait.jpg" alt="안중근 의사의 흑백 초상 사진" loading="lazy"><figcaption>도마 안중근</figcaption></figure><figure class="archive-handprint"><div class="archive-handprint-crop"><img src="ahn-handprint-original.jpg" alt="안중근 의사 유묵 인내에 찍힌 약지 끝마디가 없는 왼손바닥 인장" loading="lazy"></div><figcaption></figcaption></figure></aside><a class="hero-scroll" href="#schedule">공연 일정 보기 <span aria-hidden="true">↓</span></a></section><section id="schedule" class="reveal"><p class="overline">PERFORMANCES</p><h2>공연 일정</h2><p class="section-intro">공연 날짜를 선택해 회차별 시간과 출연진을 확인하세요.</p><div class="schedule-layout"><div class="schedule-calendar" aria-label="공연 날짜 선택"><div class="calendar-legend"><span class="calendar-legend-mark" aria-hidden="true"></span>표시된 날짜에 공연이 있습니다.</div>${scheduleCalendar()}</div><div class="schedule-detail"><p class="schedule-detail-label">선택한 공연일</p><h3 id="selected-day-title"></h3><p class="schedule-venue">장소 <a href="https://map.kakao.com/link/search/${encodeURIComponent(settings.venue || "서일대학교 배양관")}" target="_blank" rel="noopener noreferrer">${esc(settings.venue || "장소 안내 준비 중")} <span aria-hidden="true">↗</span></a><span>주차비는 지원되지 않습니다.</span></p><div id="show-grid" class="show-grid" aria-live="polite"></div></div></div></section><section id="cast" class="cast-section reveal"><div class="cast-heading"><div><p class="overline">THE PEOPLE</p><h2>캐스팅</h2><p id="cast-selection-note"></p></div><div class="cast-reserve"></div></div><div class="cast-selectors" role="group" aria-label="공연 날짜와 회차 선택">${data.shows.map(castSelector).join("")}</div><div id="cast-board" class="cast-board"></div><div id="cast-ensemble" class="cast-ensemble"></div><div class="cast-reserve cast-reserve--end"></div></section><section class="info"><div><p class="overline">VENUE</p><h2>공연 안내</h2><p>${esc(settings.venue || "장소 안내 준비 중")}</p><p>러닝타임 ${Math.floor(settings.running_minutes/60)}시간 ${settings.running_minutes%60}분 (인터미션 포함)</p><p>${esc(settings.entry_info)}</p>${contactLine()}</div><div><p class="overline">YOUR RESERVATION</p><h2>내 예약</h2><p>예약 전화번호 또는 예약번호로 찾고 문자 인증 후 내용을 확인할 수 있습니다.</p><a class="button outline" href="#lookup">예약 확인하기</a></div></section>`);
    renderSelectedDay();
    renderCastSelection();
    revealHome();
    playIntro();
    if (["#schedule","#cast","#story"].includes(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
  function reserve() {
    const back='<p><a class="button outline" href="#schedule">공연 일정 보기</a></p>';
    if (Date.now()>=BOOKING_DEADLINE) { page("예약 마감",`<p>온라인 예약이 마감되었습니다.</p>${contactLine()}${back}`,"RESERVATION");return; }
    if (!data.ready) { page("예약 준비 중","<p>공연 정보와 문자 발송 설정을 확인하고 있습니다.</p>","RESERVATION");return; }
    const bookable=data.shows.filter(s=>bookingState(s)==="예약 가능");
    if (!bookable.length) {
      const soldOut=data.shows.every(s=>s.booked>=s.capacity);
      page(soldOut?"전 회차 매진":"예약 준비 중",`<p>${soldOut?"모든 회차가 매진되었습니다.":"지금 예약할 수 있는 회차가 없습니다."}</p>${contactLine()}${back}`,"RESERVATION");return;
    }
    const options=bookable.map(s=>`<option value="${s.id}" ${s.id===selectedShow?"selected":""}>${esc(kst(s.starts_at))} · ${s.slot}회차</option>`).join("");
    page("공연 예약",`<p>전화번호 하나로 회차마다 한 건씩 예약할 수 있습니다.</p>${data.sms_available?"":"<p class='alert-inline'>문자 발송 상한에 도달했습니다. 예약번호를 완료 화면에서 확인해 보관하세요.</p>"}<form id="reserve-form"><label>공연 회차<select name="show_id" required><option value="">회차 선택</option>${options}</select></label><label>휴대전화 번호<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="010-1234-5678" required></label><label>예약 인원<input name="people" type="number" min="1" max="${data.settings.max_people}" value="1" required></label><label>배우에게 전할 응원의 말 <small>선택 · 최대 500자</small><textarea name="cheer" maxlength="500" rows="4" placeholder="이름·연락처는 적지 말아 주세요."></textarea></label><div class="consent"><strong>개인정보 수집·이용 동의</strong><p>예약과 공연 안내에 필요한 정보만 받습니다.</p><dl class="consent-list"><div><dt>이용 목적</dt><dd>예약 관리, 예약·공연 안내 문자 발송, 공연 당일 입장 확인, 응원의 말 전달</dd></div><div><dt>수집 항목</dt><dd>필수: 휴대전화 번호, 예약 인원, 공연 회차<br>선택: 응원의 말</dd></div><div><dt>보유 기간</dt><dd>${esc(kst(data.settings.purge_after))}까지 보관한 뒤 예약 시스템에서 삭제합니다. 시스템 백업과 문자 발송 기록은 각 서비스의 보관 기간이 지나면 삭제됩니다.</dd></div><div><dt>동의 거부</dt><dd>동의를 거부하실 수 있으나, 동의하지 않으면 예약할 수 없습니다.</dd></div></dl><label class="checkbox"><input type="checkbox" name="consent" required> <span>개인정보 수집·이용에 동의합니다. (필수)</span></label></div><div id="turnstile"></div><button class="button" type="submit">예약 확정하기</button></form>`,"RESERVATION");
    mountTurnstile();
  }
  function ticket(result) {
    shell(`<section class="ticket"><p class="overline">RESERVATION CONFIRMED</p><h1>예약이 완료되었습니다.</h1><p>예약번호를 보관하세요. 문자 발송 결과와 관계없이 예약은 완료되었습니다.</p><div class="ticket-code">${esc(result.code)}</div><dl><div><dt>공연일시</dt><dd>${esc(kst(result.starts_at))}</dd></div><div><dt>장소</dt><dd>${esc(result.venue)}</dd></div><div><dt>예약 인원</dt><dd>${result.people}명</dd></div></dl>${data&&!data.sms_available?"<p>지금은 문자 인증을 이용할 수 없어 온라인 예약 확인이 어렵습니다.</p>":'<p><a class="button outline" href="#lookup">내 예약 확인</a></p>'}${Date.now()<BOOKING_DEADLINE?'<p><a class="text-link" href="#schedule">다른 회차도 예약하기</a></p>':""}${contactLine()}</section>`);
  }
  function cancelled() {
    page("예약이 취소되었습니다.",Date.now()<BOOKING_DEADLINE?'<p>다른 회차로 다시 예약하실 수 있습니다.</p><p><a class="button outline" href="#schedule">다른 회차 보기</a></p>':"<p>온라인 예약이 마감되어 새로 예약하실 수는 없습니다.</p>","RESERVATION");
  }
  function sessionExpired() {
    ticketToken="";sessionStorage.removeItem("jane_ticket_token");
    lookupMessage="인증 시간이 지났습니다. 다시 인증해 주세요.";location.hash="#lookup";
  }
  function lookup() {
    page("내 예약 확인",`<p>예약 전화번호 또는 6자리 예약번호를 입력하면 예약 전화번호로 인증번호를 보냅니다.</p><form id="lookup-form"><label>전화번호 또는 예약번호<input name="key" required autocomplete="off"></label><div id="turnstile"></div><button class="button">인증번호 받기</button></form><p class="muted">예약이 있는 경우에만 인증번호가 발송됩니다.</p>`,"FIND YOUR TICKET");
    if (lookupMessage) {notice(lookupMessage,true);lookupMessage="";}
    mountTurnstile();
  }
  function verify() {
    page("문자 인증",`<p>예약 전화번호로 받은 6자리 인증번호를 입력하세요. 5분 동안 유효합니다.</p><form id="verify-form"><label>인증번호<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><button class="button">예약 확인</button></form><p class="muted">문자가 오지 않으면 입력한 번호를 확인해 주세요. 예약이 없으면 문자가 발송되지 않습니다.</p><p><a class="text-link" href="#lookup">번호 다시 입력</a></p>${contactLine()}`,"VERIFY");
  }
  async function manage() {
    if (!ticketToken) { location.hash="#lookup";return; }
    const {reservations}=await api("manage",{},ticketToken);
    if (!reservations.length) {page("내 예약",'<p>유효한 예약이 없습니다.</p><p><a class="button outline" href="#schedule">공연 일정 보기</a></p>',"YOUR TICKET");return;}
    const held=new Set(reservations.map(r=>r.show_id)),open=Date.now()<BOOKING_DEADLINE;
    const card=r=> {
      const opts=data.shows.filter(s=>s.booking_open&&s.starts_at&&!held.has(s.id)&&s.booked+r.people<=s.capacity).map(s=>`<option value="${s.id}">${esc(kst(s.starts_at))}</option>`).join("");
      const change=open&&!r.admitted?(opts?`<form class="change-form" data-code="${esc(r.code)}"><label>변경할 회차<select name="show_id" required><option value="">회차 선택</option>${opts}</select></label><button class="button">회차 변경</button></form>`:"<p>지금 변경할 수 있는 다른 회차가 없습니다.</p>"):`<p>${r.admitted?"입장한 예약은 변경할 수 없습니다.":"회차 변경이 마감되었습니다."}</p>`;
      return `<section class="ticket"><div class="ticket-code">${esc(r.code)}</div><dl><div><dt>공연일시</dt><dd>${esc(kst(r.starts_at))}</dd></div><div><dt>예약 인원</dt><dd>${r.people}명</dd></div><div><dt>입장 완료</dt><dd>${r.admitted}명</dd></div><div><dt>장소</dt><dd>${esc(data.settings.venue)}</dd></div></dl></section><section class="paper manage"><h2>예약 관리</h2>${change}${!r.admitted?`<form class="cancel-form" data-code="${esc(r.code)}" data-when="${esc(kst(r.starts_at))}"><button class="text-danger">예약 취소</button></form>`:""}</section>`;
    };
    shell(`<section class="paper manage-head"><p class="overline">YOUR TICKET</p><h1>내 예약</h1>${reservations.length>1?`<p>예약 ${reservations.length}건이 있습니다. 예약번호는 회차마다 다릅니다.</p>`:""}</section>${reservations.map(card).join("")}`);
  }
  async function authLogin(email,password) {
    const r=await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`,{method:"POST",headers:{apikey:cfg.anonKey,"content-type":"application/json"},body:JSON.stringify({email,password})});
    const result=await r.json();
    if (!r.ok) throw new Error("로그인 정보를 확인하세요.");
    adminSession=result;
    sessionStorage.setItem("jane_admin_session",JSON.stringify(result));
    return result.access_token;
  }
  async function adminToken() {
    if (!adminSession) return "";
    if (Date.now()/1000 < (adminSession.expires_at||0)-60) return adminSession.access_token;
    const r=await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=refresh_token`,{method:"POST",headers:{apikey:cfg.anonKey,"content-type":"application/json"},body:JSON.stringify({refresh_token:adminSession.refresh_token})});
    if (!r.ok) {adminSession=null;sessionStorage.removeItem("jane_admin_session");return "";}
    adminSession=await r.json();sessionStorage.setItem("jane_admin_session",JSON.stringify(adminSession));
    return adminSession.access_token;
  }
  async function admin() {
    if (!data) await refresh();
    const access=await adminToken();
    if (!access) {page("운영 로그인",`<form id="admin-login"><label>이메일<input name="email" type="email" autocomplete="username" required></label><label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label><button class="button">로그인</button></form>`,"STAFF");return;}
    const staff=await api("staff",{},access);
    staffRole=staff.role;
    const tabs=[["reservation","예약 검색·입장"],["shows","회차·캐스팅"],...(staffRole==="admin"?[["settings","공연·문자 설정"],["messages","문자 현황"]]:[])];
    shell(`<section class="paper admin-wide"><div class="admin-bar"><h1>운영</h1><span class="admin-role">${staffRole==="admin"?"관리자":"티켓부스"}</span><button class="button outline small" id="admin-logout">로그아웃</button></div><div class="actions admin-tabs">${tabs.map(([key,label])=>`<button class="button outline" data-admin="${key}">${label}</button>`).join("")}</div><div id="admin-content"></div></section>`);
    await adminView("reservation");
  }
  const STATUS_LABEL={active:"유효",cancelled:"취소됨"};
  const SMS_KIND={otp:"인증번호",confirm:"예약 확정",change:"회차 변경",reminder:"전날 안내"};
  const SMS_STATE={pending:"대기",sending:"발송 중",accepted:"업체 접수",delivered:"수신 완료",failed:"실패",unknown:"결과 미확인",capped:"한도 도달",cancelled:"취소됨"};
  const TIME_SETTINGS=["last_end","purge_after"];
  // datetime-local has no time zone, so these fields always show and save Korean time.
  function kstInput(iso) { return iso?new Date(Date.parse(iso)+9*3600000).toISOString().slice(0,16):""; }
  function fromKstInput(value) { return `${value.slice(0,16)}:00+09:00`; }
  function adminTarget(html) { document.getElementById("admin-content").innerHTML=html; }
  function settingForm(key,label,settings) {
    const template=key.endsWith("_template");
    const sample={"공연명":settings.title,"예약번호":"123456","공연날짜":"2027.02.27",
      "공연시간":"14:00","예약인원":"2","장소":settings.venue||"공연 장소",
      "입장안내":settings.entry_info||"입장 안내","예약확인URL":`${location.origin}/#lookup`,
      "문의전화":settings.contact||"01012345678"};
    const input=template?`<textarea name="value" rows="6" required>${esc(settings[key])}</textarea>`:
      TIME_SETTINGS.includes(key)?`<input name="value" type="datetime-local" value="${kstInput(settings[key])}" required>`:
      `<input name="value" value="${esc(settings[key]??"")}" required>`;
    const preview=template?`<div class="preview-values">${Object.entries(sample).map(([token,value])=>
      `<label data-token-wrap="${esc(token)}">${esc(token)}<input data-token="${esc(token)}" value="${esc(value)}"></label>`).join("")}</div><div class="sms-preview"><strong>최종 문자 미리보기</strong><pre></pre><small></small></div>`:"";
    return `<form class="setting-form" data-key="${key}"><label>${label}${input}</label>${preview}<button class="button small">저장</button></form>`;
  }
  function updateTemplatePreview(form) {
    const template=form.querySelector("textarea[name=value]");
    if (!template) return;
    const values=Object.fromEntries([...form.querySelectorAll("[data-token]")].map(x=>[x.dataset.token,x.value]));
    for (const input of form.querySelectorAll("[data-token]")) {
      input.closest("label").hidden=!template.value.includes(`{${input.dataset.token}}`);
    }
    const text=template.value.replace(/\{([^{}]+)\}/g,(match,key)=>values[key]??match);
    form.querySelector(".sms-preview pre").textContent=text;
    const bytes=new TextEncoder().encode(text).length;
    form.querySelector(".sms-preview small").textContent=`예상 ${bytes<=90?"SMS":"LMS"} · UTF-8 ${bytes}바이트 (실제 과금 유형은 업체 결과 확인)`;
  }
  function showEditor(s,shows) {
    const cast=(s.casting||[]).map(x=>`${x.role} | ${x.actor}`).join("\n");
    const options=shows.filter(other=>other.id!==s.id).map(other=>
      `<option value="${other.id}">${esc(other.day)} · ${other.slot}회차</option>`).join("");
    return `<details class="show-item" data-show="${s.id}"><summary><strong>${esc(kst(s.starts_at))} · ${s.slot}회차</strong><span>예약 ${s.booked} / ${s.capacity}명</span><span class="badge ${s.booking_open?"good":""}">${s.booking_open?"예약 열림":"예약 닫힘"}</span></summary><form class="show-editor" data-id="${s.id}"><label>시작 시각 (한국 시각)<input name="starts_at" type="datetime-local" value="${kstInput(s.starts_at)}" required></label><label>정원<input name="capacity" type="number" min="1" value="${s.capacity}" required></label><label>캐스팅 (배역 | 배우)<textarea name="casting" rows="12">${esc(cast)}</textarea></label><div class="copy-casting"><select name="copy_source" aria-label="캐스팅을 복사할 회차"><option value="">다른 회차 선택</option>${options}</select><button type="button" class="button outline small" data-copy-casting>캐스팅 가져오기</button></div><label class="checkbox"><input name="booking_open" type="checkbox" ${s.booking_open?"checked":""}> 예약 가능</label><button class="button small">저장</button></form></details>`;
  }
  async function adminView(kind) {
    document.querySelectorAll("[data-admin]").forEach(tab=>tab.setAttribute("aria-current",String(tab.dataset.admin===kind)));
    // The search screen has nothing to load yet; the server refuses a lookup without a phone or booking number.
    if (kind==="reservation") {
      boothRows=null;
      adminTarget(`<h2>예약 검색·입장</h2>${boothShowPicker()}<form id="reservation-search"><label>전화번호 또는 예약번호<input name="key" required></label><button class="button">검색</button></form><div id="reservation-results"></div>`);
      return;
    }
    const token=await adminToken();
    const result=await api("admin-data",{kind},token);
    if (kind==="settings") {
      const s=result.settings,b=result.budget;
      const labels={title:"공연명",intro:"소개",venue:"장소",entry_info:"입장 안내",contact:"문의 전화",running_minutes:"러닝타임 (분, 인터미션 포함)",max_people:"건당 최대 인원",last_end:"마지막 공연 종료 시각 (한국 시각)",purge_after:"운영 DB 개인정보 파기 시각 (한국 시각)",reminder_hour:"리마인드 시각 (0~23시)",sms_total_limit:"전체 문자 최대 건수",sms_daily_limit:"하루 문자 최대 건수",confirm_template:"예약 확정 문자",change_template:"회차 변경 문자",reminder_template:"전날 안내 문자"};
      const groups=[["공연 정보",["title","intro","venue","entry_info","contact","running_minutes"]],["예약과 개인정보",["max_people","last_end","purge_after"]],["문자 발송",["reminder_hour","sms_total_limit","sms_daily_limit"]],["문자 내용",["confirm_template","change_template","reminder_template"]]];
      adminTarget(`<h2>공연·문자 설정</h2><p>발송 시도 전체 ${b.total}/${b.total_limit}건 · 오늘 ${b.daily}/${b.daily_limit}건. 0은 발송 중지입니다.</p>${groups.map(([title,keys])=>`<section class="setting-group"><h3>${title}</h3>${keys.map(key=>settingForm(key,labels[key],s)).join("")}</section>`).join("")}`);
      document.querySelectorAll(".setting-form").forEach(updateTemplatePreview);
    } else if (kind==="shows") {
      adminShows=result.shows;
      adminTarget(`<h2>회차·캐스팅</h2>${result.shows.map(s=>showEditor(s,result.shows)).join("")}`);
    } else if (kind==="messages") {
      adminTarget(`<h2>문자 현황</h2><p>접수는 최종 수신을 뜻하지 않습니다. 결과 미확인 건은 자동 재요청하지 않습니다.</p><div class="table-scroll"><table><thead><tr><th>유형</th><th>상태</th><th>요청 시각</th><th>업체 접수 ID</th><th>처리</th></tr></thead><tbody>${result.jobs.map(j=>`<tr><td>${esc(SMS_KIND[j.kind]||j.kind)}</td><td><span class="badge ${["accepted","delivered"].includes(j.state)?"good":["failed","capped","unknown"].includes(j.state)?"bad":""}">${esc(SMS_STATE[j.state]||j.state)}</span></td><td>${esc(kst(j.created_at))}</td><td>${esc(j.provider_id||j.error)}</td><td>${(j.state==="failed"||j.state==="capped")&&j.kind!=="otp"?`<button class="button small" data-retry="${esc(j.id)}">재요청</button>`:""}</td></tr>`).join("")}</tbody></table></div>`);
    }
  }
  function kstDay(value) { return new Date(value+9*3600000).toISOString().slice(0,10); }
  // The show staff are letting in: today's first show that has not finished yet, unless staff pick another.
  function currentBoothShow() {
    const today=data.shows.filter(s=>s.starts_at&&s.day===kstDay(Date.now()));
    const picked=today.find(s=>s.id===boothShowId);
    return picked||today.find(s=>Date.parse(s.starts_at)+data.settings.running_minutes*60000>Date.now())||today.at(-1)||null;
  }
  function boothShowPicker() {
    const today=data.shows.filter(s=>s.starts_at&&s.day===kstDay(Date.now())),now=currentBoothShow();
    if (!now) return `<p class="muted">오늘은 공연이 없습니다. 입장 처리는 공연 당일에만 할 수 있습니다.</p>`;
    return `<label class="booth-show">지금 입장 중인 회차<select id="booth-show">${today.map(s=>`<option value="${s.id}" ${s.id===now.id?"selected":""}>${esc(kst(s.starts_at))} · ${s.slot}회차</option>`).join("")}</select></label>`;
  }
  function reservationResults(rows) {
    boothRows=rows;
    const now=currentBoothShow();
    const show=r=>data.shows.find(s=>s.id===r.show_id);
    const rank=r=>(r.status==="active"?0:10)+(now&&r.show_id===now.id?0:1);
    const card=r=> {
      const s=show(r),active=r.status==="active",today=s?.day===kstDay(Date.now()),match=now&&r.show_id===now.id;
      const other=active&&r.admitted<r.people&&!match;
      const warning=!other?"":today?`<p class="alert-inline">지금 입장 중인 회차가 아닙니다. ${esc(kst(s.starts_at))} ${s.slot}회차 예약입니다.</p>`:`<p class="alert-inline">오늘 공연 예약이 아닙니다. ${esc(kst(s?.starts_at))} 예약입니다.</p>`;
      const admit=active&&today&&r.admitted<r.people?`<form class="admit-form" data-id="${r.id}" ${match?"":`data-other="${esc(kst(s.starts_at))} ${s.slot}회차"`}><label>이번 입장 인원<input name="count" type="number" min="1" max="${r.people-r.admitted}" required></label><button class="button small">입장 처리</button></form>`:"";
      return `<div class="booth-result"><h3>${esc(kst(s?.starts_at))} · ${s?.slot||""}회차</h3>${warning}<p class="booth-id">예약번호 <strong>${esc(r.code)}</strong> · ${esc(r.phone.replace(/^(\d{3})(\d{4})(\d{4})$/,"$1-$2-$3"))} <span class="badge ${active?"good":"bad"}">${esc(STATUS_LABEL[r.status]||r.status)}</span></p><dl class="booth-count"><div><dt>예약</dt><dd>${r.people}명</dd></div><div><dt>입장</dt><dd>${r.admitted}명</dd></div><div class="left"><dt>남음</dt><dd>${active?r.people-r.admitted:0}명</dd></div></dl>${staffRole==="admin"&&r.cheer?`<p>응원의 말: ${esc(r.cheer)}</p>`:""}${admit}${staffRole==="admin"&&active?`<form class="correct-form" data-id="${r.id}"><label>입장 인원 정정<input name="total" type="number" min="0" max="${r.people}" value="${r.admitted}" required></label><label>정정 사유<input name="note" required></label><button class="button small outline">정정 기록</button></form>`:""}</div>`;
    };
    document.getElementById("reservation-results").innerHTML=rows.length?[...rows].sort((a,b)=>rank(a)-rank(b)||a.show_id-b.show_id).map(card).join(""):"<p>예약을 찾지 못했습니다.</p>";
  }
  async function render() {
    await renderRoute();
    const route=currentHash();
    if (route!==lastRoute && PAGE_ROUTES.includes(route)) {
      window.scrollTo({top:0,behavior:"instant"});
      const title=app.querySelector("h1");
      if (title) {title.tabIndex=-1;title.focus({preventScroll:true});}
    }
    lastRoute=route;
  }
  async function renderRoute() {
    try {
      const hash=currentHash();
      if (!["home","schedule","cast","story"].includes(hash)) closeIntro();
      document.body.classList.toggle('is-home',!PAGE_ROUTES.includes(hash));
      document.body.classList.toggle('is-admin',hash==='admin');
      if (hash==="complete") {
        const receipt=JSON.parse(sessionStorage.getItem("jane_receipt")||"null");
        if (receipt) ticket(receipt); else location.hash="#home";
        return;
      }
      if (!data && hash!=="admin") await refresh();
      if (hash==="reserve") reserve(); else if (hash==="lookup") lookup(); else if (hash==="verify") verify(); else if (hash==="cancelled") cancelled();
      else if (hash==="manage") await manage(); else if (hash==="admin") await admin();
      else { if (!data) await refresh(); home(); }
    } catch (e) { if (currentHash()==="manage"&&e.status===401) {sessionExpired();return;} closeIntro(); document.body.classList.remove('is-home'); page("잠시 이용할 수 없습니다.",`<p>${esc(e.message)}</p><p><a href="#home">다시 시도</a></p>`); }
  }
  document.addEventListener("click", async e=> {
    const dayChoice=e.target.closest("[data-show-day]");
    if (dayChoice) {selectedDay=dayChoice.dataset.showDay;renderSelectedDay();}
    const castChoice=e.target.closest("[data-cast-show]");
    if (castChoice) {castShowId=Number(castChoice.dataset.castShow);renderCastSelection();}
    const castFor=e.target.closest("[data-cast-for]");
    if (castFor) {castShowId=Number(castFor.dataset.castFor);if(location.hash==="#cast") renderCastSelection();}
    const reserveButton=e.target.closest("[data-reserve]");
    if (reserveButton) {selectedShow=Number(reserveButton.dataset.reserve);location.hash="#reserve";}
    const adminButton=e.target.closest("[data-admin]");
    if (adminButton) try {await adminView(adminButton.dataset.admin);} catch (err) {notice(err.message,true);}
    const retryButton=e.target.closest("[data-retry]");
    if (retryButton) try {await api("admin-retry",{id:retryButton.dataset.retry},await adminToken());await adminView("messages");notice("문자를 다시 요청 목록에 넣었습니다.");} catch(err) {notice(err.message,true);}
    const copyButton=e.target.closest("[data-copy-casting]");
    if (copyButton) {
      const form=copyButton.closest("form"),source=adminShows.find(s=>s.id===Number(form.elements.copy_source.value));
      if (source) form.elements.casting.value=(source.casting||[]).map(x=>`${x.role} | ${x.actor}`).join("\n");
    }
    if (e.target.id==="admin-logout") {adminSession=null;staffRole=null;sessionStorage.removeItem("jane_admin_session");render();}
  });
  document.addEventListener("change", e=> {
    if (e.target.id!=="booth-show") return;
    boothShowId=Number(e.target.value);
    if (boothRows) reservationResults(boothRows);
  });
  document.addEventListener("input", e=> {
    const form=e.target.closest(".setting-form");
    if (form) updateTemplatePreview(form);
  });
  document.addEventListener("submit", async e=> {
    const form=e.target;
    e.preventDefault();
    const submit=form.querySelector("button[type=submit],button:not([type])");if(submit)submit.disabled=true;
    try {
      const values=Object.fromEntries(new FormData(form));
      if (form.id==="reserve-form") {
        if (cfg.isPreview) { formError(form,"현재 예약을 접수할 수 없습니다."); return; }
        const result=await api("reserve",{show_id:Number(values.show_id),phone:values.phone,people:Number(values.people),cheer:values.cheer,consent:form.elements.consent.checked,turnstileToken:values["cf-turnstile-response"]});
        sessionStorage.setItem("jane_receipt",JSON.stringify(result));
        location.hash="#complete";
        refresh().catch(()=>{});
      } else if (form.id==="lookup-form") {
        const result=await api("lookup-start",{key:values.key,turnstileToken:values["cf-turnstile-response"]});challengeId=result.challenge_id;
        if (challengeId) sessionStorage.setItem("jane_challenge_id",challengeId);
        if(challengeId) {location.hash="#verify";} else notice(result.message||"인증 문자를 보냈습니다.");
      } else if (form.id==="verify-form") {
        const result=await api("lookup-verify",{challenge_id:challengeId,code:values.code});
        ticketToken=result.access_token;sessionStorage.setItem("jane_ticket_token",ticketToken);
        sessionStorage.removeItem("jane_challenge_id");challengeId=null;location.hash="#manage";
      } else if (form.classList.contains("change-form")) {
        await api("change",{code:form.dataset.code,show_id:Number(values.show_id)},ticketToken);await refresh();await manage();notice("회차를 변경했습니다.");
      } else if (form.classList.contains("cancel-form")) {
        if(!confirm(`${form.dataset.when} 예약을 취소하시겠습니까?`)) return;
        await api("cancel",{code:form.dataset.code},ticketToken);await refresh().catch(()=>{});
        if (app.querySelectorAll(".cancel-form").length>1||app.querySelectorAll(".ticket").length>1) {await manage();notice(`${form.dataset.when} 예약을 취소했습니다.`);}
        else {ticketToken="";sessionStorage.removeItem("jane_ticket_token");location.hash="#cancelled";}
      } else if (form.id==="admin-login") {await authLogin(values.email,values.password);await admin();}
      else if (form.classList.contains("setting-form")) {await api("admin-setting",{key:form.dataset.key,value:TIME_SETTINGS.includes(form.dataset.key)?fromKstInput(values.value):values.value},await adminToken());await adminView("settings");notice("저장했습니다.");}
      else if (form.classList.contains("show-editor")) {
        const casting=String(values.casting||"").split("\n").filter(x=>x.trim()).map(x=>{const [role,...actor]=x.split("|");return {role:role.trim(),actor:actor.join("|").trim()};});
        await api("admin-show",{id:Number(form.dataset.id),starts_at:fromKstInput(values.starts_at),capacity:Number(values.capacity),booking_open:form.elements.booking_open.checked,casting},await adminToken());
        await refresh();await adminView("shows");
        document.querySelector(`.show-item[data-show="${form.dataset.id}"]`)?.setAttribute("open","");
        notice("회차를 저장했습니다.");
      } else if (form.id==="reservation-search") {
        lastSearchKey=values.key;
        const result=await api("admin-data",{kind:"reservation",key:lastSearchKey},await adminToken());reservationResults(result.reservations);
      } else if (form.classList.contains("admit-form") || form.classList.contains("correct-form")) {
        const correction=form.classList.contains("correct-form");
        if (form.dataset.other&&!confirm(`다른 회차 예약입니다.\n${form.dataset.other} 관객을 지금 입장 처리할까요?`)) return;
        await api(correction?"admin-correct":"admin-admit",{id:form.dataset.id,count:Number(values.count),total:Number(values.total),note:values.note},await adminToken());
        if (lastSearchKey) {
          const result=await api("admin-data",{kind:"reservation",key:lastSearchKey},await adminToken());
          reservationResults(result.reservations);
        }
        notice("입장 기록을 저장했습니다.");
      }
    } catch (err) {
      if (["reserve-form","lookup-form"].includes(form.id)) resetTurnstile();
      const own=form.classList.contains("change-form")||form.classList.contains("cancel-form");
      if (own&&err.status===401) sessionExpired();
      else if (own||["reserve-form","lookup-form","verify-form"].includes(form.id)) formError(form,err.message);
      else notice(err.message,true);
    }
    finally {if(submit)submit.disabled=false;}
  });
  window.addEventListener("hashchange",render);
  // Opening or refreshing the home page always plays the intro and starts at the top,
  // even when the address still points to a section or the browser remembers a scroll position.
  if (["home","schedule","cast","story"].includes(currentHash())) {
    history.scrollRestoration="manual";
    if (location.hash) history.replaceState(null,"",location.pathname+location.search);
  }
  render();
})();
