// Troca por "[nome]" qualquer nome de participante que tenha ido parar nos logs.
//
//   node tools/limpar-nomes.js                    -> SIMULA: so conta quantas linhas mudariam
//   node tools/limpar-nomes.js --aplicar          -> grava a limpeza
//   node tools/limpar-nomes.js --aplicar Maria "Joao Silva"
//                                                 -> alem dos nomes guardados em data/gates.json, tambem limpa estes
//
// Varre data/sessions/*.jsonl e data/arquivo/**/*.jsonl, em todos os campos de texto (menos "type").
// Cada palavra do nome vira "[nome]" (sem diferenciar maiusculas/acentos; "da", "de", "do"... ficam de fora).
// Nao imprime os nomes, so contagens. Nao cria copia de seguranca (a copia manteria o nome); se quiser uma,
// faca antes e apague depois.
// Sem dependencias: so o Node.
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
const args = process.argv.slice(2);
const aplicar = args.includes('--aplicar');
const extras = args.filter((a) => !a.startsWith('--'));

const PARTICULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'di', 'du', 'del']);
const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// nomes conhecidos: data/gates.json (nome atual + anteriores), persona padrao e os passados na linha de comando
let gates = {};
try { gates = JSON.parse(fs.readFileSync(path.join(DATA, 'gates.json'), 'utf8').replace(/^﻿/, '')); } catch (e) {}
const fontes = ['Rafael Almeida Nogueira'].concat(extras);
for (const g of Object.values(gates)) {
  if (g && g.nome) fontes.push(g.nome);
  if (g && Array.isArray(g.nomesVistos)) fontes.push(...g.nomesVistos);
}
const words = [];
for (const n of fontes) {
  for (const w of String(n).split(/[^\p{L}\p{N}]+/u)) {
    const f = fold(w);
    if (f.length >= 2 && !PARTICULAS.has(f) && !words.includes(f)) words.push(f);
  }
}
if (!words.length) { console.log('Nenhum nome conhecido.'); process.exit(0); }
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// palavra inteira, ou o comeco de uma palavra no FIM do texto (log antigo cortado em 30 caracteres, ex.: "Zuleic")
const inteiras = words.slice().sort((a, b) => b.length - a.length).map(esc);
const inicios = [];
for (const w of words) for (let l = 3; l < w.length; l++) inicios.push(w.slice(0, l));
inicios.sort((a, b) => b.length - a.length);
const re = new RegExp('(?<![\\p{L}\\p{N}])(?:(?:' + inteiras.join('|') + ')(?![\\p{L}\\p{N}])' + (inicios.length ? '|(?:' + inicios.map(esc).join('|') + ')$' : '') + ')', 'gu');

function mask(text) {
  let folded = '';
  const pos = [];
  for (let i = 0; i < text.length; i++) {
    const f = fold(text[i]);
    for (let j = 0; j < f.length; j++) { folded += f[j]; pos.push(i); }
  }
  const hits = [];
  let m;
  re.lastIndex = 0;
  while ((m = re.exec(folded))) hits.push([pos[m.index], pos[m.index + m[0].length - 1] + 1]);
  for (let k = hits.length - 1; k >= 0; k--) text = text.slice(0, hits[k][0]) + '[nome]' + text.slice(hits[k][1]);
  return text.replace(/(\[nome\][\s,.!?-]*){2,}/g, '[nome] ');
}
function limpa(v, chave) {
  if (typeof v === 'string') return chave === 'type' ? v : mask(v);
  if (Array.isArray(v)) return v.map((x) => limpa(x, chave));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = limpa(v[k], k); return o; }
  return v;
}

function arquivos(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const n of fs.readdirSync(dir)) {
    const f = path.join(dir, n);
    const st = fs.statSync(f);
    if (st.isDirectory()) out.push(...arquivos(f));
    else if (n.endsWith('.jsonl')) out.push(f);
  }
  return out;
}

let arqs = 0, linhas = 0, mudadas = 0, invalidas = 0;
for (const f of [...arquivos(path.join(DATA, 'sessions')), ...arquivos(path.join(DATA, 'arquivo'))]) {
  arqs++;
  const bruto = fs.readFileSync(f, 'utf8');
  const novas = [];
  let mudou = false;
  for (const l of bruto.split('\n')) {
    if (!l.trim()) { novas.push(l); continue; }
    linhas++;
    let nova;
    try { nova = JSON.stringify(limpa(JSON.parse(l))); } catch (e) { invalidas++; novas.push(mask(l)); if (novas[novas.length - 1] !== l) { mudadas++; mudou = true; } continue; }
    // compara pelo conteudo, para nao contar so por diferenca de formatacao
    let igual = false;
    try { igual = JSON.stringify(JSON.parse(l)) === nova; } catch (e) {}
    if (!igual) { mudadas++; mudou = true; }
    novas.push(igual ? l : nova);
  }
  if (mudou && aplicar) fs.writeFileSync(f, novas.join('\n'));
}
console.log((aplicar ? 'LIMPEZA APLICADA' : 'SIMULACAO (nada foi gravado)') + ': ' + arqs + ' arquivo(s), ' + linhas + ' linha(s), ' + mudadas + ' linha(s) ' + (aplicar ? 'alterada(s)' : 'seriam alteradas') + (invalidas ? ', ' + invalidas + ' linha(s) fora do formato JSON tratadas como texto' : '') + '.');
if (!aplicar && mudadas) console.log('Para gravar: node tools/limpar-nomes.js --aplicar');
