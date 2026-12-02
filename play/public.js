const musicBrowse = { filter: 'todo', limit: 20, ranks: new Map() };
const homeRanks = new Map();

function randomHomeOrder(items, key) {
  return items.map(item => {
    const id = key(item);
    if (!homeRanks.has(id)) homeRanks.set(id, Math.random());
    return { item, rank: homeRanks.get(id) };
  }).sort((a, b) => a.rank - b.rank).map(entry => entry.item);
}

function renderPlay() {
  const { base } = PlayCatalog;
  const { works, hubs, pages, aliases, companions } = PlayCatalog.create(data, groups, playEditorial);
  const url = path => base + path;
  const link = (path, title) => `<a href="${url(path)}">${esc(title)}</a>`;
  const image = (id, eager = false, wide = false) => id
    ? `<img src="${wide ? thumb(id).replace('hqdefault.jpg', 'mqdefault.jpg') : thumb(id)}" alt=""${eager ? '' : ' loading="lazy"'}>` : '';
  const coverImage = (page, eager = false, wide = false) => {
    const source = page.profileImage || page.coverImage;
    return source ? `<img src="${esc(source)}" alt=""${eager ? '' : ' loading="lazy"'}>`
      : image(page.cover || page.id, eager, wide);
  };
  const count = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`;
  const labels = { serie: 'Serie', musica: 'Álbum', personaje: 'Personaje', saga: 'Saga', artista: 'Artista', capitulo: 'Capítulo' };
  const albumContents = page => page.fullAlbum ? 'Lanzamiento completo'
    : page.sessions ? count(page.items.length, 'sesión', 'sesiones')
      : count(page.items.length, 'pista', 'pistas');
  const companionLinks = page => {
    const entries = companions.get(page.path);
    return entries?.length ? `<nav class="play-episode-nav play-related-nav" aria-label="Obras relacionadas">
      ${entries.map(item => link(item.path, item.title + ' →')).join('')}</nav>` : '';
  };

  function tile(page) {
    const meta = page.type === 'serie' ? count(page.items.length, 'capítulo', 'capítulos')
      : page.type === 'musica' ? albumContents(page) : labels[page.type];
    return `<a class="play-tile" href="${url(page.path)}">
      <div class="play-cover">${coverImage(page, false, page.type === 'musica')}</div>
      <strong>${esc(page.title)}</strong><small>${meta}</small>
    </a>`;
  }
  function collectionCard(hub) {
    const seriesCount = hub.related.filter(work => work.type === 'serie').length;
    const albumCount = hub.related.length - seriesCount;
    const meta = [seriesCount && count(seriesCount, 'serie', 'series'),
      albumCount && count(albumCount, 'álbum', 'álbumes')].filter(Boolean).join(' · ');
    return `<a class="play-collection${hub.profileImage ? ' play-artist-card' : ''}" href="${url(hub.path)}">
      <div class="play-cover">${coverImage(hub, false, true)}</div>
      <div class="play-collection-copy">
        <p class="play-kicker">${labels[hub.type]}</p><strong>${esc(hub.title)}</strong>
        ${meta ? `<span>${meta}</span>` : ''}<span class="play-collection-action">${hub.type === 'artista' ? 'Ver artista' : 'Explorar colección'} →</span>
      </div>
    </a>`;
  }
  function shelf(title, entries, more) {
    if (!entries.length) return '';
    const layout = entries.every(page => page.related) ? 'play-collections'
      : entries.every(page => page.items) ? 'play-grid play-work-grid' : 'play-grid';
    const renderEntry = layout === 'play-collections' ? collectionCard : tile;
    return `<section class="play-shelf"><div class="play-shelf-title"><h2>${title}</h2>
      ${more ? link(more, 'Ver todo →') : ''}</div>
      <div class="${layout}">${entries.map(renderEntry).join('')}</div></section>`;
  }
  function itemButton(item, preview, seriesPath) {
    return `<button class="${preview ? 'play-preview' : 'play-track'}" data-play="${data.indexOf(item)}"${seriesPath ? ` data-series-queue="${esc(seriesPath)}"` : ''}>
      ${preview ? image(item.id, true) : ''}<span>${preview ? '▶ Reproducir' : '▶ ' + esc(item.title)}</span>
    </button>`;
  }

  function artistCatalog(page) {
    const maquetas = page.related.filter(item => item.type === 'musica');
    const itemsById = new Map(data.map(item => [item.id, item]));
    const videoList = (title, ids) => {
      const entries = (ids || []).map(id => itemsById.get(id)).filter(Boolean);
      if (!entries.length) return '';
      const first = entries.slice(0, 12);
      const remaining = entries.slice(12);
      return `<section class="play-artist-section" data-music-queue><h2>${title}</h2>
        <div class="play-grid">${first.map(card).join('')}</div>
        ${remaining.length ? `<details class="play-artist-more">
          <summary>Ver ${remaining.length} más</summary>
          <div class="play-grid">${remaining.map(card).join('')}</div>
        </details>` : ''}
      </section>`;
    };
    return `<div class="play-artist-catalog">
      ${shelf('Maquetas y álbumes', maquetas)}
      ${videoList('Singles', page.singles)}
      ${videoList('Videoclips', page.videoclips)}
      ${videoList('Colaboraciones', page.colaboraciones)}
    </div>`;
  }

  const series = works.filter(work => work.type === 'serie');
  const albums = works.filter(work => work.type === 'musica');
  const publishedHubs = hubs.filter(hub => hub.related.length || hub.profileImage || hub.fullBodyImage);
  const artists = publishedHubs.filter(hub => hub.type === 'artista');
  const collectionsWithWorks = publishedHubs.filter(hub => hub.type !== 'artista' && hub.related.length);

  function renderMusic() {
    const categories = [
      ['artistas', 'Artistas', 'Artista'],
      ['canciones', 'Canciones', 'Canción'],
      ['albumes', 'Álbumes', 'Álbum'],
      ['personajes', 'Personajes', 'Personaje']
    ];
    const albumByTrack = new Map();
    const completeReleases = new Set();
    for (const album of albums) {
      for (const track of album.items) {
        if (album.fullAlbum) completeReleases.add(track.id);
        else albumByTrack.set(track.id, album);
      }
    }

    const artistByTrack = new Map();
    const clipIds = new Set();
    for (const artist of artists) {
      for (const id of artist.videoclips || []) clipIds.add(id);
      for (const id of [...(artist.singles || []), ...(artist.videoclips || []), ...(artist.colaboraciones || [])]) {
        if (!artistByTrack.has(id)) artistByTrack.set(id, artist);
      }
    }
    const artistsByTitle = new Map(artists.map(artist => [artist.title, artist]));
    const tracks = new Map();
    for (const item of data) {
      if ((item.type === 'musica' || artistByTrack.has(item.id)) &&
          !completeReleases.has(item.id) && !/\b(?:tr[aá]iler|trailer)\b/i.test(item.title)) {
        tracks.set(item.id, item);
      }
    }
    const pools = {
      artistas: artists,
      canciones: [...tracks.values()],
      albumes: albums,
      personajes: publishedHubs.filter(hub => hub.type === 'personaje')
    };
    const rank = key => {
      if (!musicBrowse.ranks.has(key)) musicBrowse.ranks.set(key, Math.random());
      return musicBrowse.ranks.get(key);
    };
    const ordered = categories.map(([category, , label]) => {
      const entries = pools[category].map(item => {
        const key = item.path || item.id;
        return { category, label, item, rank: rank(key) };
      }).sort((a, b) => a.rank - b.rank);
      return { category, entries, rank: rank(category) };
    }).sort((a, b) => a.rank - b.rank);
    const spotlight = ordered.find(group =>
      (group.category === 'albumes' || group.category === 'canciones') && group.entries.length)?.entries[0];

    const mixed = [];
    const queues = ordered.map(group => group.entries.filter(entry => entry !== spotlight));
    const maxLength = Math.max(...queues.map(entries => entries.length));
    for (let index = 0; index < maxLength; index++) {
      for (const entries of queues) {
        if (entries[index]) mixed.push(entries[index]);
      }
    }
    const active = ordered.find(group => group.category === musicBrowse.filter);
    const entries = active ? active.entries : mixed;

    function trackParent(item) {
      return albumByTrack.get(item.id) || artistsByTitle.get(item.collection) || artistByTrack.get(item.id);
    }
    function musicCard({ category, label, item }, isLead = false) {
      const song = category === 'canciones';
      const parent = song ? trackParent(item) : null;
      const art = category === 'artistas' && item.fullBodyImage
        ? `<img class="play-music-figure" src="${esc(item.fullBodyImage)}" alt="" loading="lazy">`
        : coverImage(item, isLead, !isLead);
      const body = `<span class="play-music-art">${art}</span>
        <span class="play-music-caption">
          <span class="play-music-type">${song && clipIds.has(item.id) ? 'Videoclip' : label}</span>
          <strong>${esc(item.title)}</strong>
          ${category === 'albumes' ? `<small>${albumContents(item)}</small>` : ''}
        </span>
        ${song ? '<span class="play-music-play" aria-hidden="true">▶</span>' : ''}`;
      return `<article class="play-music-card${isLead ? ' play-music-lead' : ''}" data-category="${category}">
        ${song ? `<button class="play-music-card-main" type="button" data-play="${data.indexOf(item)}" aria-label="Reproducir ${esc(item.title)}">${body}</button>`
          : `<a class="play-music-card-main" href="${url(item.path)}">${body}</a>`}
        ${parent ? link(parent.path, parent.title) : ''}
      </article>`;
    }

    const showSpotlight = !active && spotlight;
    content.innerHTML = `<div class="play-music">
      <h1 class="play-section-heading">Música</h1>
      <nav class="play-music-filters" aria-label="Explorar música">
        ${[['todo', 'Todo mezclado'], ...categories].map(([key, text]) =>
          `<button type="button" data-music-action="${key}" aria-pressed="${musicBrowse.filter === key}">${text}</button>`).join('')}
      </nav>
      <section class="play-music-grid" aria-label="Selección musical" data-music-queue>${showSpotlight ? musicCard(spotlight, true) : ''}
        ${entries.slice(0, musicBrowse.limit).map(entry => musicCard(entry)).join('')}</section>
      ${!entries.length ? '<p>No hay contenido para este filtro.</p>' : ''}
      ${entries.length > musicBrowse.limit ? '<button type="button" class="play-music-more" data-music-action="mas">Ver más</button>' : ''}
    </div>`;
    content.querySelector('.play-music').addEventListener('click', event => {
      const action = event.target.closest('[data-music-action]')?.dataset.musicAction;
      if (!action) return;
      const previousLimit = musicBrowse.limit;
      if (action === 'mas') musicBrowse.limit += 20;
      else {
        musicBrowse.limit = 20;
        musicBrowse.filter = action;
      }
      renderMusic();
      const next = action === 'mas'
        ? content.querySelector(`.play-music-card:nth-child(${previousLimit + (showSpotlight ? 2 : 1)}) .play-music-card-main`)
        : content.querySelector(`[data-music-action="${action}"]`);
      next?.focus();
    });
  }
  const route = location.pathname.slice(base.length).replace(/index\.html$/, '').replace(/\/?$/, '/');
  const page = pages.get(route) || aliases.get(route);
  const section = (page?.path || route).split('/')[0];
  const titles = { series: 'Series', albumes: 'Música', colecciones: 'Colecciones' };
  const navPath = url(page?.type === 'capitulo' ? 'series/' : page?.related ? 'colecciones/' : section ? section + '/' : '');
  document.querySelectorAll('.play-toolbar nav a').forEach(anchor => {
    if (anchor.pathname === navPath) anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  });
  const term = query.trim().toLocaleLowerCase('es');
  const title = term ? 'Resultados de búsqueda' : page?.title || titles[section];
  document.title = title ? title + ' · SILENOS PLAY' : 'SILENOS PLAY';

  if (term) {
    const matches = [...works, ...hubs, ...Array.from(pages.values()).filter(item => item.type === 'capitulo')]
      .filter(item => item.title.toLocaleLowerCase('es').includes(term));
    const other = filtered().filter(item => item.type === 'video' || item.type === 'short' ||
      (item.type === 'musica' && !albums.some(album => album.items.includes(item))));
    content.innerHTML = `<h1>${title}</h1>${shelf('Series, capítulos, álbumes y colecciones', matches)}
      ${other.length ? `<h2>Vídeos y pistas</h2><div class="play-grid">${other.map(card).join('')}</div>` : ''}
      ${!matches.length && !other.length ? '<p>No hay resultados.</p>' : ''}`;
    return;
  }
  if (route === '/') {
    const episodes = Array.from(pages.values()).filter(item => item.type === 'capitulo');
    const [featured] = randomHomeOrder(episodes, item => item.path);
    const randomWorks = entries => randomHomeOrder(entries, item => item.path).slice(0, 6);
    const shorts = randomHomeOrder(data.filter(item => item.type === 'short'), item => 'short:' + item.id).slice(0, 6);
    const singleIds = new Set(artists.flatMap(artist => artist.singles || []));
    const singles = [...new Map(data.filter(item => singleIds.has(item.id)).map(item => [item.id, item])).values()];
    const musicAlbums = randomWorks(albums).slice(0, singles.length ? 3 : 6);
    const musicSingles = randomHomeOrder(singles, item => 'single:' + item.id).slice(0, musicAlbums.length ? 3 : 6);
    const musicEntries = [
      ...musicAlbums.map(item => ({ key: item.path, html: tile(item) })),
      ...musicSingles.map(item => ({ key: 'single:' + item.id, html: card(item) }))
    ];
    const sections = [
      shelf('Series para empezar', randomWorks(series), 'series/'),
      shelf('Personajes, sagas y artistas', randomWorks(publishedHubs), 'colecciones/'),
      musicEntries.length ? `<section class="play-shelf" data-music-queue><div class="play-shelf-title"><h2>Álbumes y singles</h2>${link('albumes/', 'Ver todo →')}</div>
      <div class="play-grid play-work-grid">${randomHomeOrder(musicEntries, entry => entry.key).map(entry => entry.html).join('')}</div></section>` : '',
      shorts.length ? `<section class="play-shelf"><div class="play-shelf-title"><h2>Shorts</h2>${link('shorts/', 'Ver todos →')}</div>
      <div class="play-grid">${shorts.map(card).join('')}</div></section>` : ''
    ];
    content.innerHTML = `${featured ? `<section class="play-hero">
      <div class="play-hero-art">${coverImage(featured, true)}</div>
      <div class="play-hero-copy"><p class="play-kicker">Estreno destacado</p><h1>${esc(featured.title)}</h1>
      ${featured.work ? `<p>${esc(featured.work.title)}</p>` : ''}
      <a class="play-action" href="${url(featured.path)}">Ver capítulo →</a></div>
      </section>` : '<h1>SILENOS PLAY</h1>'}
      ${randomHomeOrder(sections.map((html, index) => ({ html, index })), item => 'section:' + item.index)
        .map(item => item.html).join('')}`;
    return;
  }
  if (page?.type === 'capitulo') {
    const work = page.work;
    const position = work?.episodes.indexOf(page);
    const previous = work?.episodes[position - 1];
    const next = work?.episodes[position + 1];
    const item = page.item || work.items[position];
    content.innerHTML = `<article class="play-detail">
      <p class="play-back">${link(work?.path || 'series/', '← ' + (work?.title || 'Series'))}</p><h1>${esc(page.title)}</h1>
      ${itemButton(item, true, work?.path)}
      <nav class="play-episode-nav" aria-label="Capítulos de la serie">
        ${previous ? link(previous.path, '← Capítulo anterior') : ''}
        ${next ? link(next.path, 'Capítulo siguiente →') : ''}
      </nav>${companionLinks(page)}<div class="play-description">${descriptionHTML(page.description)}</div></article>`;
    return;
  }
  if (page) {
    const related = page.related || [];
    const parentHubs = hubs.filter(hub => hub.related.includes(page));
    content.innerHTML = `<article class="play-detail">
      <p class="play-back">${link(page.related ? 'colecciones/' : section + '/', '← ' + (titles[section] || 'Colecciones'))}</p>
      ${page.type === 'artista' ? `<div class="play-artist-hero">
        <div class="play-artist-copy">
          ${page.profileImage ? `<img class="play-artist-avatar" src="${esc(page.profileImage)}" alt="">` : ''}
          <p class="play-kicker">Artista</p><h1>${esc(page.title)}</h1>
          ${page.description ? `<p>${esc(page.description)}</p>` : ''}
          ${page.links?.length ? `<div class="play-artist-links">${page.links.map(({ label, url }) =>
            `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`).join('')}</div>` : ''}
        </div>
        ${page.fullBodyImage ? `<img class="play-artist-figure" src="${esc(page.fullBodyImage)}" alt="">` : ''}
      </div>` : `<div class="play-detail-head ${page.type === 'serie' ? 'play-series-head' : ''}">
        ${page.coverImage || page.cover ? `<div class="play-cover">${coverImage(page, true, page.type === 'musica')}</div>` : ''}
        <div><p class="play-kicker">${labels[page.type]}</p><h1>${esc(page.title)}</h1>
        ${page.description ? `<p>${esc(page.description)}</p>` : ''}
        ${page.items ? `<p>${esc(page.type === 'serie' ? count(page.items.length, 'capítulo', 'capítulos') : albumContents(page))}</p>` : ''}
        ${page.episodes?.length ? `<a class="play-action" href="${url(page.episodes[0].path)}">Ver primer capítulo →</a>` : ''}</div>
      </div>`}
      ${page.episodes ? shelf('Capítulos', page.episodes) : ''}
      ${page.type === 'musica' ? `<section data-music-queue>${page.fullAlbum && page.items.length === 1
        ? `<h2>Escuchar el lanzamiento completo</h2>${itemButton(page.items[0], false)}`
        : `<h2>${page.sessions ? 'Sesiones' : 'Pistas'}</h2><ol class="play-tracks">${page.items.map(item => `<li>${itemButton(item, false)}</li>`).join('')}</ol>`}</section>` : ''}
      ${companionLinks(page)}
      ${shelf('Series', related.filter(item => item.type === 'serie'))}
      ${page.type === 'artista' ? artistCatalog(page) : shelf('Álbumes', related.filter(item => item.type === 'musica'))}
      ${page.type !== 'artista' && page.related && !related.length ? '<p>Todavía no hay obras publicadas.</p>' : ''}
      ${shelf('También en', parentHubs)}
    </article>`;
    return;
  }

  if (route === 'albumes/') return renderMusic();
  if (titles[section] && route === section + '/') {
    const entries = section === 'series' ? series : publishedHubs;
    const standalone = Array.from(pages.values()).filter(item => item.type === 'capitulo' && !item.work);
    const collections = section === 'colecciones';
    const layout = collections ? 'play-collections' : 'play-grid play-work-grid';
    content.innerHTML = `<h1 class="play-section-heading">${titles[section]}</h1>
      <div class="${layout}">${entries.map(collections ? collectionCard : tile).join('')}</div>
      ${collections && collectionsWithWorks.length === 1 ? shelf('Series de ' + esc(collectionsWithWorks[0].title), collectionsWithWorks[0].related.filter(item => item.type === 'serie')) : ''}
      ${collections && collectionsWithWorks.length === 1 ? shelf('Álbumes de ' + esc(collectionsWithWorks[0].title), collectionsWithWorks[0].related.filter(item => item.type === 'musica')) : ''}
      ${section === 'series' ? shelf('Capítulos independientes', standalone) : ''}`;
    return;
  }
  content.innerHTML = `<h1>Página no disponible</h1><p>${link('', 'Volver a PLAY')}</p>`;
}
