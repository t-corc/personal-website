const $=selector=>document.querySelector(selector);
const el=(tag,cls,value)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(value!==undefined)node.textContent=value;return node;};
const formatDay=(day,options={month:'short',day:'numeric'})=>new Intl.DateTimeFormat('en-GB',{...options,timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
let data,selected;
function windowDays(){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.now());return {today,oldest:new Date(Date.parse(today+'T12:00:00Z')-6*86400000).toISOString().slice(0,10)};}
function render(){
  const {today,oldest}=windowDays();
  data.editions=data.editions.filter(b=>b.day>=oldest&&b.day<=today);
  if(!data.editions.some(b=>b.day===selected))selected=data.editions[0]?.day;
  const brief=data.editions.find(b=>b.day===selected),nav=$('#editions');nav.replaceChildren();
  for(const edition of data.editions){const button=el('button','',edition.day===today?'Today':formatDay(edition.day));button.type='button';button.append(el('span','',edition.stories.length));button.setAttribute('aria-label',`${formatDay(edition.day,{weekday:'long',month:'long',day:'numeric'})}, ${edition.stories.length} stories`);if(edition.day===selected)button.setAttribute('aria-current','date');button.addEventListener('click',()=>{selected=edition.day;render();$('#editions button[aria-current=date]')?.focus();});nav.append(button);}
  const feed=$('#feed');feed.replaceChildren();
  if(!brief){$('#status').textContent='No recent editions';feed.append(el('p','empty','The next briefing will appear here when it is published.'));return;}
  $('#status').textContent=`${formatDay(brief.day,{weekday:'long',month:'long',day:'numeric'})} · ${brief.stories.length} stories`;
  const latest=data.editions[0],notice=$('#notice');notice.hidden=latest.day===today;
  notice.textContent=`Latest edition: ${formatDay(latest.day,{month:'long',day:'numeric'})}. Today's briefing has not been published yet.`;
  const list=el('div','feed-list');
  for(const story of brief.stories){
    const article=el('article','story'),meta=el('div','meta'),source=story.sources[0];
    const avatar=el('span','avatar',source.author.slice(0,1).toUpperCase());avatar.setAttribute('aria-hidden','true');meta.append(avatar,el('span','author','@'+source.author));
    const labels=[story.kind==='debate'?'Discussion':'Update',story.catch_up?'Catch-up':null,story.presentation==='excerpt'?'Source excerpt':null].filter(Boolean);meta.append(el('span','labels',labels.join(' · ')));
    article.append(meta,el('h2','',story.title),el('p','summary',story.summary));
    if(story.sources.some(s=>s.text_may_be_truncated))article.append(el('p','source-warning','The source preview may be incomplete. Open the original post for the full context.'));
    const links=el('div','source-links');for(const source of story.sources){if(!/^\d{1,30}$/.test(source.id)||!/^\w{1,15}$/.test(source.author))continue;const a=el('a','',story.sources.length===1?'Read on X':`Read @${source.author} on X`);a.href=`https://x.com/${source.author}/status/${source.id}`;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}article.append(links);list.append(article);
  }
  if(brief.stories.length)feed.append(list);else feed.append(el('p','empty','No qualifying stories in this edition.'));
}
try{const response=await fetch('/signals/feed.json',{credentials:'omit',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Feed unavailable');data=await response.json();if(!Array.isArray(data.editions))throw Error('Invalid feed');render();}catch{data=null;$('#status').textContent='Briefing unavailable';$('#feed').replaceChildren(el('p','empty','The briefing could not be loaded. Please try this page again in a moment.'));}
// Expire old editions even if this browser tab is left open across midnight.
let renderedDay=windowDays().today;
setInterval(()=>{const today=windowDays().today;if(data&&today!==renderedDay){renderedDay=today;render();}},60000);
