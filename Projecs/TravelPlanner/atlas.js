// Both scales use itinerary order. The illustrated terrain carries no coordinates.
function atlasSymbol(activity) {
  if (isTransportActivity(activity)) {
    return {drive:'car', taxi:'car', flight:'plane', transit:'bus', rail:'train-front', ferry:'ship', walk:'footprints'}[activity.transportMode] || 'route';
  }
  return {sight:'camera', eat:'utensils', stay:'bed-double', shop:'shopping-bag'}[activity.tagId] || 'map-pin';
}

function atlasDuration(minutes) {
  const h = Math.floor(minutes/60), m = minutes % 60;
  return [h && h+'小时',m && m+'分'].filter(Boolean).join('');
}

function atlasStats(route) {
  const duration = atlasDuration(getRouteTravelDurationMinutes(route));
  return [formatRouteStopCount(route),duration && '在途 '+duration].filter(Boolean).join(' · ');
}

function atlasDayPoints(route, dayData) {
  return route.stops.map((stop,i) => {
    const sight = stop.stayRefs.find(ref=>dayData.activities[ref.activityIndex]?.tagId==='sight');
    const index = sight?.activityIndex ?? getRouteStopPrimaryActivityIndex(stop);
    const activity = dayData.activities[index];
    const arrival = stop.incomingRefs.find(ref => ref.kind === 'transport-end');
    const leg = dayData.activities[arrival?.activityIndex];
    const travel = leg?.transportMode && getTransportMeta(leg.transportMode).name;
    const start=sight ? activity.startTime : stop.startTime;
    const end=sight ? activity.endTime : stop.endTime;
    const arrivalLabel=travel && (start!==stop.startTime ? stop.startTime+' ' : '')+travel+'抵达';
    return {
      number:i+1, name:sight ? activityName(activity).split(/[（(]/)[0] || stop.location : stop.location, stamp:start, index,
      sight:sight?.activityIndex, minutes:leg && getActivityDurationMinutes(leg),
      refs:[...stop.incomingRefs,...stop.stayRefs,...stop.outgoingRefs].map(ref=>ref.activityIndex),
      title:stop.location,
      sub:[arrivalLabel, start + (end!==start?' – '+end:'') + (sight?' 游览':''),
        !sight && activity && !isTransportActivity(activity) && activity.title!==stop.location && activityName(activity)].filter(Boolean).join(' · '),
      mode:travel ? atlasSymbol(leg) : null
    };
  });
}

function atlasPlanPoints(plan,route) {
  const dates = new Map(getDaysArray(plan.startDate,plan.endDate).map((date,i)=>[date,i+1]));
  return route.dayRoutes.map(day => {
    const via = day.stops.find(stop=>stop.tagId==='sight' && stop.location!==day.end);
    const places = [day.start,via?.location,day.end].filter(Boolean).filter((name,i,all)=>name!==all[i-1]);
    const modes = getRouteTransportSummary(day.stops).map(item=>item.name);
    return {
      number:'D'+dates.get(day.date), name:via?.location || day.end, stamp:formatRouteDate(day.date),
      title:places.join(' → '), sub:[atlasStats(day),...new Set(modes)].join(' · '),date:day.date
    };
  });
}

function renderAtlas(points, whole,dayData) {
  // Anchors and their links share fractional tracks, even after rotation.
  const pins=points.map((point,i)=>{
    const high=i%2===1;
    const mode=points[i+1]?.mode;
    const y=p=>p.sight!=null?22:p.mode==='footprints'?70:52;
    const start=whole?(high?2:98):y(point);
    const end=whole?100-start:y(points[i+1]||point);
    const bend=whole?0:mode==='plane'?-58:mode==='train-front'?0:(i%2?-18:23);
    const path=`M0 ${start} C40 ${start+bend} 60 ${end+bend} 100 ${end}`;
    const midpoint=(start+end)/2+.75*bend;
    return `<div class="atlas-step ${high?'north':'south'}" style="--level:${start}%;--mid:${midpoint}%">
      ${i+1===points.length?'':`<div class="atlas-leg">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="${path}" stroke="white" stroke-width="9"/>
          <path d="${path}" stroke="#006b65" stroke-width="${whole?5:3}" ${!whole&&(!mode||mode==='footprints')?'stroke-dasharray="3 6"':''}/>
        </svg>
        ${mode?`<i>${icon(mode,16)}<small>${atlasDuration(points[i+1].minutes)}</small></i>`:''}
      </div>`}
      <button class="atlas-pin" data-point="${i}" aria-pressed="false" aria-label="${escapeHtml(point.number+' · '+point.title+' '+point.stamp)}">
        <b>${point.sight!=null?icon('camera',17):point.number}</b><span><strong>${escapeHtml(point.name)}</strong><time>${escapeHtml(point.stamp)}</time></span>
      </button>
    </div>`;
  }).join('');
  return `<section class="atlas" aria-label="${whole?'全程':'当天'}路线示意图">
    ${whole?'':renderDayScene(dayData)}
    <div class="atlas-window"><div class="atlas-track" style="--count:${points.length}">${pins}</div></div>
    <div class="atlas-readout">
      <button data-step="-1" aria-label="上一${whole?'天':'站'}">${icon('chevron-left')}</button>
      <div aria-live="polite"><strong></strong><small></small></div>
      <button data-step="1" aria-label="下一${whole?'天':'站'}">${icon('chevron-right')}</button>
    </div>
    ${whole?'<button class="atlas-open">查看当天路线 '+icon('arrow-right',16)+'</button>':''}
  </section>`;
}

function transportPanorama(mode) {
  return ['flight','drive','rail'].includes(mode) ? 'assets/'+mode+'.webp' : '';
}

function renderDayScene(dayData) {
  const hasSights=dayData.activities.some(a=>a.tagId==='sight');
  const legs=dayData.activities.filter(isTransportActivity).sort((a,b)=>getActivityDurationMinutes(b)-getActivityDurationMinutes(a));
  const mode=legs[0]?.transportMode;
  const fallback=transportPanorama(mode) || fallbackCover(getPlan(currentPlanId));
  return `<div class="day-scene" data-mode="${escapeHtml(mode || 'stay')}">
    <img draggable="false" src="${escapeHtml(fallback)}" alt="">
    <div class="scene-copy"><small></small><strong></strong></div>
    ${hasSights?`<button type="button" class="scene-guide">${icon('book-open',16)} 攻略</button>`:''}
  </div>`;
}

function sceneSelector(atlas,dayData,date,points) {
  const scene=atlas.querySelector('.day-scene');
  const guide=scene.querySelector('button');
  const sights=getDaySightGuideItems(dayData);
  const mode=scene.dataset.mode;
  const routeName=points[0].name===points.at(-1).name ? points[0].name : points[0].name+' → '+points.at(-1).name;
  const day='DAY '+String(getTripLengthDays(getPlan(currentPlanId).startDate,date)).padStart(2,'0');
  scene.querySelector('small').textContent=day+'   /   '+(mode==='stay'?'今日行程':getTransportMeta(mode).name);
  scene.querySelector('strong').textContent=routeName;
  if(!sights.length) return ()=>{};
  let last;
  return (point,index)=>{
    const entry=sights.find(s=>s.activityIndex===index) || sights.find(s=>s.activityIndex===point.sight)
      || sights.find(s=>s.activity.startTime>=point.stamp) || sights.at(-1);
    if(last===entry) return;
    last=entry;
    const a=entry.activity;
    const url=getGuideImageUrl(a.guide?.coverImage || a.guide?.images?.[0]);
    scene.querySelector('.scene-image')?.remove();
    if(url) {
      const img=new Image();
      img.className='scene-image';
      img.alt='';
      img.draggable=false;
      img.onerror=()=>img.remove();
      img.src=url;
      scene.firstElementChild.after(img);
    }
    scene.querySelector('small').textContent=day+'   /   '+a.startTime+' – '+a.endTime;
    scene.querySelector('strong').textContent=activityName(a).split(/[（(]/)[0] || entry.title;
    guide.onclick=()=>openSpotGuidePage(date,entry.activityIndex);
  };
}

function bindAtlas(atlas,points,onSelect) {
  const strip=atlas.querySelector('.atlas-window');
  const pins=[...strip.querySelectorAll('.atlas-pin')];
  const [prev,next]=atlas.querySelectorAll('[data-step]');
  const summary=atlas.querySelector('.atlas-readout');
  const open=atlas.querySelector('.atlas-open');
  let active=0;
  function select(i, animate=true, activity=null) {
    const point=points[i];
    if(!point) return;
    pins[active].setAttribute('aria-pressed','false');
    active=i;
    pins[i].setAttribute('aria-pressed','true');
    prev.disabled=i===0;
    next.disabled=i===points.length-1;
    summary.querySelector('strong').textContent=point.title;
    summary.querySelector('small').textContent=point.sub;
    if (open) open.dataset.date=point.date;
    stopHorizontalInertia(strip);
    const smooth=animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    centerScrollableElement(strip,pins[i],smooth?'smooth':'instant');
    onSelect?.(point,activity,animate);
  }
  attachStripDragScroll(strip,strip);
  strip.onclick=e=>{
    const pin=e.target.closest('.atlas-pin');
    if(pin && Number(strip.dataset.suppressClickUntil||0)<Date.now()) select(Number(pin.dataset.point));
  };
  prev.onclick=()=>select(active-1);
  next.onclick=()=>select(active+1);
  return select;
}

function renderPlanRoutePanel(plan) {
  const route=buildPlanRoute(plan);
  if(!route.stops.length) return '';
  return `<div class="atlas-plan">
    <button data-plan-route-toggle aria-expanded="${!planRouteCollapsed}">
      ${icon('map',21)}<strong>全程路线</strong><small>${atlasStats(route)}</small>${icon('chevron-down',18)}
    </button>
    ${planRouteCollapsed?'':renderAtlas(atlasPlanPoints(plan,route),true)}
  </div>`;
}

function attachPlanRoutePanelInteractions(container) {
  const toggle=container.querySelector('[data-plan-route-toggle]');
  if(!toggle) return;
  toggle.onclick=()=>{
    planRouteCollapsed=!planRouteCollapsed;
    saveUiState({view:'detail',planId:currentPlanId,openDay,planRouteCollapsed});
    refreshPlanSummary();
  };
  const atlas=container.querySelector('.atlas');
  if(!atlas) return;
  const plan=getPlan(currentPlanId);
  const points=atlasPlanPoints(plan,buildPlanRoute(plan));
  const select=bindAtlas(atlas,points);
  atlas.setDate=date=>select(Math.max(0,points.findIndex(p=>p.date===date)),false);
  atlas.setDate(openDay);
  const open=atlas.querySelector('.atlas-open');
  open.onclick=()=>{
    const date=open.dataset.date;
    const slider=document.getElementById('daySlider');
    toggleDay(date);
    centerDayToggle(slider,slider.querySelector(`[data-date="${date}"]`),false);
    if(dayView!=='route') setDayView('route');
    toggle.click();
    document.querySelector('.day-slider-wrapper').scrollIntoView({block:'start'});
  };
}

function atlasSchedule(dayData) {
  const {segments}=buildDayTimelineSegments(dayData);
  return segments.map(({activityIndex:i,title,isTransport})=>{
    const a=dayData.activities[i];
    const meta=isTransport?getTransportMeta(a.transportMode):getActivityTagMeta(dayData,a);
    const guide=a.tagId==='sight';
    const name=isTransport ? a.startLocation+' → '+a.endLocation : title;
    const place=!isTransport && a.location!==title ? a.location : '';
    const text=[place,isTransport && !title.includes(name) && title,a.description].filter(Boolean).join('\n');
    return `<li data-schedule="${i}">
      <button class="atlas-event" aria-pressed="false">
        <time>${escapeHtml(a.startTime)}<small>${escapeHtml(a.endTime)}</small></time>
        <i>${icon(atlasSymbol(a),17)}</i>
        <span><small>${escapeHtml(meta.name)} · ${atlasDuration(getActivityDurationMinutes(a))}</small>
          <strong>${escapeHtml(isTransport && title.includes(name) ? title : name || title)}</strong>${text?`<span>${escapeHtml(text)}</span>`:''}
        </span>
      </button>
      <div>${guide?`<button data-guide title="景点攻略" aria-label="景点攻略">${icon('book-open',18)}攻略</button>`:''}
        <button data-edit title="编辑活动" aria-label="编辑活动">${icon('pencil',17)}</button></div>
    </li>`;
  }).join('');
}

function renderDayRoutePanel(date,dayData) {
  const route=buildDayRoute(date,dayData);
  const points=atlasDayPoints(route,dayData);
  const timeline=renderDayTimelineSvg(dayData,date);
  return `<div class="atlas-day">
    <div class="atlas-main">
      <div class="atlas-heading"><strong>${icon('route',19)} 当天路线</strong><small>${atlasStats(route)}</small></div>
      ${points.length?renderAtlas(points,false,dayData):'<div class="atlas-empty">当天暂无地点</div>'}
      ${renderDayNotices(dayData)}
      ${timeline}
    </div>
    <div class="atlas-agenda">
      <div class="atlas-heading"><strong>沿途安排</strong><button data-add>${icon('plus',16)} 添加活动</button></div>
      <ol>${atlasSchedule(dayData)}</ol>
    </div>
  </div>`;
}

function bindDayAtlas(panel,date) {
  const dayData=getPlan(currentPlanId).days[date];
  bindDayNotices(panel,date);
  const atlas=panel.querySelector('.atlas');
  const items=[...panel.querySelectorAll('[data-schedule]')];
  const lines=[...panel.querySelectorAll('.route-timeline-segment')];
  const points=atlas?atlasDayPoints(buildDayRoute(date,dayData),dayData):[];
  function highlight(index,focus) {
    const a=dayData.activities[index];
    const current=panel.querySelector('.rail-current');
    if(a && current) {
      current.querySelector('span').textContent=a.startTime+' – '+a.endTime+'   '+getActivityDisplayTitle(a);
      current.onclick=()=>editActivity(date,index);
    }
    for(const item of items) item.querySelector('.atlas-event').setAttribute('aria-pressed',String(Number(item.dataset.schedule)===index));
    for(const line of lines) line.classList.toggle('activity-active',Number(line.dataset.activityIndex)===index);
    if(focus && index!=null) focusRouteTimelineActivity(panel,index);
  }
  let select;
  if(!atlas && lines.length) highlight(Number(lines[0].dataset.activityIndex),false);
  if(atlas) {
    const updateScene=sceneSelector(atlas,dayData,date,points);
    select=bindAtlas(atlas,points,(point,index,focus)=>{
      updateScene(point,index);
      highlight(index??point.index,focus);
      const activity=dayData.activities[index];
      if(activity && index!==point.index) {
        atlas.querySelector('.atlas-readout small').textContent=activity.startTime+' – '+activity.endTime+' · '+getActivityDisplayTitle(activity);
      }
    });
    atlas.restorePoint=(pos,index)=>{
      const i=Number(index);
      const p=points[Number(pos)]?.refs.includes(i)?Number(pos):points.findIndex(point=>point.refs.includes(i));
      select(Math.max(0,p),false,p<0?null:i);
    };
    select(0,false);
  }
  function show(index) {
    const i=points.findIndex(p=>p.index===index);
    const stop=i>=0?i:points.findIndex(p=>p.refs.includes(index));
    if(stop>=0) select(stop,true,index);
    else highlight(index,true);
  }
  for(const item of items) {
    const index=Number(item.dataset.schedule);
    item.querySelector('.atlas-event').onclick=()=>show(index);
    item.querySelector('[data-edit]').onclick=()=>editActivity(date,index);
    const guide=item.querySelector('[data-guide]');
    if(guide) guide.onclick=()=>openSpotGuidePage(date,index);
  }
  const add=panel.querySelector('[data-add]');
  if(add) add.onclick=()=>openActivityModal(date);
  for(const line of lines) {
    line.onclick=()=>{
      if(Number(panel.dataset.suppressClickUntil||0)<Date.now()) show(Number(line.dataset.activityIndex));
    };
    line.onkeydown=e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();show(Number(line.dataset.activityIndex))}
    };
  }
}

const atlasZoomSteps=[1,1.5,2,2.5,3,4,6];
const laneHeight=52;
const scaleHeight=38;

function buildDayTimelineSegments(dayData) {
  const segments=[];
  const tracks=[[],[]];
  const activities=dayData.activities.map((a,activityIndex)=>({...a,activityIndex}));
  for(const a of sortActivitiesByTime(activities)) {
    if(isUndecidedActivity(a) || isDayNotice(a,dayData)) continue;
    const startMin=timeToMin(a.startTime),endMin=timeToMin(a.endTime);
    const isTransport=isTransportActivity(a);
    const lanes=tracks[isTransport?0:1];
    let lane=lanes.findIndex(end=>end<=startMin);
    if(lane<0) lane=lanes.length;
    lanes[lane]=endMin;
    segments.push({activityIndex:a.activityIndex,startMin,endMin,isTransport,lane,title:getActivityDisplayTitle(a)});
  }
  // Collisions get their own row without changing the stored activity order.
  for(const segment of segments) if(!segment.isTransport) segment.lane+=tracks[0].length;
  return {segments,labels:tracks.flatMap((rows,i)=>rows.map((_,lane)=>lane?'并行':i?'停留':'在途'))};
}

function renderDayTimelineSvg(dayData,date) {
  const {segments,labels}=buildDayTimelineSegments(dayData);
  if(!segments.length) return '';
  const zoom=dayTimelineZoom.get(date)||getDefaultRouteTimelineZoom();
  const hour=40*zoom;
  const pad=24;
  const width=24*hour+pad*2;
  const height=scaleHeight+labels.length*laneHeight+5;
  const ticks=Array.from({length:49},(_,i)=>{
    const x=pad+i*hour/2;
    const full=i%2===0;
    const show=full && (hour>=60 || i%4===0);
    return `<path d="M${x} 28V${height}" stroke="${full?'#d5e4e4':'#eaf1f0'}" stroke-dasharray="${full?'none':'3 4'}"/>
      ${show?`<text x="${x}" y="21" text-anchor="middle" fill="#516d75" font-size="12">${minToTime(i*30)}</text>`:''}`;
  });
  const bars=segments.map(s=>{
    const a=dayData.activities[s.activityIndex];
    const x=pad+hour*s.startMin/60;
    const span=Math.max(3,hour*(s.endMin-s.startMin)/60);
    const y=scaleHeight+laneHeight*(s.lane+.5);
    const tag=s.isTransport?'transport':a.tagId;
    const meta=s.isTransport?getTransportMeta(a.transportMode):getActivityTagMeta(dayData,a);
    const title=s.title.replace(/^[^\p{L}\p{N}]+/u,'').split(/[（(：:]/)[0].trim();
    const caption=(s.isTransport?[meta.name]:[title,a.location,meta.name])
      .find(text=>text && Array.from(text).length*13+24<=span) || meta.name;
    const show=Array.from(caption).length*13+24<=span;
    const withSymbol=show && Array.from(caption).length*13+46<=span;
    return `<g class="route-timeline-segment" data-track="${escapeHtml(tag)}" data-activity-index="${s.activityIndex}" data-center-x="${x+span/2}" tabindex="0" role="button" aria-label="${escapeHtml(s.title+' '+a.startTime+' – '+a.endTime)}">
      <rect class="rail-hit" x="${x}" y="${y-23}" width="${span}" height="46" fill="transparent"/>
      <rect class="rail-band" x="${x+1}" y="${y-17}" width="${span-2}" height="34" rx="7"/>
      <g class="rail-title" transform="translate(${x+span/2} ${y})">
        ${withSymbol || (!show && span>=19)?`<g transform="translate(${withSymbol?-Array.from(caption).length*6.5-11:-8} -8)">${icon(atlasSymbol(a),16)}</g>`:''}
        ${show?`<text x="${withSymbol?10:0}" y="1" dominant-baseline="middle" text-anchor="middle" font-size="13" font-weight="600" fill="currentColor">${escapeHtml(caption)}</text>`:''}
      </g>
      <circle class="route-timeline-endpoint start" cx="${x}" cy="${y-10}" r="5"/>
      <circle class="route-timeline-endpoint end" cx="${x+span}" cy="${y+10}" r="5"/>
    </g>`;
  });
  return `<div class="route-timeline-header">
    <strong>${icon('clock-3',18)} 时间轴</strong>
    <div class="route-zoom-controls">
      <button class="route-zoom-btn" data-zoom-action="out" aria-label="缩小" ${zoom<=atlasZoomSteps[0]?'disabled':''}>${icon('minus',17)}</button>
      <span class="route-zoom-level">${zoom}×</span>
      <button class="route-zoom-btn" data-zoom-action="in" aria-label="放大" ${zoom>=atlasZoomSteps.at(-1)?'disabled':''}>${icon('plus',17)}</button>
    </div>
  </div>
  <div class="rail-box">
    <div class="rail-key" style="padding-top:${scaleHeight}px">${labels.map(name=>`<span style="height:${laneHeight}px">${name}</span>`).join('')}</div>
    <div class="route-timeline-scroll"><div class="route-timeline-stage">
      <svg class="route-timeline-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" data-left-pad="${pad}" data-right-pad="${pad}" role="group" aria-label="当天活动时间轴">
      ${ticks.join('')}${bars.join('')}</svg>
    </div></div>
    <button class="rail-current" data-current><span></span>${icon('pencil',16)}</button>
  </div>`;
}

function updateRouteTimelineSegmentPreview(segment,start,end) {
  const svg=segment.closest('svg');
  const {leftPad,rightPad}=getRouteTimelineSvgPadding(svg);
  const unit=(svg.viewBox.baseVal.width-leftPad-rightPad)/1440;
  const x=leftPad+start*unit;
  const span=Math.max(3,(end-start)*unit);
  const band=segment.querySelector('.rail-band');
  band.setAttribute('x',x+1);
  band.setAttribute('width',span-2);
  segment.querySelector('.start').setAttribute('cx',x);
  segment.querySelector('.end').setAttribute('cx',x+span);
}
