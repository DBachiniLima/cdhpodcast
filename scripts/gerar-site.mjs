// Gera o site estático em _site/ a partir de site.json, episodios/*.md e assets/.
// Uso: node scripts/gerar-site.mjs
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { RAIZ, lerConfig, listarEpisodios, listarPosts, seriesDaConfig } from './lib.mjs';

const SAIDA = path.join(RAIZ, '_site');
const config = lerConfig();
const series = seriesDaConfig(config);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// ---------- utilidades ----------
const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function dataPorExtenso(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

const numeroFmt = (n) => String(n).padStart(3, '0');

function segundos(ts) {
  return ts.split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0);
}

// Descrição: escapa HTML, transforma links em <a> e marcações de tempo em botões
// que pulam o vídeo para aquele ponto.
function formatarDescricao(texto, youtubeId) {
  const partes = String(texto || '').split(/(https?:\/\/[^\s<>"]+)/g);
  const html = partes.map((parte, i) => {
    if (i % 2 === 1) {
      const url = parte.replace(/[.,;:!?)]+$/, '');
      const resto = parte.slice(url.length);
      return `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a>${esc(resto)}`;
    }
    return esc(parte).replace(/(^|[^\d:])((?:\d{1,2}:)?\d{1,2}:\d{2})(?![\d:])/g, (_, antes, ts) => {
      const s = segundos(ts);
      const href = youtubeId ? `https://youtu.be/${esc(youtubeId)}?t=${s}` : '#';
      return `${antes}<a class="tempo" href="${href}" data-t="${s}">${ts}</a>`;
    });
  }).join('');
  return html
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/\n/g, '<br>\n')}</p>`)
    .join('\n');
}

// Borda de papel rasgado: um polígono irregular, sempre igual para a mesma semente.
function rasgo(semente, alturaPct = 2.2) {
  let x = semente * 9301 + 49297;
  const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  const topo = [];
  const base = [];
  for (let p = 0; p <= 100; p += 2.5) {
    topo.push(`${p}% ${(rnd() * alturaPct).toFixed(2)}%`);
    base.push(`${(100 - p)}% ${(100 - rnd() * alturaPct).toFixed(2)}%`);
  }
  return `clip-path: polygon(${topo.concat(base).join(', ')});`;
}

// ---------- episódios ----------
// Caminhos gravados pelo Pages CMS começam com "/" (ex.: /assets/capas/cdh003.png).
const caminhoLocal = (c) => String(c || '').trim().replace(/^\/+/, '');

function capaDe(ep, serie) {
  if (ep.campos.capa) {
    const externa = /^https?:/.test(ep.campos.capa);
    return { src: externa ? ep.campos.capa : caminhoLocal(ep.campos.capa), local: !externa };
  }
  if (ep.numero != null && serie) {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
      const rel = `assets/capas/${serie.prefixo}${numeroFmt(ep.numero)}.${ext}`;
      if (fs.existsSync(path.join(RAIZ, rel))) return { src: rel, local: true };
    }
  }
  if (ep.youtube) return { src: `https://i.ytimg.com/vi/${ep.youtube}/maxresdefault.jpg`, youtube: true };
  return { src: 'assets/logo.png', local: true, logo: true };
}

const avisos = [];
const episodios = listarEpisodios().map((ep) => {
  const c = ep.campos;
  const serie = series.find((s) => s.id === c.serie) || series[0];
  if (c.serie && !series.find((s) => s.id === c.serie)) {
    avisos.push(`${ep.arquivo}: série "${c.serie}" não existe em site.json; usando "${serie.id}".`);
  }
  if (!c.titulo) avisos.push(`${ep.arquivo}: sem título.`);
  const numero = c.numero && /^\d+$/.test(c.numero) ? Number(c.numero) : null;
  const item = {
    arquivo: ep.arquivo,
    slug: ep.arquivo,
    titulo: c.titulo || ep.arquivo,
    numero,
    data: c.data || '',
    youtube: (c.youtube || '').trim(),
    serie,
    texto: ep.texto,
    campos: c,
  };
  item.capa = capaDe(item, serie);
  return item;
}).sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.numero ?? 0) - (a.numero ?? 0));

// ---------- posts ----------
const textoPuro = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

const slugsUsados = new Set();
const posts = listarPosts().map((p) => {
  const c = p.campos;
  if (/^(true|sim|yes)$/i.test(String(c.rascunho || '').trim())) return null;
  if (!c.titulo) avisos.push(`posts/${p.arquivo}.md: sem título.`);
  const serie = c.serie && c.serie !== 'geral' ? series.find((s) => s.id === c.serie) : null;
  if (c.serie && c.serie !== 'geral' && !serie) avisos.push(`posts/${p.arquivo}.md: série "${c.serie}" não existe em site.json.`);
  let slug = p.arquivo.replace(/^\d{4}-\d{2}-\d{2}-/, '') || p.arquivo;
  while (slugsUsados.has(slug)) slug += '-2';
  slugsUsados.add(slug);
  const html = marked.parse(p.texto || '', { gfm: true });
  const capa = c.capa
    ? (/^https?:/.test(c.capa) ? { src: c.capa } : { src: caminhoLocal(c.capa), local: true })
    : null;
  return {
    arquivo: p.arquivo,
    slug,
    titulo: c.titulo || p.arquivo,
    data: c.data ? String(c.data).slice(0, 10) : '',
    autor: c.autor || '',
    serie,
    capa,
    html,
    resumo: (c.resumo || textoPuro(html)).slice(0, 220),
  };
}).filter(Boolean)
  .sort((a, b) => (b.data || '').localeCompare(a.data || '') || a.titulo.localeCompare(b.titulo));

// ---------- HTML ----------
function imgCapa(ep, base, classe = '') {
  const c = ep.capa;
  const src = c.local ? base + c.src : c.src;
  const fallback = c.youtube
    ? ` onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${esc(ep.youtube)}/hqdefault.jpg'"`
    : '';
  const forma = c.youtube ? 'larga' : (c.logo ? 'logo' : 'quadrada');
  return `<img class="capa capa-${forma} ${classe}" src="${esc(src)}" alt="" loading="lazy"${fallback}>`;
}

function rotulo(ep) {
  const num = ep.numero != null ? ` #${numeroFmt(ep.numero)}` : '';
  return `${ep.serie.nome}${num}`;
}

function linksOuca(base) {
  const links = (config.links || []).filter((l) => l && l.url && l.url.trim());
  if (!links.length) return '';
  return `<ul class="ouca">${links.map((l) =>
    `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.nome)}</a></li>`).join('')}</ul>`;
}

function absoluta(rel) {
  const end = (config.endereco || '').replace(/\/+$/, '');
  if (!end || /^https?:/.test(rel)) return rel;
  return `${end}/${rel.replace(/^\/+/, '')}`;
}

function pagina({ titulo, descricao, corpo, base, caminho = '', imagem, classe = '' }) {
  const tituloCompleto = titulo ? `${titulo} · ${config.nome}` : config.nome;
  const img = imagem || 'assets/logo.png';
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(tituloCompleto)}</title>
<meta name="description" content="${esc(descricao || config.chamada)}">
<meta property="og:title" content="${esc(tituloCompleto)}">
<meta property="og:description" content="${esc(descricao || config.chamada)}">
<meta property="og:image" content="${esc(absoluta(img))}">
<meta property="og:url" content="${esc(absoluta(caminho))}">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0d0d0f">
<link rel="icon" type="image/png" href="${base}assets/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,600;0,800;1,800;1,900&display=swap">
<link rel="stylesheet" href="${base}assets/style.css">
</head>
<body class="${classe}">
<header class="topo">
  <a class="marca" href="${base || './'}">
    <img src="${base}assets/logo.png" alt="" width="44" height="44">
    <span>${esc(config.nome)}</span>
  </a>
  ${posts.length ? `<nav class="menu" aria-label="Seções do site">
    <a href="${base || './'}#episodios">Episódios</a>
    <a href="${base}posts/">Posts</a>
  </nav>` : ''}
</header>
<main>
${corpo}
</main>
<footer class="rodape" style="${rasgo(7, 18)}">
  <div class="rodape-conteudo">
    ${linksOuca(base)}
    <p>© ${new Date().getFullYear()} ${esc(config.nome)}</p>
  </div>
</footer>
<script src="${base}assets/site.js" defer></script>
</body>
</html>
`;
}

function cartao(ep, base) {
  return `<li class="cartao" data-serie="${esc(ep.serie.id)}">
  <a href="${base}episodios/${esc(ep.slug)}/">
    <div class="cartao-capa">${imgCapa(ep, base)}</div>
    <div class="cartao-texto">
      <span class="rotulo">${esc(rotulo(ep))}</span>
      <h3>${esc(ep.titulo)}</h3>
      <time datetime="${esc(ep.data)}">${esc(dataPorExtenso(ep.data))}</time>
    </div>
  </a>
</li>`;
}

function home() {
  const base = '';
  let corpo;
  if (!episodios.length) {
    corpo = `<section class="abertura">
  <img class="abertura-logo" src="assets/logo.png" alt="">
  <h1>${esc(config.nome)}</h1>
  <p class="chamada">${esc(config.chamada)}</p>
</section>
<section class="vazio"><p>Os episódios aparecem aqui sozinhos assim que forem publicados no YouTube.</p></section>`;
  } else {
    const [ultimo] = episodios;
    const seriesComEp = series.filter((s) => episodios.some((e) => e.serie.id === s.id));
    const filtros = seriesComEp.length > 1
      ? `<div class="filtros" role="group" aria-label="Filtrar por série">
  <button type="button" class="ativo" data-filtro="">Todos</button>
  ${seriesComEp.map((s) => `<button type="button" data-filtro="${esc(s.id)}">${esc(s.nome)}</button>`).join('\n  ')}
</div>`
      : '';
    corpo = `<section class="abertura">
  <img class="abertura-logo" src="assets/logo.png" alt="">
  <h1>${esc(config.nome)}</h1>
  <p class="chamada">${esc(config.chamada)}</p>
  ${linksOuca(base)}
</section>
<section class="destaque faixa" style="${rasgo(3)}">
  <a class="destaque-link" href="episodios/${esc(ultimo.slug)}/">
    <div class="destaque-capa">${imgCapa(ultimo, base)}<span class="play" aria-hidden="true"></span></div>
    <div class="destaque-texto">
      <span class="selo">Episódio mais recente</span>
      <span class="rotulo">${esc(rotulo(ultimo))}</span>
      <h2>${esc(ultimo.titulo)}</h2>
      <time datetime="${esc(ultimo.data)}">${esc(dataPorExtenso(ultimo.data))}</time>
    </div>
  </a>
</section>
<section class="episodios" id="episodios">
  <div class="episodios-topo">
    <h2>Episódios</h2>
    ${filtros}
  </div>
  <ul class="grade">
${episodios.map((ep) => cartao(ep, base)).join('\n')}
  </ul>
</section>`;
  }
  if (posts.length) {
    corpo += `
<section class="posts-home">
  <div class="episodios-topo">
    <h2>Posts</h2>
    ${posts.length > 3 ? '<a class="botao" href="posts/">Ver todos os posts</a>' : ''}
  </div>
  <ul class="lista-posts">
${posts.slice(0, 3).map((p) => cartaoPost(p, base)).join('\n')}
  </ul>
</section>`;
  }
  return pagina({ titulo: '', corpo, base, classe: 'pagina-home' });
}

function paginaEpisodio(ep) {
  const base = '../../';
  const daSerie = episodios.filter((e) => e.serie.id === ep.serie.id);
  const i = daSerie.indexOf(ep);
  const anterior = daSerie[i + 1];
  const proximo = daSerie[i - 1];
  const player = ep.youtube
    ? `<div class="player"><iframe id="player" src="https://www.youtube-nocookie.com/embed/${esc(ep.youtube)}?enablejsapi=1&rel=0" title="${esc(ep.titulo)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`
    : `<div class="player-capa">${imgCapa(ep, base)}</div>`;
  const nav = (e, tipo) => e
    ? `<a class="nav-${tipo}" href="${base}episodios/${esc(e.slug)}/"><span>${tipo === 'anterior' ? '← Anterior' : 'Próximo →'}</span><strong>${esc(e.titulo)}</strong></a>`
    : '<span></span>';
  const resumo = (ep.texto || '').split('\n').find((l) => l.trim()) || config.chamada;
  const imagem = ep.capa.src;
  const corpo = `<article class="episodio">
  <a class="voltar" href="${base}">← Todos os episódios</a>
  <header class="episodio-topo">
    <span class="rotulo">${esc(rotulo(ep))}</span>
    <h1>${esc(ep.titulo)}</h1>
    <time datetime="${esc(ep.data)}">${esc(dataPorExtenso(ep.data))}</time>
  </header>
  ${player}
  ${ep.youtube ? `<p class="assistir"><a href="https://www.youtube.com/watch?v=${esc(ep.youtube)}" target="_blank" rel="noopener">Assistir no YouTube</a></p>` : ''}
  <div class="descricao">
${formatarDescricao(ep.texto, ep.youtube)}
  </div>
  <nav class="vizinhos">${nav(anterior, 'anterior')}${nav(proximo, 'proximo')}</nav>
</article>`;
  return pagina({
    titulo: `${rotulo(ep)} · ${ep.titulo}`,
    descricao: resumo.slice(0, 200),
    corpo,
    base,
    caminho: `episodios/${ep.slug}/`,
    imagem,
    classe: 'pagina-episodio',
  });
}

// ---------- páginas dos posts ----------
function metaPost(p) {
  const partes = [];
  if (p.data) partes.push(`<time datetime="${esc(p.data)}">${esc(dataPorExtenso(p.data))}</time>`);
  if (p.autor) partes.push(`<span>por ${esc(p.autor)}</span>`);
  return partes.join(' · ');
}

function cartaoPost(p, base) {
  const img = p.capa
    ? `<div class="post-cartao-capa"><img src="${esc(p.capa.local ? base + p.capa.src : p.capa.src)}" alt="" loading="lazy"></div>`
    : '';
  return `<li class="post-cartao${p.capa ? '' : ' sem-capa'}">
  <a href="${base}posts/${esc(p.slug)}/">
    ${img}
    <div class="post-cartao-texto">
      <span class="rotulo">${esc(p.serie ? p.serie.nome : 'Post')}</span>
      <h3>${esc(p.titulo)}</h3>
      <p class="post-meta">${metaPost(p)}</p>
      ${p.resumo ? `<p class="post-resumo">${esc(p.resumo)}${p.resumo.length >= 220 ? '…' : ''}</p>` : ''}
    </div>
  </a>
</li>`;
}

function indicePosts() {
  const base = '../';
  const corpo = `<section class="posts-indice">
  <header class="episodio-topo">
    <span class="rotulo">${esc(config.nome)}</span>
    <h1>Posts</h1>
  </header>
  <ul class="lista-posts">
${posts.map((p) => cartaoPost(p, base)).join('\n')}
  </ul>
</section>`;
  return pagina({ titulo: 'Posts', corpo, base, caminho: 'posts/', classe: 'pagina-posts' });
}

function paginaPost(p) {
  const base = '../../';
  const i = posts.indexOf(p);
  const anterior = posts[i + 1];
  const proximo = posts[i - 1];
  const nav = (e, tipo) => e
    ? `<a class="nav-${tipo}" href="${base}posts/${esc(e.slug)}/"><span>${tipo === 'anterior' ? '← Anterior' : 'Próximo →'}</span><strong>${esc(e.titulo)}</strong></a>`
    : '<span></span>';
  // Imagens e links do texto que apontam para a raiz do site ("/assets/...") funcionam
  // tanto no domínio próprio quanto abrindo os arquivos localmente.
  const html = p.html.replace(/(src|href)="\/(?!\/)/g, `$1="${base}`);
  const corpo = `<article class="post">
  <a class="voltar" href="${base}posts/">← Todos os posts</a>
  <header class="episodio-topo">
    <span class="rotulo">${esc(p.serie ? p.serie.nome : 'Post')}</span>
    <h1>${esc(p.titulo)}</h1>
    <p class="post-meta">${metaPost(p)}</p>
  </header>
  ${p.capa ? `<img class="post-capa" src="${esc(p.capa.local ? base + p.capa.src : p.capa.src)}" alt="">` : ''}
  <div class="texto">
${html}
  </div>
  <nav class="vizinhos">${nav(anterior, 'anterior')}${nav(proximo, 'proximo')}</nav>
</article>`;
  return pagina({
    titulo: p.titulo,
    descricao: p.resumo,
    corpo,
    base,
    caminho: `posts/${p.slug}/`,
    imagem: p.capa ? p.capa.src : undefined,
    classe: 'pagina-post',
  });
}

function pagina404() {
  // Caminhos absolutos: a 404 pode ser servida em qualquer endereço.
  const html = pagina({
    titulo: 'Página não encontrada',
    corpo: `<section class="abertura"><h1>Página não encontrada</h1><p class="chamada">Esse episódio fugiu para outra dimensão.</p><p><a class="botao" href="/">Voltar para o início</a></p></section>`,
    base: '/',
  });
  return html;
}

// ---------- gravação ----------
function copiar(origem, destino) {
  if (!fs.existsSync(origem)) return;
  fs.cpSync(origem, destino, { recursive: true });
}

fs.rmSync(SAIDA, { recursive: true, force: true });
fs.mkdirSync(SAIDA, { recursive: true });
copiar(path.join(RAIZ, 'assets'), path.join(SAIDA, 'assets'));
copiar(path.join(RAIZ, 'CNAME'), path.join(SAIDA, 'CNAME'));
fs.writeFileSync(path.join(SAIDA, '.nojekyll'), '');
fs.writeFileSync(path.join(SAIDA, 'index.html'), home());
fs.writeFileSync(path.join(SAIDA, '404.html'), pagina404());
for (const ep of episodios) {
  const dir = path.join(SAIDA, 'episodios', ep.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), paginaEpisodio(ep));
}

if (posts.length) {
  fs.mkdirSync(path.join(SAIDA, 'posts'), { recursive: true });
  fs.writeFileSync(path.join(SAIDA, 'posts', 'index.html'), indicePosts());
  for (const p of posts) {
    const dir = path.join(SAIDA, 'posts', p.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), paginaPost(p));
  }
}

for (const a of avisos) console.warn(`Aviso: ${a}`);
console.log(`Site gerado em _site/ com ${episodios.length} episódio(s) e ${posts.length} post(s).`);
