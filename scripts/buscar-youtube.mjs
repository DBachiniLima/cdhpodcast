// Procura vídeos novos no YouTube e cria um arquivo em episodios/ para cada um.
// Nunca altera nem apaga episódios que já existem.
// Uso: node scripts/buscar-youtube.mjs
// (para testes: YOUTUBE_CANAL, YOUTUBE_PLAYLIST e EPISODIOS_DIR substituem a configuração)
import fs from 'node:fs';
import path from 'node:path';
import {
  PASTA_EPISODIOS, lerConfig, listarEpisodios, normalizar, seriesDaConfig, slugificar,
} from './lib.mjs';

const config = lerConfig();
const series = seriesDaConfig(config);
const yt = config.youtube || {};
const canal = (process.env.YOUTUBE_CANAL ?? yt.canal ?? '').trim();
const playlist = (process.env.YOUTUBE_PLAYLIST ?? yt.playlist ?? '').trim();

function saida(novos) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `novos=${novos}\n`);
}

const CABECALHOS = {
  'User-Agent': 'Mozilla/5.0 (compatible; site-podcast/1.0)',
  'Accept-Language': 'pt-BR,pt;q=0.9',
  Cookie: 'CONSENT=YES+1',
};

async function baixar(url) {
  const r = await fetch(url, { headers: CABECALHOS, redirect: 'follow' });
  if (!r.ok) throw new Error(`O YouTube respondeu ${r.status} para ${url}`);
  return r.text();
}

function idDaPlaylist(valor) {
  const m = valor.match(/[?&]list=([\w-]+)/);
  return m ? m[1] : valor;
}

async function idDoCanal(valor) {
  const direto = valor.match(/(?:^|\/channel\/)(UC[\w-]{22})(?:$|[/?])/);
  if (direto) return direto[1];
  // Endereços como https://www.youtube.com/@nome ou só @nome: a página do canal traz o ID.
  const url = /^https?:/.test(valor)
    ? valor
    : `https://www.youtube.com/${valor.startsWith('@') ? valor : '@' + valor}`;
  const html = await baixar(url);
  const m = html.match(/"externalId":"(UC[\w-]{22})"/)
    || html.match(/<meta itemprop="identifier" content="(UC[\w-]{22})"/)
    || html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/);
  if (!m) throw new Error(`Não achei o ID do canal em ${url}. Coloque em site.json o ID que começa com "UC".`);
  return m[1];
}

function decodificar(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function lerFeed(xml) {
  const tag = (bloco, nome) => {
    const m = bloco.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`));
    return m ? decodificar(m[1].trim()) : '';
  };
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: tag(e, 'yt:videoId'),
    titulo: tag(e, 'title'),
    publicado: tag(e, 'published'),
    descricao: tag(e, 'media:description'),
    short: /href="https:\/\/www\.youtube\.com\/shorts\//.test(e),
  })).filter((v) => v.id);
}

// "Casa dos Heróis #001 O Poder de Shazam (1994)" → { numero: 1, titulo: "O Poder de Shazam (1994)" }
function separarTitulo(titulo) {
  const m = titulo.match(/#\s*(\d{1,4})\s*[-–—:|.]*\s*(.*)$/);
  if (m && m[2].trim()) return { numero: Number(m[1]), titulo: m[2].trim() };
  if (m) return { numero: Number(m[1]), titulo: titulo.replace(m[0], '').replace(/[\s\-–—:|]+$/, '').trim() || titulo };
  return { numero: null, titulo: titulo.trim() };
}

function serieDoTitulo(titulo) {
  const t = normalizar(titulo);
  return series.find((s) => s.filtro_titulo.some((f) => t.includes(normalizar(f))));
}

async function principal() {
  if (!canal && !playlist) {
    console.log('Nenhum canal ou playlist configurado em site.json; nada a buscar.');
    saida(0);
    return;
  }

  const url = playlist
    ? `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(idDaPlaylist(playlist))}`
    : `https://www.youtube.com/feeds/videos.xml?channel_id=${await idDoCanal(canal)}`;
  const videos = lerFeed(await baixar(url));
  console.log(`Feed lido: ${videos.length} vídeo(s) (o YouTube mostra só os 15 mais recentes).`);

  fs.mkdirSync(PASTA_EPISODIOS, { recursive: true });
  // _importados.txt guarda todo vídeo que já virou episódio. Assim, apagar um
  // episódio do site não faz ele voltar na próxima busca.
  const registro = path.join(PASTA_EPISODIOS, '_importados.txt');
  const jaImportados = fs.existsSync(registro)
    ? fs.readFileSync(registro, 'utf8').split(/\r?\n/).map((l) => l.split('#')[0].trim()).filter(Boolean)
    : [];
  const existentes = new Set([
    ...jaImportados,
    ...listarEpisodios().map((e) => (e.campos.youtube || '').trim()).filter(Boolean),
  ]);
  if (!fs.existsSync(registro)) {
    fs.writeFileSync(registro, '# Vídeos do YouTube que já foram importados (um código por linha).\n'
      + '# Apague a linha de um vídeo para ele ser importado de novo.\n');
  }
  let novos = 0;

  // Do mais antigo para o mais novo, para os arquivos saírem em ordem.
  for (const v of videos.reverse()) {
    if (existentes.has(v.id) || v.short) continue;
    let serie = serieDoTitulo(v.titulo);
    if (!serie) {
      if (!playlist) { console.log(`Ignorado (não bate com nenhum filtro de série): ${v.titulo}`); continue; }
      serie = series[0];
    }
    const { numero, titulo } = separarTitulo(v.titulo);
    const data = (v.publicado || new Date().toISOString()).slice(0, 10);
    const slug = slugificar(titulo) || v.id.toLowerCase();
    let nome = numero != null
      ? `${serie.prefixo}${String(numero).padStart(3, '0')}-${slug}`
      : `${serie.prefixo}-${data}-${slug}`;
    if (fs.existsSync(path.join(PASTA_EPISODIOS, `${nome}.md`))) nome += `-${v.id}`;

    const conteudo = [
      '---',
      `titulo: ${JSON.stringify(titulo)}`,
      `serie: ${serie.id}`,
      numero != null ? `numero: ${numero}` : null,
      `data: ${data}`,
      `youtube: ${v.id}`,
      '---',
      '',
      v.descricao.replace(/\r\n/g, '\n').trim(),
      '',
    ].filter((l) => l !== null).join('\n');

    fs.writeFileSync(path.join(PASTA_EPISODIOS, `${nome}.md`), conteudo);
    fs.appendFileSync(registro, `${v.id}  # ${v.titulo.replace(/[\r\n]+/g, ' ')}\n`);
    existentes.add(v.id);
    novos++;
    console.log(`Novo episódio: ${nome}.md`);
  }

  console.log(novos ? `${novos} episódio(s) novo(s).` : 'Nenhum episódio novo.');
  saida(novos);
}

principal().catch((erro) => {
  console.error(erro.message || erro);
  process.exit(1);
});
