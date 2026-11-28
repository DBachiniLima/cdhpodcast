// Funções compartilhadas entre o importador do YouTube e o gerador do site.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_EPISODIOS = process.env.EPISODIOS_DIR
  ? path.resolve(process.env.EPISODIOS_DIR)
  : path.join(RAIZ, 'episodios');

export function lerConfig() {
  return JSON.parse(fs.readFileSync(path.join(RAIZ, 'site.json'), 'utf8'));
}

// Lê um arquivo de episódio: um bloco "---" com campos simples (chave: valor)
// seguido do texto livre da descrição.
export function lerEpisodio(arquivo) {
  const bruto = fs.readFileSync(arquivo, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const m = bruto.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${path.basename(arquivo)}: falta o bloco --- no topo do arquivo`);
  const campos = {};
  for (const linha of m[1].split('\n')) {
    if (!linha.trim() || linha.trim().startsWith('#')) continue;
    const i = linha.indexOf(':');
    if (i < 0) throw new Error(`${path.basename(arquivo)}: linha sem "campo: valor" → ${linha}`);
    const chave = linha.slice(0, i).trim();
    let valor = linha.slice(i + 1).trim();
    if (valor.startsWith('"') && valor.endsWith('"') && valor.length > 1) {
      try { valor = JSON.parse(valor); } catch { valor = valor.slice(1, -1); }
    } else if (valor.startsWith("'") && valor.endsWith("'") && valor.length > 1) {
      valor = valor.slice(1, -1).replace(/''/g, "'");
    }
    campos[chave] = valor;
  }
  return { campos, texto: m[2].trim(), arquivo: path.basename(arquivo, '.md') };
}

export function listarEpisodios() {
  if (!fs.existsSync(PASTA_EPISODIOS)) return [];
  return fs.readdirSync(PASTA_EPISODIOS)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
    .map((f) => lerEpisodio(path.join(PASTA_EPISODIOS, f)));
}

// Compara textos sem diferenciar maiúsculas nem acentos.
export function normalizar(texto) {
  return String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function seriesDaConfig(config) {
  const series = Array.isArray(config.series) && config.series.length
    ? config.series
    : [{ id: 'herois', nome: config.nome, prefixo: 'ep', filtro_titulo: [] }];
  return series.map((s) => ({
    ...s,
    filtro_titulo: [].concat(s.filtro_titulo || []).filter(Boolean),
  }));
}

export function slugificar(texto) {
  return texto
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
    .replace(/-+$/, '');
}
