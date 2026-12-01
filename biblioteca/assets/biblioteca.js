(() => {
  const FAVORITES_KEY = 'silenos_library_favorites_v1';
  const THEME_KEY = 'silenos_library_theme_v1';
  const FILTER_KEYS = ['collection', 'author', 'country', 'region', 'character', 'keyword'];
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const readFavorites = () => { try { const value = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]'); return new Set(Array.isArray(value) ? value : []); } catch { return new Set(); } };
  const saveFavorites = (set) => { try { localStorage.setItem(FAVORITES_KEY, JSON.stringify([...set])); } catch {} };
  function applyTheme() { let theme = 'light'; try { theme = localStorage.getItem(THEME_KEY) || 'light'; } catch {} document.documentElement.classList.toggle('dark-theme', theme === 'dark'); const button = $('[data-theme-toggle]'); if (button) { button.textContent = button.classList.contains('editorial-theme') ? (theme === 'dark' ? 'Tema claro' : 'Tema oscuro') : (theme === 'dark' ? '☼' : '◐'); button.setAttribute('aria-label', theme === 'dark' ? 'Usar modo claro' : 'Usar modo oscuro'); } }
  function toggleTheme() { let theme = document.documentElement.classList.contains('dark-theme') ? 'light' : 'dark'; try { localStorage.setItem(THEME_KEY, theme); } catch {} applyTheme(); }
  const state = { favorites: readFavorites(), manifest: null, loaded: false };
  function updateFavoriteButtons() { $$('[data-favorite]').forEach((button) => { const active = state.favorites.has(button.dataset.favorite); button.setAttribute('aria-pressed', String(active)); button.classList.toggle('is-favorite', active); button.textContent = button.classList.contains('favorite-button-large') ? (active ? '♥ En favoritos' : '♡ Añadir a favoritos') : (active ? '♥' : '♡'); }); const count = $('[data-favorite-count]'); if (count) count.textContent = state.favorites.size; }
  function toggleFavorite(publicId) { if (state.favorites.has(publicId)) state.favorites.delete(publicId); else state.favorites.add(publicId); saveFavorites(state.favorites); updateFavoriteButtons(); applyFilters(); }
  function params() { return new URLSearchParams(location.search); }
  let catalogOrder;
  function orderCatalog(collection) {
    const grid = $('[data-page-kind="index"] .book-grid');
    if (!grid) return;

    if (catalogOrder?.grid !== grid) {
      const shuffled = $$('[data-book-card]', grid);
      for (let index = shuffled.length - 1; index > 0; index--) {
        const other = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
      }
      catalogOrder = { grid, shuffled, alphabetical: null, isAlphabetical: null };
    }

    const isAlphabetical = Boolean(collection);
    if (catalogOrder.isAlphabetical === isAlphabetical) return;
    if (isAlphabetical && !catalogOrder.alphabetical) {
      const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
      catalogOrder.alphabetical = catalogOrder.shuffled
        .map((card) => ({ card, title: $('.book-title', card).textContent.trim() }))
        .sort((first, second) => collator.compare(first.title, second.title))
        .map(({ card }) => card);
    }

    grid.append(...(isAlphabetical ? catalogOrder.alphabetical : catalogOrder.shuffled));
    catalogOrder.isAlphabetical = isAlphabetical;
  }
  function cardValues(card, key) { if (key === 'collection') return [card.dataset.collection || '']; const attribute = key === 'country' ? 'countries' : key + 's'; return String(card.dataset[attribute] || '').split('|').filter(Boolean); }
  function applyFilters() { orderCatalog(params().get('collection')); const query = normalize(params().get('q')); const favoritesOnly = params().get('favorites') === '1'; let visible = 0; $$('[data-book-card]').forEach((card) => { const matchesQuery = !query || normalize(card.dataset.search).includes(query); const matchesFilters = FILTER_KEYS.every((key) => { const selected = params().get(key) || ''; return !selected || cardValues(card, key).some((value) => normalize(value) === normalize(selected)); }); const matches = matchesQuery && matchesFilters && (!favoritesOnly || state.favorites.has(card.dataset.publicId)); card.hidden = !matches; if (matches) visible++; }); const count = $('[data-result-count]'); if (count) count.textContent = visible + (visible === 1 ? ' libro' : ' libros'); const empty = $('[data-empty-state]'); if (empty) empty.hidden = visible !== 0; const input = $('#library-search'); if (input && input.value !== (params().get('q') || '')) input.value = params().get('q') || ''; $$('[data-filter]').forEach((control) => { if (control.type === 'checkbox') control.checked = params().get(control.name) === '1'; else control.value = params().get(control.name) || ''; }); const collection = params().get('collection') || document.body.dataset.activeCollection || ''; $$('[data-collection-link]').forEach((link) => link.classList.toggle('is-active', link.dataset.collectionLink === collection)); updateFavoriteButtons(); }
  function updateUrlFromForm(form) {
    const isSearch = form.hasAttribute('data-search-form');
    const isDetail = document.body.dataset.pageKind === 'detail';
    const url = new URL(isDetail ? form.action : location.href, location.href);
    const data = new FormData(form);

    if (isSearch) {
      const query = data.get('q');
      if (query) url.searchParams.set('q', query);
      else url.searchParams.delete('q');
    } else {
      [...FILTER_KEYS, 'favorites'].forEach((key) => {
        const value = data.get(key);
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      });
    }

    if (isDetail) {
      location.href = url.href;
      return;
    }
    history.pushState({}, '', url);
    applyFilters();
  }
  async function loadManifest() { const script = document.currentScript; const manifestUrl = document.body.dataset.manifest; if (!manifestUrl) return; try { const response = await fetch(manifestUrl); if (!response.ok) return; state.manifest = await response.json(); state.loaded = true; $$('[data-collection-count]').forEach((node) => { node.textContent = String((state.manifest.books || []).filter((book) => book.collection === node.dataset.collectionCount).length); }); applyFilters(); } catch {} }
  function copyMeta(parsed) { document.title = parsed.title; ['description','canonical'].forEach((kind) => { const source = kind === 'canonical' ? parsed.querySelector('link[rel=canonical]') : parsed.querySelector('meta[name=description]'); const target = kind === 'canonical' ? $('link[rel=canonical]') : $('meta[name=description]'); if (source && target) target.setAttribute(kind === 'canonical' ? 'href' : 'content', source.getAttribute(kind === 'canonical' ? 'href' : 'content')); }); ['og:title','og:description','og:url','og:image'].forEach((property) => { const source = parsed.querySelector('meta[property="' + property + '"]'); const target = $('meta[property="' + property + '"]'); if (source && target) target.content = source.content; }); }
  async function navigate(url, addHistory = true) { try { const response = await fetch(url, { headers: { 'X-SILENOS-Navigation': '1' } }); if (!response.ok) throw new Error('HTTP'); const html = await response.text(); const parsed = new DOMParser().parseFromString(html, 'text/html'); if (parsed.querySelector('.editorial-header')) { location.href = url; return; } const nextMain = parsed.querySelector('[data-main]'); const currentMain = $('[data-main]'); if (!nextMain || !currentMain) throw new Error('No main'); currentMain.replaceWith(nextMain); document.body.dataset.pageKind = parsed.body.dataset.pageKind || ''; document.body.dataset.activeCollection = parsed.body.dataset.activeCollection || ''; copyMeta(parsed); if (addHistory) history.pushState({}, '', url); window.scrollTo({ top: 0, behavior: 'instant' }); bind(); } catch { location.href = url; } }
  function bind() { applyTheme(); updateFavoriteButtons(); applyFilters(); const theme = $('[data-theme-toggle]'); if (theme && !theme.dataset.bound) { theme.dataset.bound = '1'; theme.addEventListener('click', toggleTheme); } $$('[data-favorite]').forEach((button) => { if (button.dataset.bound) return; button.dataset.bound = '1'; button.addEventListener('click', () => toggleFavorite(button.dataset.favorite)); }); const form = $('[data-search-form]'); if (form && !form.dataset.bound) { form.dataset.bound = '1'; form.addEventListener('submit', (event) => { event.preventDefault(); updateUrlFromForm(form); }); } const filterForm = $('[data-filter-form]'); if (filterForm && !filterForm.dataset.bound) { filterForm.dataset.bound = '1'; filterForm.addEventListener('change', () => updateUrlFromForm(filterForm)); } $$('[data-book-link]').forEach((link) => { if (link.dataset.bound) return; link.dataset.bound = '1'; link.addEventListener('click', (event) => { if ($('.editorial-header') || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === '_blank') return; const url = new URL(link.href, location.href); if (url.origin === location.origin) { event.preventDefault(); navigate(url.href); } }); }); const reset = $('[data-filter-reset]'); if (reset && !reset.dataset.bound) { reset.dataset.bound = '1'; reset.addEventListener('click', () => { const url = new URL(location.href); ['q', ...FILTER_KEYS, 'favorites'].forEach((key) => url.searchParams.delete(key)); history.pushState({}, '', url); applyFilters(); }); } const toggle = $('[data-sidebar-toggle]'); const close = $('[data-sidebar-close]'); const sidebar = $('#library-sidebar'); if (toggle && sidebar && !toggle.dataset.bound) { toggle.dataset.bound = '1'; toggle.addEventListener('click', () => { const open = sidebar.classList.toggle('is-open'); toggle.setAttribute('aria-expanded', String(open)); }); } if (close && sidebar && !close.dataset.bound) { close.dataset.bound = '1'; close.addEventListener('click', () => { sidebar.classList.remove('is-open'); toggle?.setAttribute('aria-expanded', 'false'); toggle?.focus(); }); } }
  window.addEventListener('popstate', () => { const rootPath = document.body.dataset.rootPath || '/biblioteca/'; const isDetail = location.pathname !== rootPath && location.pathname.startsWith(rootPath); if (isDetail || document.body.dataset.pageKind === 'detail') navigate(location.href, false); else applyFilters(); });
  bind(); loadManifest();
})();
