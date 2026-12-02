(function () {
  const base = '/play/';
  const slug = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const sections = { serie: 'series', musica: 'albumes' };
  const collections = { personaje: 'personajes', saga: 'sagas', artista: 'artistas' };
  const number = title => Number(title.match(/\b(?:cap(?:[íi]tulo)?\.?|episodio|track|pista)\s*0*(\d+)/i)?.[1]) || Infinity;
  const volume = title => Number(title.match(/\bvol\.?\s*(\d+)/i)?.[1]) || Infinity;

  function create(catalog, groups, editorial) {
    const pages = new Map();
    const works = groups.filter(group => sections[group.type]).map(group => {
      const key = group.slug || slug(group.name);
      const path = sections[group.type] + '/' + key + '/';
      const source = catalog.filter(item => item.type === group.type && item.collection === group.name);
      const items = [...new Map(source.map(item => [item.id, item])).values()];
      const position = group.sessions ? volume : number;
      items.sort((a, b) => position(a.title) - position(b.title));
      const work = { ...group, path, title: group.name, items, cover: group.cover || items[0]?.id };
      pages.set(path, work);
      if (group.type === 'serie') {
        work.episodes = items.map(item => {
          const episode = { ...item, type: 'capitulo', work, path: path + item.id + '/' };
          pages.set(episode.path, episode);
          return episode;
        });
      }
      return work;
    });
    const assigned = new Set(works.flatMap(work => work.items.map(item => item.type + ':' + item.collection + ':' + item.id)));
    const loose = catalog.filter(item => sections[item.type] &&
      !assigned.has(item.type + ':' + item.collection + ':' + item.id));
    const standalone = new Map(loose.filter(item => item.type === 'serie').map(item => [item.id, item]));
    for (const item of standalone.values()) {
      const path = 'capitulos/' + item.id + '/';
      pages.set(path, { ...item, type: 'capitulo', item, path });
    }
    const hubs = editorial.portadas.map(hub => {
      const path = collections[hub.type] + '/' + hub.slug + '/';
      const related = hub.obras.map(key => pages.get(key + '/')).filter(Boolean);
      const page = { ...hub, path, related, cover: hub.cover || related[0]?.cover };
      pages.set(path, page);
      return page;
    });
    const aliases = new Map();
    for (const [from, to] of Object.entries(editorial.rutasAnteriores || {})) {
      const target = pages.get(to);
      if (target && !pages.has(from)) aliases.set(from, target);
    }

    const companions = new Map();
    for (const [first, second] of editorial.vinculos || []) {
      if (!pages.has(first) || !pages.has(second)) continue;
      for (const [from, to] of [[first, second], [second, first]]) {
        if (!companions.has(from)) companions.set(from, []);
        companions.get(from).push(pages.get(to));
      }
    }

    return { works, hubs, pages, aliases, companions, loose, featured: pages.get(editorial.destacado) };
  }

  const model = { base, create };
  if (typeof module !== 'undefined') module.exports = model;
  else window.PlayCatalog = model;
})();
