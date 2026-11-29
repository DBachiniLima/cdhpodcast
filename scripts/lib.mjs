// Funções compartilhadas entre o importador do YouTube e o gerador do site.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_EPISODIOS = process.env.EPISODIOS_DIR
  ? path.resolve(process.env.EPISODIOS_DIR)
  : path.join(RAIZ, 'episodios');

export function lerConfig() {
  return JSON.parse(fs.readFileSync(path.join(RAIZ, 'site.json'), 'utf8'));
}

export const PASTA_POSTS = path.join(RAIZ, 'posts');

// Lê um arquivo .md: um bloco "---" com os campos (YAML) seguido do texto livre.
// Os arquivos podem ser escritos à mão ou pelo Pages CMS; os dois formatos funcionam.
export function lerArquivoMd(arquivo) {
  const nome = path.basename(arquivo);
  const bruto = fs.readFileSync(arquivo, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const m = bruto.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${nome}: falta o bloco --- no topo do arquivo`);
  let lidos;
  try {
    // schema "failsafe": todo valor é lido como texto, exatamente como está escrito
    // (datas não viram Date e códigos do YouTube como 12e4567... não viram número).
    lidos = YAML.parse(m[1], { schema: 'failsafe' }) || {};
  } catch (erro) {
    throw new Error(`${nome}: os campos entre as linhas --- têm um erro de formatação (${erro.message.split('\n')[0]})`);
  }
  if (typeof lidos !== 'object' || Array.isArray(lidos)) throw new Error(`${nome}: os campos entre as linhas --- não estão no formato "campo: valor"`);
  const campos = {};
  for (const [chave, valor] of Object.entries(lidos)) {
    campos[chave] = valor == null ? '' : (typeof valor === 'object' ? valor : String(valor));
  }
  return { campos, texto: m[2].trim(), arquivo: path.basename(arquivo, '.md') };
}

export const lerEpisodio = lerArquivoMd;

function listarMd(pasta) {
  if (!fs.existsSync(pasta)) return [];
  return fs.readdirSync(pasta)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_') && f.toLowerCase() !== 'readme.md')
    .map((f) => lerArquivoMd(path.join(pasta, f)));
}

export const listarEpisodios = () => listarMd(PASTA_EPISODIOS);
export const listarPosts = () => listarMd(PASTA_POSTS);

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
