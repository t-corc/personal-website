const $ = selector => document.querySelector(selector);
const el = (tag, cls, value) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value !== undefined) node.textContent = value;
  return node;
};
const formatDay = (day, options = { weekday: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));

let data, selected, filter = 'all';
const expandedStories = new Set();
const openedEditions = new Set();

function windowDays() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now());
  return { today, oldest: new Date(Date.parse(today + 'T12:00:00Z') - 6 * 86400000).toISOString().slice(0, 10) };
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'action-icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', name === 'external' ? 'M14 4h6v6M20 4l-9 9M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5' : 'm7 10 5 5 5-5');
  svg.append(path);
  return svg;
}

function validSource(source) {
  return source && typeof source.id === 'string' && typeof source.author === 'string'
    && /^\d{1,30}$/.test(source.id) && /^\w{1,15}$/.test(source.author);
}

function prepareFeed(payload) {
  if (!Array.isArray(payload?.editions)) throw Error('Invalid feed');
  return {
    editions: payload.editions.filter(edition => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(edition?.day) || !Array.isArray(edition.stories)) return false;
      const date = new Date(edition.day + 'T12:00:00Z');
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === edition.day;
    }).map(edition => ({
      ...edition,
      stories: edition.stories.filter(story => typeof story?.title === 'string' && typeof story.summary === 'string' && Array.isArray(story.sources))
        .map(story => ({ ...story, sources: story.sources.filter(validSource) }))
        .filter(story => story.sources.length),
    })).sort((a, b) => b.day.localeCompare(a.day)),
  };
}

const node=(tag,text,cls)=>el(tag,cls,text);

function renderExecutive(edition) {
  const root=document.querySelector('#executive-summary');root.replaceChildren();root.hidden=!edition;
  if(!edition)return;
  root.append(node('h2','Executive summary'));
  const summary=edition.executive_summary;
  if(summary)root.append(node('p',summary));
  else {
    root.append(node('p',edition.stories.length?'The main points from this edition:':'No qualifying stories were captured for this edition.'));
    const list=node('ul');
    edition.stories.slice(0,3).forEach(s=>list.append(node('li',s.summary.match(/^.*?[.!?](?:\s|$)/s)?.[0]?.trim()||s.title)));
    if(edition.stories.length)root.append(list);
  }
  if(edition.discussion_note)root.append(node('p',edition.discussion_note,'discussion-note'));
}
function discussionDetails(story) {
  const d=story.discussion;if(!d)return null;
  const root=node('section',null,'discussion-detail');root.setAttribute('aria-label','Discussion perspectives');
  root.append(node('h3',d.question));
  for(const p of d.perspectives||[]) {
    const source=story.sources.find(s=>s.id===p.source_id);if(!source)continue;
    const block=node('div',null,'perspective');
    const link=node('a','@'+source.author);link.href=`https://x.com/${source.author}/status/${source.id}`;link.target='_blank';link.rel='noopener noreferrer';
    block.append(link,node('p',p.position));root.append(block);
  }
  root.append(node('h3','Why it matters'),node('p',d.why_it_matters),node('h3','Still open'),node('p',d.open_question));return root;
}

function storyKey(story) { return `${selected}:${story.sources[0].id}`; }
function currentBriefing() { return data?.editions.find(edition => edition.day === selected); }
function visibleStories() { return currentBriefing()?.stories.filter(story => filter === 'all' || story.kind === 'debate') || []; }
function summaryPreview(summary) {
  const text = summary.trim().replace(/\s+/g, ' ');
  if (text.length <= 230) return text;
  const boundary = text.lastIndexOf(' ', 230);
  return text.slice(0, boundary > 0 ? boundary : 230).trimEnd() + '…';
}

function emptyState(title, message) {
  const state = el('div', 'empty-state');
  state.append(el('h2', '', title), el('p', '', message));
  return state;
}

function renderEditions(today) {
  const nav = $('#editions');
  nav.replaceChildren();
  for (const edition of data.editions) {
    const button = el('button', 'edition-button', edition.day === today ? 'Today' : formatDay(edition.day));
    button.type = 'button';
    button.append(el('span', 'edition-count', edition.stories.length));
    button.setAttribute('aria-label', `${formatDay(edition.day, { weekday: 'long', month: 'long', day: 'numeric' })}, ${edition.stories.length} stories`);
    if (edition.day === selected) button.setAttribute('aria-current', 'date');
    button.addEventListener('click', () => {
      selected = edition.day;
      render();
      $('#editions button[aria-current="date"]')?.focus({ preventScroll: true });
    });
    nav.append(button);
  }
}

function renderStory(story, index) {
  const key = storyKey(story);
  const expanded = expandedStories.has(key);
  const article = el('article', `story${index === 0 ? ' story-lead' : ''}${expanded ? ' is-expanded' : ''}`);
  const meta = el('div', 'story-meta');
  const source = story.sources[0];
  const author = el('div', 'author-group');
  const initials = (source.author.match(/[A-Z]/g)?.join('') || source.author.slice(0, 2)).slice(0, 2).toUpperCase();
  const avatar = el('span', 'avatar', initials);
  avatar.setAttribute('aria-hidden', 'true');
  author.append(avatar, el('span', 'author', '@' + source.author));
  const labels = el('div', 'story-labels');
  labels.append(el('span', 'story-kind', story.kind === 'debate' ? 'Discussion' : 'Update'));
  if (story.catch_up) labels.append(el('span', 'catch-up', 'Catch-up'));
  if (story.presentation === 'excerpt') labels.append(el('span', 'catch-up', 'Source excerpt'));
  meta.append(author, labels);

  const headline = el('h2', '', story.title);
  headline.id = `story-title-${index}`;
  article.setAttribute('aria-labelledby', headline.id);
  article.append(meta, headline);

  const preview = el('p', 'summary summary-preview', summaryPreview(story.summary));
  preview.hidden = expanded;
  // The full summary is announced when opened; this preview is only a visual scan aid.
  preview.setAttribute('aria-hidden', 'true');
  const detail = el('div', 'story-detail');
  detail.id = `story-detail-${index}`;
  detail.hidden = !expanded;
  detail.append(el('p', 'summary', story.summary));
  const discussion=discussionDetails(story);if(discussion)detail.append(discussion);
  if (story.sources.some(item => item.text_may_be_truncated)) {
    detail.append(el('p', 'source-warning', 'The source preview may be incomplete. Open the original post for the full context.'));
  }
  article.append(preview, detail);

  const actions = el('div', 'story-actions');
  const links = el('div', 'source-links');
  for (const [sourceIndex, item] of story.sources.entries()) {
    const link = el('a', 'source-link', sourceIndex === 0 ? 'Read on X' : `Source ${sourceIndex + 1}`);
    // Build fixed-host URLs from validated identifiers, never from supplied URLs.
    link.href = `https://x.com/${item.author}/status/${item.id}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', `Read source ${sourceIndex + 1}, @${item.author}'s post on X (opens in a new tab)`);
    link.append(icon('external'));
    links.append(link);
  }
  const toggle = el('button', 'summary-toggle');
  toggle.type = 'button';
  toggle.setAttribute('aria-controls', detail.id);
  const toggleLabel = el('span');
  toggle.append(toggleLabel, icon('chevron'));
  function updateExpanded(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggleLabel.textContent = open ? 'Show less' : 'Read summary';
    detail.hidden = !open;
    preview.hidden = open;
    article.classList.toggle('is-expanded', open);
  }
  updateExpanded(expanded);
  toggle.addEventListener('click', () => {
    if (expandedStories.has(key)) expandedStories.delete(key);
    else expandedStories.add(key);
    updateExpanded(expandedStories.has(key));
    updateExpandAll();
  });
  actions.append(links, toggle);
  article.append(actions);
  return article;
}

function updateExpandAll() {
  const stories = visibleStories();
  const allExpanded = stories.length > 0 && stories.every(story => expandedStories.has(storyKey(story)));
  $('#expand-all').textContent = allExpanded ? 'Collapse all' : 'Expand all';
  $('#expand-all').disabled = stories.length === 0;
}

function renderStories() {
  const stories = visibleStories();
  const feed = $('#feed');
  feed.replaceChildren();
  document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
  if (!stories.length) {
    feed.append(emptyState(filter === 'debate' ? 'No discussions in this edition' : 'A quiet edition', filter === 'debate' ? currentBriefing()?.discussion_note || 'No substantive exchange was captured in the available sources. This does not mean no discussion took place.' : 'No qualifying stories were included in this briefing.'));
  } else {
    const list = el('div', 'feed-list');
    stories.forEach((story, index) => list.append(renderStory(story, index)));
    feed.append(list);
  }
  $('#feed-end').hidden = !stories.length;
  updateExpandAll();
}

function render() {
  const { today, oldest } = windowDays();
  data.editions = data.editions.filter(brief => brief.day >= oldest && brief.day <= today);
  if (!data.editions.some(brief => brief.day === selected)) selected = data.editions[0]?.day;
  const brief = currentBriefing();
  renderExecutive(brief);
  renderEditions(today);
  $('#feed').setAttribute('aria-busy', 'false');
  $('#feed-controls').hidden = !brief;
  const notice = $('#notice');
  notice.hidden = true;
  if (!brief) {
    $('#status').textContent = 'The latest seven days, in one place.';
    $('#feed').replaceChildren(emptyState('The next edition is on its way', 'The latest briefing will appear here when it is published.'));
    $('#feed-end').hidden = true;
    return;
  }

  const words = brief.stories.reduce((count, story) => count + `${story.title} ${story.summary}`.trim().split(/\s+/).length, 0);
  const readMinutes = Math.max(1, Math.ceil(words / 220));
  $('#status').replaceChildren(
    el('span', 'edition-date', formatDay(brief.day, { weekday: 'long', month: 'long', day: 'numeric' })),
    el('span', 'edition-stats', `${brief.stories.length} ${brief.stories.length === 1 ? 'story' : 'stories'} · ${readMinutes} min read`),
  );
  const latest = data.editions[0];
  if (latest.day !== today) {
    notice.hidden = false;
    notice.textContent = `Latest edition: ${formatDay(latest.day, { month: 'long', day: 'numeric' })}. Today's briefing has not been published yet.`;
  }
  if (!openedEditions.has(selected)) {
    if (brief.stories[0]) expandedStories.add(storyKey(brief.stories[0]));
    openedEditions.add(selected);
  }
  renderStories();
}

document.querySelectorAll('[data-filter]').forEach(button => {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    renderStories();
  });
});

$('#expand-all').addEventListener('click', () => {
  const stories = visibleStories();
  const collapse = stories.every(story => expandedStories.has(storyKey(story)));
  for (const story of stories) {
    if (collapse) expandedStories.delete(storyKey(story));
    else expandedStories.add(storyKey(story));
  }
  renderStories();
});

try {
  const response = await fetch('/signals/feed.json', { credentials: 'omit', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('Feed unavailable');
  data = prepareFeed(await response.json());
  render();
} catch {
  data = null;
  $('#status').textContent = 'Briefing unavailable';
  $('#feed').setAttribute('aria-busy', 'false');
  $('#feed').replaceChildren(emptyState('The briefing could not be loaded', 'Please try this page again in a moment.'));
}

// Expire old editions even if this browser tab is left open across midnight.
let renderedDay = windowDays().today;
setInterval(() => {
  const today = windowDays().today;
  if (data && today !== renderedDay) {
    renderedDay = today;
    render();
  }
}, 60000);
