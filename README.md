# Casa dos Heróis — site do podcast

Site em **casadosherois.com.br**, hospedado de graça no GitHub Pages.

## Como publicar um episódio

**Publique o vídeo no YouTube. Só isso.**

A cada 3 horas o GitHub confere o canal. Quando encontra um vídeo novo, ele cria
a página do episódio (título, número, data, vídeo e descrição) e atualiza o site.
Para não esperar, entre em **Actions → Publicar site → Run workflow**.

Para o episódio entrar no site, o título no YouTube precisa ter o nome da série,
e de preferência o número:

| Série | Exemplo de título no YouTube |
|---|---|
| Casa dos Heróis | `Casa dos Heróis #003 Nome do Episódio` |
| Magic: The Gathering | `Magic #001 Nome do Episódio` |

- O número vem depois do `#`, e o que vier depois dele vira o título do episódio.
- Os nomes que identificam cada série ficam em `filtro_titulo`, no `site.json`.
  Pode haver mais de um por série, por exemplo `["Magic", "MTG"]`.
- Vídeos curtos (Shorts) e vídeos que não batem com nenhuma série são ignorados.
- Se você configurar uma **playlist** em vez do canal, todo vídeo da playlist entra,
  mesmo sem o nome da série no título. Quando o título não indica a série, ele vai
  para a primeira série da lista.
- A descrição do YouTube vira o texto do episódio. Marcações de tempo como
  `03:45 - Apresentação` viram botões que pulam o vídeo para aquele ponto.

## Como editar um episódio

1. No GitHub, abra a pasta `episodios/` e clique no arquivo do episódio.
2. Clique no lápis (✏️ *Edit this file*).
3. Mude o que quiser e clique em **Commit changes**.

Em 1 ou 2 minutos o site está atualizado. A automação nunca sobrescreve um
episódio que já existe, então suas edições ficam guardadas.

Cada arquivo tem este formato:

```
---
titulo: "O Poder de Shazam (1994)"
serie: herois
numero: 1
data: 2022-01-20
youtube: CODIGO_DO_VIDEO
---

Texto da descrição...
```

Para criar um episódio à mão, copie `episodios/_modelo.md`.

## Capas

Por padrão o site usa a thumbnail do YouTube. Para usar a arte quadrada do episódio,
suba a imagem em `assets/capas/` com o prefixo da série e o número:

- `cdh003.png` → Casa dos Heróis #003
- `mtg001.jpg` → Magic #001

Para subir: abra a pasta no GitHub, clique em **Add file → Upload files** e
arraste a imagem. Tente manter cada imagem abaixo de 1 MB, porque isso deixa o site mais leve.

## Outras configurações (`site.json`)

- `chamada`: a frase de apresentação da página inicial.
- `youtube.canal`: o link do canal (ex.: `https://www.youtube.com/@seucanal`) ou o ID que começa com `UC`.
- `youtube.playlist`: alternativa ao canal, com o link de uma playlist.
- `series`: nome, prefixo dos arquivos e filtros de título de cada série.
- `links`: os botões "YouTube", "Spotify" e outros. Os que ficarem sem `url` não aparecem.

## Configuração única no GitHub

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. Na mesma tela, em **Custom domain**, escreva `casadosherois.com.br` e salve.
3. No painel onde o domínio foi registrado (ex.: Registro.br), crie estes registros de DNS:

   | Tipo | Nome | Valor |
   |---|---|---|
   | A | (vazio / @) | 185.199.108.153 |
   | A | (vazio / @) | 185.199.109.153 |
   | A | (vazio / @) | 185.199.110.153 |
   | A | (vazio / @) | 185.199.111.153 |
   | CNAME | www | dbachinilima.github.io |

4. Quando o GitHub confirmar o domínio (pode levar algumas horas), marque **Enforce HTTPS**.

## Bom saber

- **O GitHub desliga a verificação automática depois de 60 dias sem nenhuma
  atividade no repositório.** Se isso acontecer, ele manda um e-mail. Para religar,
  entre em **Actions → Publicar site → Enable workflow**. Qualquer episódio novo
  ou edição já conta como atividade.
- O feed do YouTube só mostra os 15 vídeos mais recentes. Um episódio mais antigo
  que ficou de fora pode ser criado à mão a partir do modelo.

## Para quem mexe no código

Tudo roda com Node 22 ou mais recente, sem instalar pacotes:

```
node scripts/buscar-youtube.mjs   # cria episodios/*.md para vídeos novos
node scripts/gerar-site.mjs       # gera o site em _site/
```

A publicação fica em `.github/workflows/publicar.yml`.
