export const area = (label, sample, accept = "") => ({label, sample, accept, type:"area"});
export const field = (label, sample = "", type = "text") => ({label, sample, type});
export const select = (label, sample, choices) => ({label, sample, choices, type:"select"});
export const result = (text, name = "resultado.txt", extra = {}) => ({text, name, ...extra});
export const json = (value, extra) => result(JSON.stringify(value,null,2),"resultado.json",extra);
export const lines = value => value.split(/\r?\n/);
export const bytes = value => new TextEncoder().encode(value);
export const html = value => String(value).replace(/[&<>"']/g,char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
export const utf8 = value => new TextDecoder("utf-8",{fatal:true}).decode(value);
export const binary = value => Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")), char=>char.charCodeAt(0));
export function base64(value) {
  let text = "";
  for(let offset=0;offset<value.length;offset+=8192) text += String.fromCharCode(...value.subarray(offset,offset+8192));
  return btoa(text);
}
export function webURL(value) {
  const url = new URL(value.trim());
  if (!["http:","https:"].includes(url.protocol) || url.username || url.password) throw Error("Introduce una URL HTTP o HTTPS absoluta sin credenciales.");
  return url;
}
export function items(value) { return lines(value).map(line=>line.trim()).filter(Boolean); }
export function zip(entries) {
  if (!globalThis.fflate) throw Error("No se pudo cargar el módulo ZIP.");
  return globalThis.fflate.zipSync(Object.fromEntries(Object.entries(entries).map(([name,value])=>[name,bytes(value)])));
}

