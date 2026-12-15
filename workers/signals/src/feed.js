const DAY=86400000;
export const madridDay=(now=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export function windowDays(now=Date.now()) {
  const today=madridDay(now);
  return {today,oldest:new Date(Date.parse(today+'T12:00:00Z')-6*DAY).toISOString().slice(0,10)};
}
function text(v,max){if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('Invalid text');return v.trim();}
function date(v){if(typeof v!=='string'||!Number.isFinite(Date.parse(v)))throw Error('Invalid timestamp');return new Date(v).toISOString();}
// Deliberate allowlist. Preferences, conversations, run metadata and votes never cross this boundary.
export function publicEdition(b) {
  const day=text(b.day,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||new Date(day+'T12:00:00Z').toISOString().slice(0,10)!==day)throw Error('Invalid day');
  if(!Array.isArray(b.stories)||b.stories.length>200)throw Error('Invalid stories');
  return {day,published_at:date(b.published_at),...(b.executive_summary?{executive_summary:text(b.executive_summary,1800)}:{}),...(b.discussion_note?{discussion_note:text(b.discussion_note,700)}:{}),stories:b.stories.map(s=>{
    if(!Array.isArray(s.sources)||!s.sources.length||s.sources.length>8)throw Error('Invalid sources');
    return {...(s.discussion?{discussion:publicDiscussion(s.discussion,s.sources)}:{}),title:text(s.title,300),summary:text(s.summary,5000),kind:s.kind==='debate'?'debate':'update',presentation:s.presentation==='excerpt'?'excerpt':'summary',catch_up:s.catch_up===true,sources:s.sources.map(p=>{
      const id=text(p.id,30),author=text(p.author,15);
      if(!/^\d{1,30}$/.test(id)||!/^\w{1,15}$/.test(author))throw Error('Invalid source');
      return {id,author,url:`https://x.com/${author}/status/${id}`,published_at:date(p.published_at),text_may_be_truncated:p.text_may_be_truncated===true};
    })};
  })};
}
export function publicSnapshot(editions,now=Date.now()) {
  const {today,oldest}=windowDays(now);
  if(!Array.isArray(editions)||editions.length>30)throw Error('Invalid editions');
  const filtered=editions.filter(b=>b.day>=oldest&&b.day<=today).map(publicEdition);
  if(new Set(filtered.map(b=>b.day)).size!==filtered.length)throw Error('Duplicate edition');
  if(filtered.some(b=>Date.parse(b.published_at)>now+300000))throw Error('Future publication');
  return {version:1,timezone:'Europe/Madrid',window_start:oldest,window_end:today,editions:filtered.sort((a,b)=>b.day.localeCompare(a.day))};
}

function publicDiscussion(d,sources) {
  if(!Array.isArray(d.perspectives)||d.perspectives.length<2||d.perspectives.length>6)throw Error('Invalid discussion');
  const perspectives=d.perspectives.map(p=>{
    const source=sources.find(s=>s.id===p.source_id);
    if(!source)throw Error('Invalid perspective source');
    return {source_id:source.id,position:text(p.position,700)};
  });
  if(new Set(perspectives.map(p=>sources.find(s=>s.id===p.source_id).author.toLowerCase())).size<2)throw Error('Invalid discussion authors');
  return {question:text(d.question,240),perspectives,why_it_matters:text(d.why_it_matters,700),open_question:text(d.open_question,500)};
}
