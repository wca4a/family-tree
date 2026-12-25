/* Search, contents panel and share links for the guides. Every page reads in full without it. */
(() => {
  'use strict';
  const root = document.documentElement;
  // Set before the body is read so the contents do not jump on a phone.
  root.classList.add('js');

  const $ = id => document.getElementById(id);
  const make = (tag, props, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const wide = matchMedia('(min-width:1000px)');

  // Accepts A-123 and older long anchors for profiles that use a-123.
  function settleHash() {
    let wanted;
    try {
      wanted = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    if (!wanted || $(wanted)) return;
    const lower = wanted.toLowerCase();
    const target = $(lower) || $(/^a-\d+/.exec(lower)?.[0] ?? '');
    if (target) location.replace(`#${target.id}`);
  }

  function contentsPanel() {
    const toggle = $('ui-toggle');
    const side = $('ui-contents');
    if (!toggle || !side) return;
    const behind = [$('ui-text'), $('ui-guides')];
    const isOpen = () => root.classList.contains('contents-open');
    const set = open => {
      root.classList.toggle('contents-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Close' : 'Contents';
      for (const part of behind) part.inert = open;
    };
    toggle.addEventListener('click', () => {
      const open = !isOpen();
      set(open);
      if (open) side.focus({preventScroll: true});
    });
    side.addEventListener('click', event => {
      if (isOpen() && event.target.closest('a')) set(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented || !isOpen()) return;
      set(false);
      toggle.focus();
    });
    wide.addEventListener('change', () => {
      if (isOpen()) set(false);
    });
  }

  function guidesMenu() {
    const menu = document.querySelector('.menu');
    if (!menu) return;
    document.addEventListener('click', event => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    menu.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !menu.open) return;
      event.preventDefault();
      menu.open = false;
      menu.querySelector('summary').focus();
    });
  }

  /* Search */

  const tidy = text => text.normalize('NFC').replace(/\s+/g, ' ').trim();
  // Keeps one letter for one letter, so a match position also fits the original text.
  const fold = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const spellings = term => [...new Set([
    term,
    term.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u'),
    term.replace(/ss/g, 'ß'),
    term.replace(/ß/g, 'ss'),
  ])];

  function buildIndex(article) {
    const deepest = Number(article.dataset.searchDepth);
    const top = document.querySelector('h1');
    // The opening text belongs to the page title.
    let current = {id: top.id, title: tidy(top.textContent), place: '', parts: []};
    const index = [current];
    const trail = [];
    const read = node => {
      if (node.matches('.entry')) {
        for (const child of node.children) read(child);
        return;
      }
      if (node.matches('.notes')) {
        index.push({id: 'fn-1', title: 'Notes', place: '', parts: [node.textContent]});
        return;
      }
      const heading = node.matches('.hd') ? node.firstElementChild : null;
      const depth = heading ? Number(heading.tagName[1]) : 0;
      if (heading && depth <= deepest) {
        trail.length = depth;
        const title = tidy(heading.textContent);
        current = {id: heading.id, title, place: trail.findLast(Boolean) ?? '', parts: []};
        trail[depth] = title;
        index.push(current);
      } else {
        current.parts.push((heading ?? node).textContent);
      }
    };
    for (const node of article.children) read(node);
    for (const entry of index) {
      entry.body = tidy(entry.parts.join(' '));
      entry.foldedTitle = fold(entry.title);
      entry.foldedBody = fold(entry.body);
      delete entry.parts;
    }
    return index;
  }

  function findIn(text, forms) {
    for (const form of forms) {
      const at = text.indexOf(form);
      if (at >= 0) return {at, length: form.length};
    }
    return null;
  }

  function look(index, query) {
    const terms = fold(tidy(query)).split(' ').filter(Boolean).map(spellings);
    const number = /^(?:a-?)?(\d+)$/.exec(fold(tidy(query)))?.[1];
    const found = [];
    for (const entry of index) {
      let rank = 0;
      let quote = null;
      for (const forms of terms) {
        const title = findIn(entry.foldedTitle, forms);
        if (title) {
          const starts = !title.at || !/[\p{L}\p{N}]/u.test(entry.foldedTitle[title.at - 1]);
          rank = Math.max(rank, starts ? 1 : 2);
          continue;
        }
        const body = findIn(entry.foldedBody, forms);
        if (!body) {
          rank = -1;
          break;
        }
        rank = 3;
        quote ??= body;
      }
      if (rank < 0) continue;
      if (number && entry.id === `a-${number}`) rank = 0;
      found.push({entry, rank, quote});
    }
    return found.sort((a, b) => a.rank - b.rank);
  }

  function resultItem({entry, quote}) {
    const link = make('a', {href: `#${entry.id}`}, make('b', {textContent: entry.title}));
    if (entry.place) link.append(make('small', {textContent: entry.place}));
    if (quote) {
      const from = Math.max(0, quote.at - 44);
      const end = quote.at + quote.length;
      const to = Math.min(entry.body.length, end + 64);
      link.append(make('small', {},
        (from ? '…' : '') + entry.body.slice(from, quote.at),
        make('mark', {textContent: entry.body.slice(quote.at, end)}),
        entry.body.slice(end, to) + (to < entry.body.length ? '…' : '')));
    }
    return make('li', {}, link);
  }

  function search() {
    const input = $('ui-search');
    const article = $('ui-article');
    if (!input || !article) return;
    const side = $('ui-contents');
    const count = $('ui-count');
    const list = $('ui-results');
    const more = $('ui-more');
    const first = 60;
    let index = null;
    let found = [];
    let timer = 0;

    const show = limit => {
      list.replaceChildren(...found.slice(0, limit).map(resultItem));
      list.hidden = !found.length;
      more.hidden = found.length <= limit;
      const total = found.length === 1 ? '1 match' : `${found.length || 'No'} matches`;
      count.textContent = found.length > limit ? `${total}, first ${limit} shown` : total;
    };
    const run = () => {
      clearTimeout(timer);
      const query = input.value.trim();
      side.classList.toggle('searching', Boolean(query));
      if (!query) {
        found = [];
        list.replaceChildren();
        list.hidden = more.hidden = true;
        count.textContent = '';
        return;
      }
      index ??= buildIndex(article);
      found = look(index, query);
      show(first);
    };

    input.addEventListener('focus', () => {
      index ??= buildIndex(article);
    }, {once: true});
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(run, 90);
    });
    input.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Enter') {
        run();
        list.querySelector('a')?.click();
      } else if (event.key === 'ArrowDown' && !list.hidden) {
        event.preventDefault();
        list.querySelector('a').focus();
      } else if (event.key === 'Escape' && input.value) {
        event.preventDefault();
        input.value = '';
        run();
      }
    });
    list.addEventListener('keydown', event => {
      const step = {ArrowDown: 1, ArrowUp: -1}[event.key];
      if (!step) return;
      event.preventDefault();
      const links = [...list.querySelectorAll('a')];
      const next = links.indexOf(document.activeElement) + step;
      if (next < 0) input.focus();
      else links[next]?.focus();
    });
    more.addEventListener('click', () => {
      show(Infinity);
      list.querySelectorAll('a')[first]?.focus();
    });
    // A browser may restore the last search on return.
    if (input.value) run();
  }

  // Marks the section being read in the contents.
  function followReading() {
    const side = $('ui-contents');
    const article = $('ui-article');
    if (!side || !article) return;
    const links = new Map([...side.querySelectorAll('.toc a')].map(link => [link.getAttribute('href').slice(1), link]));
    const heads = [...article.querySelectorAll('.hd>[id]')].filter(head => links.has(head.id));
    const bar = document.querySelector('.bar');
    let current = null;
    let waiting = false;

    const update = () => {
      waiting = false;
      const line = bar.offsetHeight + 40;
      let low = 0;
      let high = heads.length - 1;
      while (low <= high) {
        const middle = (low + high) >> 1;
        if (heads[middle].getBoundingClientRect().top <= line) low = middle + 1;
        else high = middle - 1;
      }
      const link = high < 0 ? null : links.get(heads[high].id);
      if (link === current) return;
      current?.removeAttribute('aria-current');
      current?.closest('details')?.firstElementChild.classList.remove('here');
      current = link;
      if (!link) return;
      link.setAttribute('aria-current', 'location');
      const group = link.closest('details');
      group?.firstElementChild.classList.add('here');
      if (!wide.matches || side.matches(':hover') || side.contains(document.activeElement)) return;
      const shown = group && !group.open ? group.firstElementChild : link;
      const box = shown.getBoundingClientRect();
      const frame = side.getBoundingClientRect();
      if (box.top < frame.top + 20) side.scrollTop += box.top - frame.top - 80;
      else if (box.bottom > frame.bottom - 20) side.scrollTop += box.bottom - frame.bottom + 80;
    };
    const queue = () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(update);
    };
    addEventListener('scroll', queue, {passive: true});
    addEventListener('resize', queue);
    queue();
  }

  function shareLinks() {
    const note = make('div', {id: 'ui-note'});
    note.setAttribute('role', 'status');
    document.body.append(note);
    let timer = 0;
    const say = message => {
      clearTimeout(timer);
      note.textContent = message;
      timer = setTimeout(() => {
        note.textContent = '';
      }, 2600);
    };
    document.addEventListener('click', event => {
      const link = event.target.closest('a.share');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const fallback = () => say('The link is in the address bar');
      if (navigator.clipboard) navigator.clipboard.writeText(link.href).then(() => say('Link copied'), fallback);
      else fallback();
    });
  }

  // A table wider than the page can be scrolled from the keyboard.
  function tableScroll() {
    const tables = [...document.querySelectorAll('.table')];
    if (!tables.length) return;
    const check = () => {
      const over = tables.map(table => table.scrollWidth > table.clientWidth + 1);
      tables.forEach((table, i) => {
        if (over[i]) {
          table.tabIndex = 0;
          table.setAttribute('role', 'region');
          table.setAttribute('aria-label', 'Table, scroll sideways');
        } else if (table.hasAttribute('tabindex')) {
          for (const name of ['tabindex', 'role', 'aria-label']) table.removeAttribute(name);
        }
      });
    };
    let timer = 0;
    addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(check, 150);
    });
    check();
  }

  document.addEventListener('DOMContentLoaded', () => {
    settleHash();
    addEventListener('hashchange', settleHash);
    contentsPanel();
    guidesMenu();
    search();
    followReading();
    shareLinks();
    tableScroll();
  });
})();
