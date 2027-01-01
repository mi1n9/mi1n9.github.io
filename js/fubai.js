'use strict';

const landscape = document.querySelector('.hero');
if (landscape) {
  const control = landscape.querySelector('.mist-control');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function setMotion(playing) {
    landscape.dataset.motion = playing ? 'playing' : 'paused';
    control.textContent = playing ? 'Ⅱ  暂停山景动效' : '▷  播放山景动效';
  }
  setMotion(!reduced.matches);
  control.hidden = false;
  control.addEventListener('click', () => setMotion(landscape.dataset.motion !== 'playing'));
  reduced.addEventListener('change', () => setMotion(!reduced.matches));
}

for (const avatar of document.querySelectorAll('.friend-avatar img')) {
  avatar.addEventListener('error', () => avatar.hidden = true);
  if (avatar.complete && !avatar.naturalWidth) avatar.hidden = true;
}

const searchDialog = document.querySelector('[data-search-dialog]');
const searchInput = searchDialog.querySelector('input');
const searchResults = searchDialog.querySelector('.search-results');
const searchStatus = searchDialog.querySelector('.search-status');
let searchIndex;

async function fetchIndex() {
  const response = await fetch(searchDialog.dataset.index);
  if (!response.ok) throw new Error('Search index unavailable');
  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('Invalid search index');

  return Array.from(xml.querySelectorAll('entry'), entry => {
    const title = entry.querySelector('title')?.textContent || '';
    const url = entry.querySelector('url')?.textContent || '';
    const content = entry.querySelector('content')?.textContent || '';
    const tags = entry.querySelector('tags')?.textContent || '';
    return { title, url, titleKey: title.toLowerCase(), key: [title, tags, content].join(' ').toLowerCase() };
  });
}

async function updateSearch() {
  const query = searchInput.value.trim().toLowerCase();
  searchResults.replaceChildren();
  searchStatus.textContent = '';
  if (!query) return;

  searchStatus.textContent = '正在搜索…';
  try {
    const entries = await (searchIndex ??= fetchIndex());
    if (query !== searchInput.value.trim().toLowerCase()) return;

    const terms = query.split(/\s+/);
    const matches = entries.filter(entry => terms.every(term => entry.key.includes(term)));
    matches.sort((a, b) => Number(b.titleKey.includes(query)) - Number(a.titleKey.includes(query)));
    const results = matches.map(entry => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = entry.url;
      link.textContent = entry.title;
      item.append(link);
      return item;
    });
    searchResults.replaceChildren(...results);
    searchStatus.textContent = matches.length ? `找到 ${matches.length} 篇文章` : '没有找到匹配的文章';
  } catch {
    searchIndex = undefined;
    if (query === searchInput.value.trim().toLowerCase()) searchStatus.textContent = '搜索加载失败，请重试。';
  }
}

document.querySelector('[data-search-open]').addEventListener('click', () => searchDialog.showModal());
searchInput.addEventListener('input', updateSearch);

const toc = document.querySelector('[data-toc]');
if (toc) {
  const desktop = matchMedia('(min-width: 960px)');
  const sections = Array.from(toc.querySelectorAll('a[href^="#"]'), link => ({
    link,
    heading: document.getElementById(decodeURIComponent(link.hash.slice(1)))
  })).filter(section => section.heading);

  const setDirectoryLayout = () => { toc.open = desktop.matches; };
  setDirectoryLayout();
  desktop.addEventListener('change', setDirectoryLayout);

  let highlighted;
  let updateQueued = false;
  function highlightSection() {
    updateQueued = false;
    const current = sections.findLast(section => section.heading.getBoundingClientRect().top < 100);
    if (current === highlighted) return;
    highlighted?.link.removeAttribute('aria-current');
    current?.link.setAttribute('aria-current', 'location');
    highlighted = current;
  }
  window.addEventListener('scroll', () => {
    if (updateQueued) return;
    updateQueued = true;
    requestAnimationFrame(highlightSection);
  }, { passive: true });
  toc.addEventListener('click', event => {
    if (event.target.closest('a') && !desktop.matches) toc.open = false;
  });
  highlightSection();
}

const article = document.querySelector('[data-article]');
const previews = document.querySelectorAll('.post-preview, .aside-panel');
if (previews.length && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in-view');
      observer.unobserve(entry.target);
    }
  });
  previews.forEach(preview => observer.observe(preview));
}

if (article) {
  const progress = document.querySelector('.reading-progress');
  let progressQueued = false;
  function updateProgress() {
    progressQueued = false;
    const bounds = article.getBoundingClientRect();
    const visibleDepth = window.innerHeight - bounds.top;
    const fraction = Math.min(1, Math.max(0, visibleDepth / Math.max(1, bounds.height)));
    progress.style.transform = `scaleX(${fraction})`;
  }
  function queueProgress() {
    if (progressQueued) return;
    progressQueued = true;
    requestAnimationFrame(updateProgress);
  }
  window.addEventListener('scroll', queueProgress, { passive: true });
  window.addEventListener('resize', queueProgress);
  if ('ResizeObserver' in window) new ResizeObserver(queueProgress).observe(article);
  updateProgress();

  for (const table of article.querySelectorAll('table:not(.highlight table)')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'table-scroll';
    table.before(wrapper);
    wrapper.append(table);
  }

  for (const code of article.querySelectorAll('figure.highlight .code pre, pre:not(.highlight pre)')) {
    const block = code.closest('figure.highlight') || document.createElement('div');
    if (!block.contains(code)) {
      block.className = 'plain-code';
      code.before(block);
      block.append(code);
    }
    if (!navigator.clipboard) continue;

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'copy-code';
    copy.textContent = '复制';
    let reset;
    copy.addEventListener('click', async () => {
      clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(code.innerText);
        copy.textContent = '已复制';
      } catch {
        copy.textContent = '复制失败';
      }
      reset = setTimeout(() => { copy.textContent = '复制'; }, 1800);
    });
    block.prepend(copy);
  }

  const images = Array.from(article.querySelectorAll('img')).filter(img => !img.closest('a'));
  if (images.length) {
    const dialog = document.createElement('dialog');
    dialog.className = 'image-dialog';
    dialog.setAttribute('aria-label', '查看大图');
    dialog.innerHTML = '<form method="dialog"><button type="submit" class="icon-button" aria-label="关闭大图">×</button></form><img alt="">';
    const enlarged = dialog.querySelector('img');
    document.body.append(dialog);

    for (const img of images) {
      img.dataset.zoom = '';
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      img.setAttribute('aria-label', img.alt ? `查看大图：${img.alt}` : '查看大图');
      const open = () => {
        enlarged.src = img.currentSrc || img.src;
        enlarged.alt = img.alt;
        dialog.showModal();
      };
      img.addEventListener('click', open);
      img.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        open();
      });
    }
  }
}
