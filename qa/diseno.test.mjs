#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const excluded=new Set(['objetivos','backup','_nuevo_overview','datos_nuevos','GESTORSUBS','opina']);
const pages=['index.html',...fs.readdirSync(root,{withFileTypes:true})
  .filter(e=>e.isDirectory()&&!excluded.has(e.name)&&fs.existsSync(path.join(root,e.name,'index.html')))
  .map(e=>`${e.name}/index.html`).sort()];
const hub=fs.readFileSync(path.join(root,'hub.css'),'utf8');
let ok=0;
for(const page of pages){
  const html=fs.readFileSync(path.join(root,page),'utf8');
  const links=html.match(/<link\b[^>]*>/gi)||[];
  assert(links.some(link=>/\brel=["']stylesheet["']/.test(link)&&/\bhref=["']\/hub\.css["']/.test(link)),`${page}: falta /hub.css`);
  if(page!=='index.html')assert.match(html,/<header\b[^>]*\bclass=["'][^"']*\bhub-hero\b[^"']*["']/i,`${page}: falta header.hub-hero`);
  assert.doesNotMatch(html,/font-weight\s*:\s*[678]00\b/,`${page}: peso fuera de marca`);
  const css=(html.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi)||[]).join('\n');
  assert(!css.includes('-apple-system'),`${page}: fuente de sistema`);
  const definitions=new Set([...`${html}\n${hub}`.matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]));
  for(const [,token] of html.matchAll(/var\(\s*(--[\w-]+)/g))assert(definitions.has(token),`${page}: ${token} sin definir`);
  console.log(`  ✅ ${page}: enlace, cabecera, tipografía, y variables`);ok++;
}
assert.match(hub,/\.hub-hero\{[^}]*width:100%;max-width:none;[^}]*background:var\(--domma-blue\)/);
assert.match(hub,/--domma-blue:#1C296A/);
console.log(`\n${ok} OK · 0 KO (auditoría estática; no verifica geometría en navegador)`);
