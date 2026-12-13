// Templates stay outside the user's plans until a creation form is confirmed.
const journeys = [
  ['west', '川西雪山环线', '中国 · 四川', 'guide-cover-west-sichuan', [
    ['成都', '都江堰'], ['双桥沟', '四姑娘山镇'], ['丹巴', '甲居藏寨'],
    ['塔公草原', '新都桥'], ['康定', '磨西古镇'], ['海螺沟', '泸定桥'], ['雅安', '成都']]],
  ['kyoto', '京都赏樱漫游', '日本 · 京都', 'kyoto', [
    ['清水寺', '二年坂'], ['哲学之道', '平安神宫'], ['岚山竹林', '渡月桥'], ['伏见稻荷大社', '鸭川']]],
  ['dali', '大理洱海慢时光', '中国 · 云南', 'dali', [
    ['大理古城', '才村码头'], ['喜洲古镇', '海舌公园'], ['双廊古镇', '小普陀']]],
  ['iceland', '冰岛南岸自驾', '冰岛 · 南岸', 'iceland', [
    ['雷克雅未克', '哈尔格林姆教堂'], ['辛格维利尔', '黄金瀑布'], ['塞里雅兰瀑布', '斯科加瀑布'],
    ['迪霍拉里', '维克小镇'], ['斯卡夫塔山', '冰河湖'], ['维克小镇', '塞尔福斯'], ['雷克雅未克', '旧港']]],
  ['venice', '威尼斯水城漫步', '意大利 · 威尼斯', 'venice', [
    ['圣马可广场', '总督宫'], ['里亚托桥', '大运河'], ['穆拉诺岛', '布拉诺岛']]],
  ['grass', '呼伦贝尔草原之旅', '中国 · 内蒙古', 'grass', [
    ['海拉尔', '莫日格勒河'], ['额尔古纳湿地', '白桦林'], ['恩和', '室韦'], ['黑山头', '额尔古纳河'], ['呼伦湖', '满洲里']]]
].map(([id,title,place,image,days]) => ({ id,title,place,cover:'assets/'+image+'.webp',days }));

const favoritesKey = 'travel_inspiration_favorites_v1';
const favoriteIds = new Set([].concat(safeReadFavorites()));
function safeReadFavorites() {
  try { return JSON.parse(localStorage.getItem(favoritesKey) || '[]'); } catch { return []; }
}
let library = 'plans';
let galleryPage = 0;
let dayView = 'calendar';

function showWorkspace(view) {
  library = view;
  galleryPage = 0;
  renderMain();
  window.scrollTo(0,0);
}

function workspaceHeader() {
  const tabs = [['plans','luggage','我的行程'],['discover','compass','旅行灵感'],['favorites','heart','我的收藏']];
  return `<header class="mast"><div class="wide-row">
    <button class="brand" data-view="plans"><i>${icon('send',22)}</i>旅行规划</button>
    <nav aria-label="旅行导航">${tabs.map(([key,symbol,text]) =>
      `<button data-view="${key}" aria-current="${library === key ? 'page':'false'}">${icon(symbol,18)}${text}</button>`).join('')}</nav>
    <button id="dataToolsBtn" class="data-tools" title="数据工具" aria-label="数据工具">${icon('database',18)}<span>数据工具</span>${icon('chevron-down',15)}</button>
  </div></header>`;
}

function workspaceBody() {
  const mine = library === 'plans';
  const hasTrips = mine && plans.length;
  const totalDays = plans.reduce((sum,p) => sum + getTripLengthDays(p.startDate,p.endDate),0);
  const heading = hasTrips ? '我的旅行计划' : '下一站，去哪里？';
  return workspaceHeader() + (mine ? `<section class="landscape">
    <picture><source media="(max-width: 680px)" srcset="./assets/alpine-mobile.webp"><img src="./assets/alpine.webp" alt="" fetchpriority="high"></picture>
    <div class="wide-row"><h1>${heading}</h1>
    ${hasTrips ? `<p>${plans.length} 段旅程<span>·</span>${totalDays} 天行程</p>` : ''}
    <div class="trip-actions"><button class="solid" id="createBtn">${icon('plus')}新建行程</button>
    <button id="emptyImportBtn">${icon('folder-up')}导入旅行包</button></div></div>
  </section>` : '') +
  `<div class="wide-row library">
    ${hasTrips ? `<div class="section-row"><h2>我的行程 <small>${plans.length}</small></h2>
      <button id="sortBtn" ${plans.length<2?'disabled':''}>${icon('arrow-up-down',16)}按日期排序</button>
      <button id="managePlans">${icon('square-check-big',16)}管理</button></div>
      <div class="card-grid" id="cardGrid"></div>` : ''}
    <section id="inspiration"></section>
  </div>`;
}

function bindWorkspace() {
  app.querySelectorAll('[data-view]').forEach(b => b.onclick = () => showWorkspace(b.dataset.view));
  document.getElementById('dataToolsBtn').onclick = showDataToolsSheet;
  const hero = app.querySelector('.landscape');
  if (hero) {
    document.getElementById('createBtn').onclick = () => showCreateModal();
    document.getElementById('emptyImportBtn').onclick = showImportModal;
  }
  if (document.getElementById('cardGrid')) {
    document.getElementById('sortBtn').onclick = sortPlansByStartDate;
    document.getElementById('managePlans').onclick = () => enterSelectionMode();
    renderCards();
  }
  renderInspiration();
}

function renderInspiration() {
  const section = document.getElementById('inspiration');
  const home = library === 'plans';
  const saved = library === 'favorites';
  const list = saved ? journeys.filter(t => favoriteIds.has(t.id)) : home ? journeys.slice(galleryPage*3,galleryPage*3+3) : journeys;
  section.innerHTML = `<div class="section-row"><h2>${icon(saved?'heart':'compass',25)}${saved?'我的收藏':'旅行灵感'}</h2>
    ${home ? `<button id="rotateTrips">${icon('refresh-cw',16)}换一批</button>
    <button id="moreTrips">查看全部${icon('chevron-right',16)}</button>` : ''}</div>
    <div class="card-grid templates">${list.map(t => `<article class="trip-tile">
      <button class="explore" data-trip="${t.id}">
        <span class="trip-photo"><img src="${t.cover}" alt="" draggable="false"><span class="duration">${t.days.length} 天 ${t.days.length - 1} 晚</span></span>
        <span class="trip-text"><strong>${t.title}</strong><span>${icon('map-pin',15)}${t.place}</span>${icon('arrow-up-right',21)}</span>
      </button>
      <button class="save-trip" data-fav="${t.id}" aria-pressed="${favoriteIds.has(t.id)}" aria-label="收藏${t.title}" title="收藏">${icon('heart',18)}</button>
    </article>`).join('')}</div>
    ${list.length ? '' : `<div class="no-favorites">还没有收藏的路线<button id="moreTrips">浏览旅行灵感 ${icon('arrow-right',17)}</button></div>`}`;
  section.onclick = event => {
    const btn = event.target.closest('button');
    if (!btn) return;
    if (btn.id === 'rotateTrips') {
      galleryPage = (galleryPage + 1) % Math.ceil(journeys.length / 3);
      renderInspiration();
    }
    if (btn.id === 'moreTrips') showWorkspace('discover');
    if (btn.dataset.trip) previewJourney(journeys.find(t => t.id === btn.dataset.trip));
    const id = btn.dataset.fav;
    if (!id) return;
    if (favoriteIds.has(id)) favoriteIds.delete(id);
    else favoriteIds.add(id);
    localStorage.setItem(favoritesKey, JSON.stringify([...favoriteIds]));
    if (saved) renderInspiration();
    else btn.setAttribute('aria-pressed', String(favoriteIds.has(id)));
  };
}

function previewJourney(trip) {
  const { modal, close } = mountModal(`<div id="modal" class="modal-overlay"><div class="modal trip-preview" role="dialog" aria-modal="true" aria-label="${trip.title}">
    <div class="modal-body">
      <img src="${trip.cover}" alt=""><h3>${trip.title}</h3><p>${trip.place} · ${trip.days.length} 天</p>
      ${trip.days.map((pair,i)=>`<div class="preview-stop"><b>D${i+1}</b>${pair.join(' → ')}</div>`).join('')}
    </div><div class="modal-footer"><button class="btn" id="useTrip">使用此路线</button><button class="btn secondary" id="closeTrip">取消</button></div>
  </div></div>`);
  modal.querySelector('#closeTrip').onclick = close;
  modal.onclick = e => { if (e.target === modal) close(); };
  modal.querySelector('#useTrip').onclick = () => {
    close();
    window.setTimeout(() => showCreateModal(trip), 190);
  };
}

function fillTemplate(plan, trip) {
  Object.values(plan.days).forEach((day,index) => {
    day.activities = (trip.days[index] || []).map((title,i) => ({
      id:generateId(), tagId:'sight', title, location:title,
      startTime:i?'14:00':'09:00', endTime:i?'16:00':'11:00'
    }));
  });
}

function fallbackCover(plan) {
  const firstDay = plan?.days?.[plan.startDate]?.activities || [];
  const template = journeys.find(t => t.title === plan?.title ||
    t.days[0].every((title,i) => firstDay[i]?.title === title));
  return template?.cover || 'assets/alpine.webp';
}

function planCover(plan) {
  const activities = Object.values(plan.days).flatMap(day => day.activities);
  const cover = activities.find(a => a.guide?.coverImage)?.guide.coverImage;
  return getGuideImageUrl(cover, fallbackCover(plan));
}

function planTile(plan,index) {
  const days = Object.values(plan.days);
  const count = days.filter(day => day.activities.length).length;
  const selected = selectedPlanIds.has(plan.id);
  const today = getTodayDateString();
  const state = plan.startDate > today ? '即将出发' : plan.endDate < today ? '已结束' : '进行中';
  const action = selectionMode
    ? `<button class="plan-card-action plan-select-toggle${selected?' selected':''}" aria-label="选择行程" aria-pressed="${selected}"></button>`
    : `<button class="plan-card-action plan-handle" aria-label="拖拽排序" title="拖拽排序">${icon('grip-vertical',18)}</button>
       <button class="plan-card-action plan-card-export" aria-label="分享 ${escapeHtml(plan.title)}" title="分享">${icon('share',18)}</button>`;
  return `<article class="plan-card${selectionMode?' selectable':''}${selected?' selected':''}" data-id="${plan.id}" data-index="${index}">
    <div class="trip-photo"><img alt="" src="${escapeHtml(planCover(plan))}" draggable="false" loading="lazy"><span class="duration">${state} · ${days.length} 天</span></div>
    <div class="tile-tools">${action}</div>
    <div class="trip-text"><button class="open-trip">${escapeHtml(plan.title)}</button>
    <span>${icon('calendar-days',15)}${plan.startDate} 至 ${plan.endDate}</span>
    ${renderPlanRoutePreview(plan)}
    <div class="progress-line"><progress value="${count}" max="${days.length}"></progress>已规划 ${count}/${days.length} 天</div></div>
  </article>`;
}

function daySwitch() {
  return `<div class="view-switch" role="group" aria-label="每日视图">
    <button data-pane="calendar">${icon('calendar-days',17)}日历</button>
    <button data-pane="route">${icon('route',17)}路线与时间轴</button>
  </div>`;
}

function setDayView(view) {
  dayView = view;
  app.dataset.pane = view;
  app.querySelectorAll('[data-pane]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.pane === view)));
  if (!openDay) return;
  if (view === 'calendar') refreshDayTimeline(openDay, {alignFirstActivity:true});
  else refreshDayRoutePanel(openDay);
}
