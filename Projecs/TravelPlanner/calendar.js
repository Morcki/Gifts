function activityName(activity) {
  const title=getActivityDisplayTitle(activity);
  return title.replace(/^(?:\p{Extended_Pictographic}[\uFE0F\u200D\p{Emoji_Modifier}\p{Extended_Pictographic}]*\s*)+/u,'') || title;
}

function calendarColor(tag) {
  const palette={sight:'#008575',transport:'#2774ca',eat:'#cf5933',shop:'#bd467e',stay:'#715cc2',undecided:'#657a86'};
  const original=defaultTags.find(t=>t.id===tag.id);
  return original && original.color===tag.color ? palette[tag.id] || tag.color : tag.color;
}

function isDayNotice(a,day) {
  const tag=day.tags?.find(t=>t.id===a.tagId);
  return tag?.deletable && /提醒|注意|须知/.test(tag.name) && getActivityDurationMinutes(a)>=480;
}

function renderDayNotices(day) {
  const notices=day.activities.map((a,i)=>({a,i})).filter(({a})=>isDayNotice(a,day));
  return notices.map(({a,i})=>`<button class="day-notice" data-notice="${i}">
    ${icon('bookmark',16)} <strong>${escapeHtml(activityName(a))}</strong>
    <time>${escapeHtml(getCompactActivityTimeLabel(a))}</time>${icon('chevron-right',16)}
  </button>`).join('');
}

function bindDayNotices(root,date) {
  root.querySelectorAll('[data-notice]').forEach(btn=>btn.onclick=()=>editActivity(date,Number(btn.dataset.notice)));
}

function calendarEventContent(activity,tag,detail) {
  const transport=isTransportActivity(activity);
  const title=activityName(activity);
  const path=transport?[activity.startLocation,activity.endLocation].filter(Boolean).join(' → '):'';
  const meta=transport ? getTransportMeta(activity.transportMode).name : tag.name;
  const text=transport && path && !title.includes(path) ? path : title;
  const place=transport ? (text!==title?title:'') : activity.location;
  const notes=[place && !text.includes(place) && place.replace(path,'').trim(),activity.description].filter(Boolean).join('\n');
  const image=activity.tagId==='sight' && getGuideImageUrl(activity.guide?.coverImage);
  const panorama=transport && transportPanorama(activity.transportMode);
  return `<div class="activity-content">
    <div class="cal-copy">
      <div class="cal-title">${icon(atlasSymbol(activity),16)}<strong class="activity-title">${escapeHtml(text)}</strong></div>
      <div class="cal-info"><time class="activity-time">${escapeHtml(getCompactActivityTimeLabel(activity))}</time>
        <span class="cal-duration">${atlasDuration(getActivityDurationMinutes(activity))}</span>
        <span class="cal-kind">${escapeHtml(meta)}</span>
      </div>
      ${detail && notes?`<div class="activity-note">${escapeHtml(notes)}</div>`:''}
    </div>
    ${panorama?`<img class="cal-panorama" src="${panorama}" alt="" draggable="false" loading="lazy">`:''}
    ${transport?`<div class="cal-leg"><span>出发</span><i>${icon(atlasSymbol(activity),16)}</i><span>抵达</span></div>`:''}
    ${activity.tagId==='sight'?`<button class="activity-guide-link" aria-label="打开景点攻略" title="景点攻略">
      ${image?`<img loading="lazy" decoding="async" draggable="false" alt="" src="${escapeHtml(image)}">`:''}
      <span>${icon('book-open',14)} 攻略</span>
    </button>`:''}
  </div>
  <div class="drag-handle drag-top"></div><div class="drag-handle drag-bottom"></div><div class="drag-handle drag-body"></div>`;
}

function buildCalendarStrip() {
  const strip=document.createElement('div');
  strip.className='cal-strip';
  strip.innerHTML=`<div class="cal-bands"></div><div class="cal-window"></div>
    <div class="cal-hours">${[0,6,12,18,24].map(h=>`<span>${String(h).padStart(2,'0')}</span>`).join('')}</div>
    <input type="range" min="0" max="1440" step="15" aria-label="日历定位时间">`;
  const input=strip.querySelector('input');
  input.oninput=()=>{
    const wrap=strip.nextElementSibling;
    const timeline=wrap.querySelector('.timeline');
    wrap.scrollTop=timelineMinutesToOffset(timeline,input.valueAsNumber)-wrap.clientHeight/2;
  };
  return strip;
}

function refreshCalendarStrip(timeline,day,layout,acts,date) {
  const wrap=timeline.parentElement;
  const strip=wrap.previousElementSibling;
  const section=wrap.parentElement;
  section.querySelector('.calendar-display-title span').textContent=acts.length+' 项活动';
  const notices=section.querySelector('.cal-notices');
  notices.innerHTML=renderDayNotices(day);
  bindDayNotices(notices,date);
  section.querySelector('.cal-filter').classList.toggle('has-filter',!!day.hiddenTags?.length);
  strip.hidden=!acts.length;
  strip.querySelector('.cal-bands').innerHTML=acts.map((a,i)=>{
    const {col,total,span}=layout[i]||{col:0,total:1,span:1};
    const color=toAlphaColor(calendarColor(getActivityTagMeta(day,a)),day.hiddenTags?.includes(a.tagId) ? .2 : 1);
    return `<i style="left:${timeToMin(a.startTime)/14.4}%;width:${getActivityDurationMinutes(a)/14.4}%;top:${col/total*100}%;height:${span/total*100}%;background:${color}"></i>`;
  }).join('');
  const viewport=strip.querySelector('.cal-window');
  const range=strip.querySelector('input');
  wrap.onscroll=()=>{
    const start=timelineOffsetToMinutes(timeline,wrap.scrollTop);
    const end=timelineOffsetToMinutes(timeline,wrap.scrollTop+wrap.clientHeight);
    viewport.style.left=start/14.4+'%';
    viewport.style.width=(end-start)/14.4+'%';
    if(!range.matches(':active')) range.value=(start+end)/2;
    range.setAttribute('aria-valuetext',minToTime(start)+' 至 '+minToTime(end));
  };
  wrap.onscroll();
}
