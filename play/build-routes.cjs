const fs = require('node:fs');
const path = require('node:path');
const { create } = require('./catalog-model.js');

const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/^\uFEFF/, '');
const json = name => JSON.parse(read(name));
const model = create(json('catalogo.json'), json('grupos.json'), json('editorial.json'));
const template = read('index.html');
const routes = new Map([
  ['series/', 'Series'], ['albumes/', 'Música'], ['colecciones/', 'Colecciones'], ['shorts/', 'Shorts'],
  ...Array.from([...model.pages, ...model.aliases], ([route, page]) => [route, page.title])
]);
const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

for (const [route, title] of routes) {
  if (!/^(?:[\w-]+\/)+$/.test(route)) throw Error('Ruta inválida: ' + route);
  const target = path.join(__dirname, route);
  fs.mkdirSync(target, { recursive: true });
  const html = template.replace('<title>SILENOS PLAY</title>', () => '<title>' + escape(title) + ' · SILENOS PLAY</title>');
  fs.writeFileSync(path.join(target, 'index.html'), html);
}
console.log(routes.size + ' rutas de PLAY generadas.');
