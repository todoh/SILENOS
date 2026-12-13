'use strict';

function initMemoryPanel({ fields, retry, activeId, refreshLore }) {

  const $ = id => document.getElementById(id);
  const panel = $('memory-panel');
  const history = $('memory-history');
  const status = $('memory-status');
  const date = value => new Date(value).toLocaleString('es-ES');
  const captions = { proposed: 'Propuesto', consulted: 'Consultado', used: 'Uso confirmado por COMPA', expired: 'Caducado' };
  let view = 'sessions';
  let revision = 0;
  let voiceNames = new Map();
  let more = 25;

  function node(tag, text, parent) {
    const element = document.createElement(tag);
    element.textContent = text;
    parent?.append(element);
    return element;
  }

  function button(label, parent, click) {
    const item = node('button', label, parent);
    item.type = 'button';
    item.onclick = click;
    return item;
  }

  async function change(message, operation) {
    try { await operation(); status.textContent = message; }
    catch (error) { status.textContent = error.message || 'No se pudo completar la operación.'; }
  }

  function range() {
    const start = $('memory-from').value;
    const end = $('memory-to').value;
    const from = start ? new Date(start + 'T00:00:00').getTime() : undefined;
    const until = end ? new Date(end + 'T00:00:00') : null;
    if (until) until.setDate(until.getDate() + 1);
    const to = until ? until.getTime() - 1 : undefined;
    if (from != null && to != null && from > to) throw new Error('Elige una fecha final posterior a la inicial.');
    return { from, to };
  }

  function source(parent, id, index) {
    if (!id) return;
    button(index ? 'Ver fragmento ' + index : 'Ver conversación', parent, async () => {
      try {
        const record = (await silenosMemory.headers()).find(item => item.id === id);
        if (!record) { status.textContent = 'La conversación original no está disponible.'; return; }
        const entry = node('section', '', history);
        entry.tabIndex = -1;
        await conversation(record, entry, index);
        (entry.querySelector('[data-source]') ?? entry).focus();
      } catch { status.textContent = 'No se pudo abrir la conversación original.'; }
    });
  }

  async function conversation(record, container, target) {
    const lines = await silenosMemory.fragments(record.id);
    if (target) node('h3', date(record.startedAt), container);
    for (const note of record.notes ?? []) {
      const article = node('article', '', container);
      node('h4', 'Fragmentos ' + note.from + '–' + note.to, article);
      const edit = node('details', '', article);
      node('summary', 'Editar resumen', edit);
      const inputs = new Map();
      for (const [field, label] of Object.entries(fields)) {
        const text = note.fields[field];
        if (text) node('p', label + ' · ' + text, article);
        const caption = node('label', label, edit);
        const input = node('textarea', '', caption);
        input.value = text ?? '';
        input.rows = 2;
        input.maxLength = 1000;
        inputs.set(field, input);
      }
      button('Guardar corrección', edit, () => change('Resumen actualizado.', async () => {
        const updated = await silenosMemory.changeSession(record.id, value => {
          const current = value.notes.find(item => item.from === note.from && item.to === note.to && item.at === note.at);
          if (!current) return false;
          current.fields = Object.fromEntries([...inputs].map(([key, input]) => [key, input.value.trim()]));
        });
        if (!updated) throw new Error('El resumen ya no está disponible.');
        Object.assign(record, updated);
        container.replaceChildren();
        await conversation(record, container, target);
      }));
      button('Quitar resumen', edit, () => change('Resumen retirado.', async () => {
        await silenosMemory.changeSession(record.id, value => {
          value.notes = value.notes.filter(item => item.from !== note.from || item.to !== note.to || item.at !== note.at);
        });
        article.remove();
      }));
    }
    const transcript = node('details', '', container);
    const label = node('summary', 'Transcripción · ' + lines.length + ' fragmentos', transcript);
    function showLines() {
      if (transcript.children.length > 1) return;
      const list = node('ol', '', transcript);
      for (const line of lines) {
        const speaker = voiceNames.get(line.voiceId) ?? line.voice ?? line.speaker;
        const entry = node('li', speaker + ' · ' + line.text + (line.interrupted ? ' [interrumpido]' : ''), list);
        entry.value = line.index + 1;
        if (entry.value === target) { entry.tabIndex = -1; entry.dataset.source = ''; }
      }
    }
    transcript.addEventListener('toggle', () => { if (transcript.open) showLines(); });
    if (target) { transcript.open = true; showLines(); }
    if (!lines.length) label.textContent = 'Transcripción vacía';
    const remove = button('Borrar conversación', container, () => {
      if (record.id === activeId() || !confirm('¿Borrar la conversación y los recuerdos que proceden de ella?')) return;
      return change('Conversación borrada.', async () => { await silenosMemory.deleteSession(record.id); await refreshLore(); await render(); });
    });
    remove.disabled = record.id === activeId();
  }

  function loreItem(item, container) {
    const card = node('article', '', container);
    node('h3', item.title, card);
    if (item.retired) node('p', 'Retirado', card);
    node('p', date(item.updatedAt) + ' · ' + (voiceNames.get(item.scope.replace(/^voz:/, '')) ??
      (item.scope === 'local' ? 'Local' : 'Perfil de voz')), card).className = 'memory-entry-meta';
    node('p', item.summary, card);
    if (item.quote) node('blockquote', item.quote, card);
    source(card, item.callId, item.line);
    if (item.retired) return;
    const editor = node('details', '', card);
    node('summary', 'Corregir o retirar', editor);
    const label = node('label', 'Recuerdo', editor);
    const input = node('textarea', '', label);
    input.value = item.summary;
    input.maxLength = 1000;
    async function update(retired) {
      if (!retired && !input.value.trim()) throw new Error('Escribe la corrección antes de guardar.');
      await silenosMemory.human(memory => {
        const current = memory.lore.find(record => record.id === item.id);
        if (!current || current.retired) throw new Error('El recuerdo ya no está disponible.');
        current.versions ??= [];
        current.versions.push({ summary: current.summary, at: current.updatedAt, callId: current.callId, line: current.line });
        current.updatedAt = Date.now();
        current.retired = retired;
        if (!retired) current.summary = input.value.trim();
        return memory;
      });
      await refreshLore();
      await render();
    }
    button('Guardar corrección', editor, () => change('Recuerdo corregido.', () => update(false)));
    button('Olvidar recuerdo', editor, () => change('Recuerdo retirado.', () => update(true)));
    if (item.versions?.length) {
      const versions = node('details', '', card);
      node('summary', 'Versiones anteriores', versions);
      for (const version of item.versions) node('p', date(version.at) + ' · ' + version.summary, versions);
    }
  }

  async function render() {
    if (!panel.open) return;
    const requested = ++revision;
    try {
      const dates = range();
      const scope = $('memory-scope').value;
      const persona = $('memory-persona').value;
      const query = $('memory-query').value.trim();
      const inRange = at => (dates.from == null || at >= dates.from) && (dates.to == null || at <= dates.to);
      const all = await silenosMemory.headers();
      let records = all.filter(item => (!persona || (item.persona ?? 'normal') === persona))
        .sort((a, b) => b.startedAt - a.startedAt);
      const validIds = new Set(records.map(item => item.id));
      const output = document.createDocumentFragment();
      const matches = text => [...silenosMemory.words(query)].every(word => silenosMemory.words(text).has(word));
      if (scope && (view === 'stats' || view === 'sessions' && !query)) {
        const ids = await Promise.all(records.map(async record => (await silenosMemory.fragments(record.id))
          .some(line => silenosMemory.scopeOf(line) === scope && inRange(line.at)) ? record.id : null));
        const filtered = new Set(ids);
        records = records.filter(record => filtered.has(record.id));
      }
      if (view === 'sessions' && query) {
        const results = await silenosMemory.find({ query, scope, archive: true, ...dates, limit: 50 });
        for (const result of results.filter(item => validIds.has(item.sesion))) {
          const card = node('article', '', output);
          node('p', date(result.fecha) + ' · ' + (result.hablante ?? result.tipo), card).className = 'memory-entry-meta';
          node('p', result.texto ?? result.referencias.summary ?? '', card);
          source(card, result.sesion, result.fragmento ?? result.desdeFragmento);
        }
      } else if (view === 'sessions') {
        const matching = records.filter(item => item.startedAt <= (dates.to ?? Infinity) &&
          (item.endedAt ?? item.updatedAt) >= (dates.from ?? -Infinity));
        for (const record of matching.slice(0, more)) {
          const entry = node('details', '', output);
          node('summary', date(record.startedAt) + ' · ' + (record.persona ?? 'normal') + ' · ' + record.lineCount + ' fragmentos', entry);
          entry.addEventListener('toggle', () => {
            if (!entry.open || entry.children.length > 1) return;
            conversation(record, entry).catch(() => { status.textContent = 'No se pudo abrir la transcripción.'; });
          });
        }
        if (matching.length > more) button('Ver más conversaciones', output, () => { more += 25; render(); });
      } else if (view === 'lore') {
        const memory = await silenosMemory.human();
        for (const item of memory.lore.filter(item => (!scope || item.scope === scope) && (!persona || validIds.has(item.callId)) &&
          inRange(item.updatedAt) && matches(item.title + ' ' + item.summary)).sort((a, b) => b.updatedAt - a.updatedAt)) loreItem(item, output);
        for (const record of records) {
          for (const note of record.notes ?? []) {
            if (!note.fields.openThreads || scope && note.scope !== scope || !inRange(note.sourceAt ?? record.startedAt) || !matches(note.fields.openThreads)) continue;
            const card = node('article', '', output);
            node('h3', 'Pendiente · ' + date(note.sourceAt ?? record.startedAt), card);
            node('p', note.fields.openThreads, card);
            source(card, record.id, note.from);
            button('Marcar resuelto', card, () => change('Pendiente resuelto.', async () => {
              await silenosMemory.changeSession(record.id, value => {
                const current = value.notes.find(item => item.from === note.from && item.at === note.at);
                if (current) { current.resolvedThread = current.fields.openThreads; current.fields.openThreads = ''; }
              });
              card.remove();
            }));
          }
        }
      } else if (view === 'stats') {
        const days = new Map();
        const terms = new Map();
        const included = records.filter(item => inRange(item.startedAt) && matches((item.notes ?? []).map(note => note.fields.summary).join(' ')));
        for (const item of included) {
          const day = new Date(item.startedAt).toLocaleDateString('es-ES');
          const counts = days.get(day) ?? { calls: 0, seconds: 0, fragments: 0 };
          counts.calls++;
          counts.seconds += item.durationSeconds ?? Math.max(0, ((item.endedAt ?? item.updatedAt) - item.startedAt) / 1000);
          counts.fragments += item.lineCount;
          days.set(day, counts);
          const summaries = (item.notes ?? []).filter(note => !scope || note.scope === scope).map(note => note.fields.summary).join(' ');
          for (const word of silenosMemory.words(summaries)) if (word.length >= 5) terms.set(word, (terms.get(word) ?? 0) + 1);
        }
        for (const [day, value] of days) {
          const article = node('article', '', output);
          node('h3', day, article);
          node('p', value.calls + ' conversaciones · ' + Math.round(value.seconds / 60) + ' min · ' + value.fragments + ' fragmentos', article);
        }
        const recurring = [...terms].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).slice(0, 8);
        if (recurring.length) {
          const article = node('article', '', output);
          node('h3', 'Términos recurrentes en los resúmenes', article);
          const list = node('ul', '', article);
          for (const [word, count] of recurring) node('li', word + ' · ' + count + ' conversaciones', list);
        }
      } else {
        const events = await silenosMemory.events();
        const eligible = events.filter(item => validIds.has(item.sessionId) && inRange(item.at) && (!scope || item.scope === scope) &&
          matches(item.note)).sort((a, b) => b.at - a.at);
        if (eligible.length) {
          const used = eligible.filter(item => item.status === 'used').length;
          node('p', eligible.length + ' aportes · ' + used + ' usados por COMPA', output);
        }
        for (const event of eligible.slice(0, more)) {
          const card = node('article', '', output);
          node('h3', (captions[event.status] ?? 'Propuesto') + ' · ' + date(event.at), card);
          if (event.initiative) node('p', 'Iniciativa tras una pausa', card).className = 'memory-entry-meta';
          node('p', event.note, card);
          source(card, event.sessionId, event.line);
          if (event.previousMemory?.sessionId) source(card, event.previousMemory.sessionId, event.previousMemory.line);
          if (event.scope && event.title && event.memory) {
            node('p', event.title + ' · ' + event.memory, card);
            const promote = button('Guardar como recuerdo', card, () => change('Aporte guardado como recuerdo.', async () => {
              const item = await silenosMemory.remember({ sessionId: event.sessionId, line: event.line,
                scope: event.scope, title: event.title, summary: event.memory, explicit: true });
              if (!item) throw new Error('La fuente de este aporte ya no está disponible.');
              await refreshLore();
              promote.disabled = true;
            }));
          }
        }
        if (eligible.length > more) button('Ver más aportes', output, () => { more += 25; render(); });
      }
      if (requested !== revision || !panel.open) return;
      if (!output.childElementCount) node('p', 'No hay resultados para estos filtros.', output);
      history.replaceChildren(output);
    } catch (error) {
      if (requested === revision && panel.open) { history.replaceChildren(); status.textContent = error.message; }
    }
  }

  async function populateFilters() {
    const scope = $('memory-scope');
    const recallProfile = $('memory-recall-profile');
    try {
      const { listVoices } = await import('./voces-engine.mjs');
      voiceNames = new Map(listVoices().map(item => [item.id, item.name]));
      for (const select of [scope, recallProfile]) {
        const chosen = select.value;
        select.length = select === recallProfile ? 3 : 2;
        for (const [id, name] of voiceNames) node('option', name, select).value = 'voz:' + id;
        select.value = [...select.options].some(option => option.value === chosen) ? chosen : '';
      }
    } catch { voiceNames = new Map(); }
    const modes = $('memory-persona');
    const current = modes.value;
    modes.length = 1;
    for (const { dataset, textContent } of document.querySelectorAll('#mode-panel [data-mode]')) {
      node('option', textContent, modes).value = dataset.mode;
    }
    modes.value = current;
  }

  $('memory-toggle').onclick = () => {
    panel.showModal();
    populateFilters().finally(render);
  };
  $('memory-close').onclick = () => panel.close();
  $('memory-filters').onsubmit = event => { event.preventDefault(); more = 25; render(); };
  for (const control of panel.querySelectorAll('[data-memory-view]')) {
    control.onclick = () => {
      view = control.dataset.memoryView;
      more = 25;
      for (const item of panel.querySelectorAll('[data-memory-view]')) item.setAttribute('aria-pressed', String(item === control));
      render();
    };
  }
  $('retry-memory').onclick = retry;
  $('memory-export').onclick = () => change('Copia de Memoria exportada.', async () => {
    const copy = await silenosMemory.backup();
    const url = URL.createObjectURL(new Blob([JSON.stringify(copy)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'silenos-memoria.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const file = $('memory-file');
  $('memory-import').onclick = () => file.click();
  file.onchange = async () => {
    const selected = file.files[0];
    file.value = '';
    if (!selected) return;
    try {
      const added = await silenosMemory.restore(JSON.parse(await selected.text()));
      await refreshLore();
      status.textContent = 'Copia importada · ' + added + ' conversaciones añadidas.';
      await render();
    } catch (error) { status.textContent = error.message || 'No se pudo importar la copia.'; }
  };
  return { render };
}
