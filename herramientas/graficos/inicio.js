"use strict";

{
  const host = document.querySelector("#grafico");
  const id = document.documentElement.dataset.tool;
  const tool = G[id];
  const make = (tag,text,cls) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const controls = make("div",null,"g-panel");
  const panel = make("div",null,"g-panel");
  const fields = make("div",null,"g-fields");
  const previewLink = make("a","Ir a la vista previa","g-jump");
  const settingsLink = make("a","Volver a los ajustes","g-jump");
  controls.id = "ajustes";
  panel.id = "vista-previa";
  previewLink.href = "#vista-previa";
  settingsLink.href = "#ajustes";
  const stage = make("div",null,"g-stage");
  const status = make("p",null,"g-status");
  status.setAttribute("role","status");
  const buttons = make("div",null,"g-actions");
  const code = make("details",null,"g-code");
  const codeLabel = make("label","Código SVG");
  const output = make("textarea");
  output.readOnly = true;
  output.rows = 6;
  codeLabel.append(output);
  code.append(make("summary","Ver código SVG"),codeLabel);
  const original = make("details");
  const originalStage = make("div",null,"g-stage g-original");
  original.append(make("summary","Ver original"),originalStage);
  original.hidden = true;
  panel.append(make("h2","Vista previa"),stage,status,buttons,original,code,settingsLink);
  controls.append(make("h2",tool.heading || "Ajustes"),make("p",tool.help),previewLink,fields);
  host.append(controls,panel);

  const values = {};
  const inputs = {};
  let revision = 0;
  let result = null;
  let frame = 0;
  let pointer = null;
  const state = structuredClone(tool.state || {});
  const say = (message="",error=false) => {
    status.textContent = message;
    status.toggleAttribute("data-error",error);
  };
  function button(name, run, primary=false, destination=buttons) {
    const el = make("button",name,primary ? "g-primary" : "");
    el.type = "button";
    el.addEventListener("click", async () => {
      try { await run(); } catch (error) { say(error.message,true); }
    });
    destination.append(el);
    return el;
  }
  function set(key,value) {
    values[key] = value;
    if (!inputs[key]) return;
    if (inputs[key].type === "checkbox") inputs[key].checked = value;
    else inputs[key].value = value;
    if (inputs[key].nextElementSibling?.tagName === "OUTPUT") inputs[key].nextElementSibling.value = value;
  }
  function read(field, input) {
    if (field.type === "file") return [...input.files];
    if (field.type === "checkbox") return input.checked;
    if (!["range","number"].includes(field.type)) return input.value;
    return Math.min(field.args[1], Math.max(field.args[0], input.valueAsNumber || 0));
  }
  const context = {
    state, values, set, stage, say, inputs,
    render() {
      revision++;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(render);
    },
    async png() {
      const image = await imageFrom(new Blob([result.svg],{type:"image/svg+xml"}));
      const canvas = document.createElement("canvas");
      const box = viewBox(safeSVG(result.svg));
      const scale = 1200 / Math.max(box[2],box[3]);
      canvas.width = Math.max(1,Math.round(box[2]*scale));
      canvas.height = Math.max(1,Math.round(box[3]*scale));
      canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      if (!blob) throw Error("No se pudo crear el PNG.");
      download(id + ".png",blob);
    }
  };
  const save = button("Descargar SVG",() => download(id + ".svg",result.svg),true);
  const copy = button("Copiar SVG",async () => {
    try {
      await navigator.clipboard.writeText(result.svg);
      say("SVG copiado.");
    } catch {
      code.open = true;
      output.focus();
      output.select();
      say("El código está seleccionado para copiarlo.");
    }
  });
  const extras = (tool.exports || []).map(item => button(item.name,() => item.run(context,result)));
  async function render() {
    const current = revision;
    try {
      const next = await tool.render({...values},context);
      if (current !== revision) return;
      result = typeof next === "string" ? {svg:next} : next;
      if (!result?.svg) throw Error(result?.message || "Añade contenido para generar el SVG.");
      const source = result.preview || result.svg;
      if (tool.draw) {
        stage.replaceChildren(scopedIds(safeSVG(source),"grafico-vista"));
      } else {
        const image = make("img");
        image.alt = "Resultado gráfico";
        const url = URL.createObjectURL(new Blob([source],{type:"image/svg+xml"}));
        image.onload = image.onerror = () => URL.revokeObjectURL(url);
        image.src = url;
        stage.replaceChildren(image);
      }
      original.hidden = !result.original;
      if (result.original) {
        const image = make("img");
        image.alt = "Gráfico original";
        const url = URL.createObjectURL(new Blob([result.original],{type:"image/svg+xml"}));
        image.onload = image.onerror = () => URL.revokeObjectURL(url);
        image.src = url;
        originalStage.replaceChildren(image);
      }
      output.value = result.svg;
      say(result.message || "");
      for (const el of [save,copy,...extras]) el.disabled = false;
    } catch (error) {
      if (current !== revision) return;
      stage.replaceChildren();
      original.hidden = true;
      result = null;
      output.value = "";
      for (const el of [save,copy,...extras]) el.disabled = true;
      say(error.message,true);
    }
  }
  for (const field of tool.fields || []) {
    if (field.run) {
      button(field.name,async () => { await field.run(context); context.render(); },false,fields);
      continue;
    }
    const wrapper = make("label",field.name);
    const input = make(field.type === "textarea" || field.type === "select" ? field.type : "input");
    inputs[field.id] = input;
    values[field.id] = field.value;
    if (input.tagName === "INPUT") input.type = field.type;
    if (["range","number"].includes(field.type)) [input.min,input.max,input.step] = field.args;
    if (field.type === "file") [input.accept,input.multiple] = field.args;
    else if (field.type === "checkbox") input.checked = field.value;
    else {
      if (field.type === "select") for (const option of field.args) input.add(new Option(option,option));
      input.value = field.value;
    }
    if (field.type === "textarea") input.rows = 5;
    if (field.type === "text") input.maxLength = 500;
    wrapper.append(input);
    const counter = field.type === "range" ? make("output",String(field.value)) : null;
    if (counter) wrapper.append(counter);
    fields.append(wrapper);
    input.addEventListener(["file","checkbox","select"].includes(field.type) ? "change" : "input", async () => {
      values[field.id] = read(field,input);
      if (counter) counter.value = values[field.id];
      if (field.type === "file") revision++;
      try {
        const changed = tool.change?.(field.id,context);
        if (changed) await changed;
        context.render();
      } catch (error) { say(error.message,true); }
    });
  }
  if (tool.draw) {
    stage.dataset.draw = "";
    const coords = event => {
      const drawing = stage.querySelector("svg");
      const matrix = drawing?.getScreenCTM();
      if (!matrix) return null;
      const p = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      return [p.x,p.y];
    };
    stage.addEventListener("pointerdown",event => {
      if (event.button !== 0 || pointer !== null) return;
      const p = coords(event);
      if (!p) return;
      pointer = event.pointerId;
      stage.setPointerCapture(event.pointerId);
      tool.draw("down",p,context);
      context.render();
    });
    stage.addEventListener("pointermove",event => {
      if (pointer !== event.pointerId) return;
      const p = coords(event);
      if (p && tool.draw("move",p,context)) context.render();
    });
    for (const event of ["pointerup","pointercancel"]) stage.addEventListener(event,e => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      if (event === "pointercancel") state.draft = null;
      tool.draw("up",event === "pointercancel" ? null : coords(e),context);
      context.render();
    });
  }
  tool.start?.(context);
  for (const el of [save,copy,...extras]) el.disabled = true;
  context.render();
}
