const silenosMemory = (() => {
  'use strict';

  const format = 'silenos-memoria-v1';
  const stores = ['sessions', 'fragments', 'journal', 'alma'];
  let database;
  let humanMigration;

  function open() {
    if (database) return database;
    database = new Promise((resolve, reject) => {
      let blocked = false;
      const request = indexedDB.open('silenos-compa-memory', 3);
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Cierra las otras pestañas de Silenos para actualizar Memoria.'));
      };
      request.onupgradeneeded = event => {
        const db = request.result;
        const transaction = request.transaction;
        const sessions = db.objectStoreNames.contains('sessions') ? transaction.objectStore('sessions')
          : db.createObjectStore('sessions', { keyPath: 'id' });
        const fragments = event.oldVersion < 2 ? db.createObjectStore('fragments', { keyPath: ['sessionId', 'index'] })
          : transaction.objectStore('fragments');
        fragments.createIndex('byScopeDate', ['scopeKey', 'at']);
        if (event.oldVersion === 2) {
          const cursor = fragments.openCursor();
          cursor.onsuccess = () => {
            const entry = cursor.result;
            if (!entry) return;
            entry.update({ ...entry.value, scopeKey: scopeOf(entry.value) });
            entry.continue();
          };
          return;
        }
        fragments.createIndex('bySession', 'sessionId');
        fragments.createIndex('byDate', 'at');
        db.createObjectStore('journal');
        db.createObjectStore('alma', { keyPath: 'id' }).createIndex('bySession', 'sessionId');
        const cursor = sessions.openCursor();
        cursor.onsuccess = () => {
          const entry = cursor.result;
          if (!entry) return;
          const { lines = [], ...header } = entry.value;
          lines.forEach((line, index) => fragments.put({ ...line, sessionId: header.id, index, scopeKey: scopeOf(line) }));
          entry.update({ ...header, lineCount: lines.length });
          entry.continue();
        };
      };
      request.onsuccess = () => {
        if (blocked) { request.result.close(); return; }
        request.result.onversionchange = () => {
          request.result.close();
          database = null;
        };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
    }).catch(error => { database = null; throw error; });
    return database;
  }

  async function transaction(names, mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(names, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? new Error('No se pudo completar la operación de memoria.'));
      try {
        action(Object.fromEntries(names.map(name => [name, tx.objectStore(name)])), value => { result = value; });
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  }

  function read(name, get) {
    return transaction([name], 'readonly', (tables, done) => {
      const request = get(tables[name]);
      request.onsuccess = () => done(request.result);
    });
  }

  function headers() { return read('sessions', store => store.getAll()); }
  function fragments(id) { return read('fragments', store => store.index('bySession').getAll(id)); }
  function events(id) {
    return read('alma', store => id ? store.index('bySession').getAll(id) : store.getAll());
  }

  function writeCapture(record, lines) {
    return transaction(['sessions', 'fragments'], 'readwrite', (tables) => {
      const existing = tables.sessions.get(record.id);
      existing.onsuccess = () => {
        const old = existing.result;
        tables.sessions.put({ ...old, ...record, notes: old?.notes ?? [], processed: old?.processed ?? 0 });
        for (const line of lines) tables.fragments.put({ ...line, scopeKey: scopeOf(line) });
      };
    });
  }

  function changeSession(id, edit) {
    return transaction(['sessions'], 'readwrite', ({ sessions }, done) => {
      const existing = sessions.get(id);
      existing.onsuccess = () => {
        const value = existing.result;
        if (!value || edit(value) === false) return;
        sessions.put(value);
        done(value);
      };
    });
  }

  function deleteRelated(store, id) {
    const request = store.index('bySession').openCursor(id);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
  }

  async function deleteSession(id) {
    await migrateHuman();
    return transaction(stores, 'readwrite', (tables) => {
      tables.sessions.delete(id);
      deleteRelated(tables.fragments, id);
      const affected = new Map();
      const scan = tables.alma.openCursor();
      scan.onsuccess = () => {
        const cursor = scan.result;
        if (!cursor) {
          for (const [sessionId, notes] of affected) {
            const readSession = tables.sessions.get(sessionId);
            readSession.onsuccess = () => {
              const session = readSession.result;
              if (!session) return;
              session.notes = session.notes.filter(note => !notes.has(note.almaId));
              tables.sessions.put(session);
            };
          }
          return;
        }
        const event = cursor.value;
        if (event.sessionId === id || event.previousMemory?.sessionId === id) {
          cursor.delete();
          if (event.sessionId !== id) {
            const notes = affected.get(event.sessionId) ?? new Set();
            notes.add(event.id);
            affected.set(event.sessionId, notes);
          }
        }
        cursor.continue();
      };
      const request = tables.journal.get('humano');
      request.onsuccess = () => {
        const memory = request.result;
        if (!memory) return;
        memory.lore = memory.lore.filter(item => item.callId !== id);
        for (const item of memory.lore) {
          if (item.versions) item.versions = item.versions.filter(version => version.callId !== id);
        }
        memory.closeness = Object.fromEntries(Object.entries(memory.closeness).filter(([, value]) => value.callId !== id));
        tables.journal.put(memory, 'humano');
      };
    });
  }

  function legacyHuman() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('silenos-compa-humano', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('memory');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('memory', 'readonly');
        const value = tx.objectStore('memory').get('humano');
        tx.oncomplete = () => { db.close(); resolve(value.result); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }

  function migrateHuman() {
    humanMigration ??= read('journal', store => store.get('humano')).then(async existing => {
      if (existing) return;
      const legacy = await legacyHuman();
      await transaction(['journal'], 'readwrite', ({ journal }) => {
        const request = journal.get('humano');
        request.onsuccess = () => {
          if (!request.result) journal.put(legacy ?? { lore: [], closeness: {} }, 'humano');
        };
      });
    }).catch(error => { humanMigration = null; throw error; });
    return humanMigration;
  }

  async function human(edit) {
    await migrateHuman();
    return transaction(['journal'], edit ? 'readwrite' : 'readonly', ({ journal }, done) => {
      const request = journal.get('humano');
      request.onsuccess = () => {
        let value = request.result ?? { lore: [], closeness: {} };
        if (edit) {
          try { value = edit(value); }
          catch { journal.transaction.abort(); return; }
          journal.put(value, 'humano');
        }
        done(value);
      };
    });
  }

  function writeAlma(event) {
    return transaction(['sessions', 'alma'], 'readwrite', ({ sessions, alma }, done) => {
      const parent = sessions.get(event.sessionId);
      function put() {
        alma.put(event);
        const record = parent.result;
        if (event.status === 'proposed' && (event.summary || event.pending) && !record.notes.some(note => note.almaId === event.id)) {
          record.notes.push({ almaId: event.id, from: event.line, to: event.line, at: event.at, sourceAt: event.sourceAt,
            scope: event.scope, fields: { summary: event.summary, openThreads: event.pending } });
          sessions.put(record);
        }
        done(true);
      }
      parent.onsuccess = () => {
        if (!parent.result) return;
        const source = event.previousMemory?.sessionId;
        if (!source || source === event.sessionId) { put(); return; }
        const evidence = sessions.get(source);
        evidence.onsuccess = () => { if (evidence.result) put(); };
      };
    });
  }

  async function remember({ sessionId, line, scope, title, summary, replaceId, explicit = false }) {
    await migrateHuman();
    title = typeof title === 'string' ? title.trim().slice(0, 100) : '';
    summary = typeof summary === 'string' ? summary.trim().slice(0, 500) : '';
    if (!scope || !title || !summary || !Number.isSafeInteger(line) || line < 1) return null;
    return transaction(['fragments', 'journal'], 'readwrite', ({ fragments: store, journal }, done) => {
      const source = store.get([sessionId, line - 1]);
      source.onsuccess = () => {
        const evidence = source.result;
        if (evidence?.speaker !== 'usuario' || scopeOf(evidence) !== scope) return;
        const request = journal.get('humano');
        request.onsuccess = () => {
          const value = request.result;
          const sameTitle = entry => entry.scope === scope && entry.title.localeCompare(title, 'es', { sensitivity: 'base' }) === 0;
          const existing = replaceId ? value.lore.find(entry => entry.id === replaceId && entry.scope === scope) : value.lore.find(sameTitle);
          if (replaceId && !existing || existing?.retired && !explicit) return;
          if (existing && existing.summary === summary && !existing.retired) { done(existing); return; }
          const item = existing ?? { id: crypto.randomUUID(), scope, firstAt: evidence.at, versions: [], keys: [] };
          if (existing) {
            item.versions ??= [];
            item.versions.push({ summary: item.summary, at: item.updatedAt, callId: item.callId, line: item.line });
          }
          Object.assign(item, { title, summary, updatedAt: Date.now(), callId: sessionId, line, quote: evidence.text.slice(0, 500), retired: false });
          if (!existing) value.lore.push(item);
          journal.put(value, 'humano');
          done(item);
        };
      };
    });
  }

  function scopeOf(line) {
    if (line?.speaker === 'Silenos') return !line.interrupted && line.replyScope || '';
    if (line?.speaker !== 'usuario') return '';
    if (line.voiceId && !line.voicePending && !/^Voz [1-9]\d*$/i.test(line.voice)) return 'voz:' + line.voiceId;
    if (line.source === 'texto' || !line.voice && !line.voicePending) return 'local';
    return '';
  }

  const stop = new Set('para como que cual cuando donde quien por una unos las los con del por sobre sin entre esta esto este dije dijo dijimos ayer hoy antes durante hablado hablamos recuerdo recuerdas'.split(' '));
  function words(value) {
    const normalized = String(value ?? '').toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
    return new Set((normalized.match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter(word => !stop.has(word)));
  }

  function intervalSamples(from, to) {
    const samples = new Map();
    const width = Math.max(1, (to - from + 1) / 12);
    return {
      add(item) {
        const bucket = Math.floor((item.fecha - from) / width);
        if (!samples.has(bucket) || samples.get(bucket).fecha < item.fecha) samples.set(bucket, item);
      },
      includeIn(items, limit) {
        return [...new Set([...samples.values(), ...items])].slice(0, limit);
      }
    };
  }

  function currentConversation(lines, { turn, lastUserLine, query, from, to, limit = 8, spread = false }) {
    const groups = [];
    for (const line of lines) {
      const earlierSegment = line.speaker === 'usuario' && line.turn === turn && lastUserLine?.turn === turn &&
        Number.isInteger(line.voiceSegment) && Number.isInteger(lastUserLine.voiceSegment) &&
        line.voiceSegment < lastUserLine.voiceSegment && line.index < lastUserLine.index;
      if ((!earlierSegment && line.turn >= turn) || from != null && line.at < from || to != null && line.at > to) continue;
      // Only include COMPA's text once its audio has actually been played.
      if (line.speaker === 'Silenos' && (line.interrupted || !Object.hasOwn(line, 'replyScope'))) continue;
      const previous = groups.at(-1);
      const name = line.speaker === 'Silenos' ? 'COMPA' : line.voice ?? 'Usuario';
      if (previous?.turn === line.turn && previous.hablante === name && previous.segment === line.voiceSegment &&
          previous.hastaFragmento === line.index && previous.texto.length + line.text.trim().length < 650) {
        previous.texto = (previous.texto + ' ' + line.text.trim()).slice(0, 650);
        previous.hastaFragmento = line.index + 1;
      } else {
        groups.push({ fuente: 'llamada_actual', hablante: name, texto: line.text.trim().slice(0, 650),
          fecha: line.at, desdeFragmento: line.index + 1, hastaFragmento: line.index + 1,
          turn: line.turn, segment: line.voiceSegment, usuario: line.speaker === 'usuario' });
      }
    }
    const clean = ({ turn, segment, usuario, ...item }) => ({ ...item, fecha: new Date(item.fecha).toISOString() });
    const terms = words(query);
    let recent = groups.slice(-limit);
    if (!terms.size && spread && groups.length > limit) {
      const sampler = intervalSamples(from, to);
      for (const item of groups) sampler.add(item);
      recent = sampler.includeIn(recent.reverse(), limit).sort((a, b) => a.desdeFragmento - b.desdeFragmento);
    }
    if (!terms.size) return { recuerdos: recent.map(clean), tieneIntervenciones: groups.some(item => item.usuario) };
    const matches = groups.flatMap(item => {
      const tokens = words(item.texto);
      const score = [...terms].filter(word => tokens.has(word)).length;
      return score ? [{ item, score }] : [];
    }).sort((a, b) => b.score - a.score || b.item.desdeFragmento - a.item.desdeFragmento)
      .slice(0, limit).sort((a, b) => a.item.desdeFragmento - b.item.desdeFragmento).map(entry => clean(entry.item));
    return { recuerdos: matches, tieneIntervenciones: groups.some(item => item.usuario),
      ...(matches.length ? {} : { contextoReciente: recent.map(clean) }) };
  }

  async function find({ query, scope, from, to, sessionId, excludeSessionId, limit = 8, archive = false, onlyFragments = false,
    spread = false }) {
    const terms = words(String(query ?? '').slice(0, 240));
    if ((!terms.size && from == null && to == null && !sessionId) || !archive && !scope) return [];
    const unassigned = scope === 'sin_identificar';
    const scopeKey = unassigned ? '' : scope;
    const sampler = spread && !terms.size ? intervalSamples(from, to) : null;
    const score = text => {
      const tokens = words(text);
      return [...terms].filter(word => tokens.has(word)).length;
    };
    const [results, records, privateMemory] = await Promise.all([
      transaction(['fragments'], 'readonly', ({ fragments: store }, done) => {
        const min = from ?? -8.64e15;
        const max = to ?? 8.64e15;
        const index = sessionId ? 'bySession' : scope ? 'byScopeDate' : 'byDate';
        const range = sessionId ? IDBKeyRange.only(sessionId) : scope ? IDBKeyRange.bound([scopeKey, min], [scopeKey, max])
          : IDBKeyRange.bound(min, max);
        const request = store.index(index).openCursor(range, 'prev');
        const matches = [];
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) { done(matches); return; }
          const line = cursor.value;
          const inScope = unassigned ? line.speaker === 'usuario' && !line.voicePending && !scopeOf(line) : scopeOf(line) === scope;
          if (excludeSessionId !== line.sessionId && (archive && !scope || inScope) && (!spread || !line.interrupted) &&
              (from == null || line.at >= from) && (to == null || line.at <= to)) {
            const relevance = score(line.text);
            if (relevance || !terms.size) {
              const fragment = { tipo: 'fragmento', score: relevance, fecha: line.at, sesion: line.sessionId,
                fragmento: line.index + 1, hablante: line.voice ?? line.speaker, texto: line.text.slice(0, 650) };
              matches.push(fragment);
              sampler?.add(fragment);
              matches.sort((a, b) => b.score - a.score || b.fecha - a.fecha);
              if (matches.length > limit) matches.pop();
            }
          }
          cursor.continue();
        };
      }),
      onlyFragments ? [] : headers(), onlyFragments ? { lore: [] } : human()
    ]);
    const inRange = at => (from == null || at >= from) && (to == null || at <= to);
    for (const record of records) {
      if (record.id === excludeSessionId || sessionId && record.id !== sessionId) continue;
      for (const note of record.notes ?? []) {
        const at = note.sourceAt ?? record.startedAt;
        if (!(archive && !scope) && note.scope !== scopeKey || !inRange(at)) continue;
        const relevance = score(Object.values(note.fields).join(' '));
        if (relevance || !terms.size) results.push({ tipo: 'resumen', origen: note.almaId ? 'ALMA' : note.extract ? 'extracto' : undefined, score: relevance, fecha: at,
          sesion: record.id, desdeFragmento: note.from, hastaFragmento: note.to, referencias: note.fields });
      }
    }
    for (const item of privateMemory.lore) {
      if (!(archive && !scope) && item.scope !== scope || item.retired || excludeSessionId && item.callId === excludeSessionId ||
          sessionId && item.callId !== sessionId || !inRange(item.updatedAt)) continue;
      const relevance = score([item.title, item.summary, ...item.keys].join(' '));
      if (relevance || !terms.size) results.push({ tipo: 'recuerdo', score: relevance, fecha: item.updatedAt,
        id: item.id, sesion: item.callId, fragmento: item.line, titulo: item.title, texto: item.summary });
    }
    results.sort((a, b) => b.score - a.score || b.fecha - a.fecha);
    return (sampler ? sampler.includeIn(results, limit) : results.slice(0, limit))
      .map(({ score: ignored, ...item }) => ({ ...item, fecha: new Date(item.fecha).toISOString() }));
  }

  async function backup() {
    await migrateHuman();
    return transaction(stores, 'readonly', (tables, done) => {
      const copy = { format };
      done(copy);
      for (const name of stores) {
        const request = name === 'journal' ? tables[name].get('humano') : tables[name].getAll();
        request.onsuccess = () => { copy[name] = request.result; };
      }
    });
  }

  async function restore(copy) {
    const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
    const id = value => typeof value === 'string' && value.length > 0 && value.length <= 160;
    const natural = value => Number.isSafeInteger(value) && value >= 0;
    const date = value => Number.isFinite(value) && Math.abs(value) <= 8.64e15;
    const note = value => object(value) && natural(value.from) && natural(value.to) && value.to >= value.from &&
      object(value.fields) && Object.values(value.fields).every(text => typeof text === 'string');
    if (copy?.format !== format || !Array.isArray(copy.sessions) || !Array.isArray(copy.fragments) ||
        !Array.isArray(copy.alma) || !object(copy.journal) || !Array.isArray(copy.journal.lore) || !object(copy.journal.closeness) ||
        !copy.sessions.every(item => object(item) && id(item.id) && date(item.startedAt) && date(item.updatedAt) &&
          natural(item.lineCount) && natural(item.processed) && Array.isArray(item.notes) && item.notes.every(note)) ||
        !copy.fragments.every(item => object(item) && id(item.sessionId) && natural(item.index) && date(item.at) &&
          (item.speaker === 'usuario' || item.speaker === 'Silenos') && typeof item.text === 'string') ||
        !copy.alma.every(item => object(item) && id(item.id) && id(item.sessionId) && date(item.at) && typeof item.note === 'string') ||
        !copy.journal.lore.every(item => object(item) && id(item.id) && typeof item.scope === 'string' &&
          typeof item.title === 'string' && typeof item.summary === 'string' && date(item.updatedAt) &&
          Array.isArray(item.keys) && item.keys.every(key => typeof key === 'string'))) {
      throw new Error('La copia de Memoria tiene un formato incompatible.');
    }
    const sessions = new Map(copy.sessions.map(item => [item.id, item]));
    const keys = new Map();
    for (const line of copy.fragments) {
      const parent = sessions.get(line.sessionId);
      const indices = keys.get(line.sessionId) ?? new Set();
      if (!parent || line.index >= parent.lineCount || indices.has(line.index)) throw new Error('La copia contiene fragmentos inválidos.');
      indices.add(line.index);
      keys.set(line.sessionId, indices);
    }
    if (sessions.size !== copy.sessions.length || copy.sessions.some(item => (keys.get(item.id)?.size ?? 0) !== item.lineCount) ||
        copy.alma.some(item => !sessions.has(item.sessionId))) throw new Error('La copia contiene conversaciones incompletas.');
    await migrateHuman();
    return transaction(stores, 'readwrite', (tables, done) => {
      const request = tables.sessions.getAllKeys();
      request.onsuccess = () => {
        const existing = new Set(request.result);
        const added = copy.sessions.filter(item => !existing.has(item.id));
        for (const item of added) tables.sessions.add(item);
        for (const line of copy.fragments) if (!existing.has(line.sessionId)) tables.fragments.put({ ...line, scopeKey: scopeOf(line) });
        for (const event of copy.alma) if (!existing.has(event.sessionId)) tables.alma.put(event);
        done(added.length);
      };
      const memory = tables.journal.get('humano');
      memory.onsuccess = () => {
        const existing = memory.result;
        const known = new Set(existing.lore.map(item => item.id));
        tables.journal.put({ lore: [...existing.lore, ...copy.journal.lore.filter(item => !known.has(item.id))],
          closeness: { ...copy.journal.closeness, ...existing.closeness } }, 'humano');
      };
    });
  }

  return { headers, fragments, events, writeCapture, changeSession, deleteSession, human, remember, writeAlma,
    scopeOf, words, currentConversation, find, backup, restore };
})();
