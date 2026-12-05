# Nook

Biblioteca pessoal de wallpapers: uma galeria estática para explorar, visualizar e baixar imagens de diferentes fontes em uma interface única.

Projeto 100% frontend — HTML5, CSS3 e JavaScript ES6+ nativos. Sem framework, sem biblioteca, sem build, sem backend e sem banco de dados. As decisões de arquitetura estão em [`ADR/ADR-001.md`](ADR/ADR-001.md).

## Rodar localmente

O navegador bloqueia `fetch` de JSON e módulos ES em `file://`. Sirva a pasta do projeto por qualquer servidor HTTP estático:

```bash
python3 -m http.server 8000
```

Depois abra <http://localhost:8000/>. O mesmo funciona em hospedagem estática (GitHub Pages ou equivalente), inclusive em subdiretório, porque todos os caminhos são relativos.

## Estrutura

```text
index.html
package.json            # só "type": "module" e scripts npm — sem dependências
assets/
  css/
    main.css            # tokens, reset, tipografia, foco
    components.css      # cabeçalho, painéis, estados, controles
    responsive.css      # breakpoints (~360 / 768 / 1440 px)
  js/
    app.js              # bootstrap, estado em memória, orquestração
    gallery.js          # grade, lotes, placeholder/erro
    modal.js            # dialog, metadados, download
    boot-guard.js       # aviso de origem em file://
    services/
      catalog.js        # agregação e orquestração do catálogo
      wallpaper.js      # contrato de UM wallpaper (validação)
      http.js           # fetch de JSON com erros tipados
      errors.js         # CatalogError
    utils/
      dom.js            # createElement
      guards.js         # predicados de tipo/formato
      strings.js        # slug, extensão, nome de arquivo
      resolution.js     # orientação/proporção derivadas
  icons/                # SVGs próprios, sem biblioteca
scripts/
  sync-catalog.mjs      # sincroniza o catálogo com wallpapers/ (ADR D20)
data/
  wallpapers.json       # catálogo — fonte única de metadados
wallpapers/             # imagens locais, sem subdiretórios
```

## Catálogo (`data/wallpapers.json`)

O arquivo é uma lista JSON com um único contrato de item, seja a imagem local ou externa. A origem não tem campo próprio: ela está na natureza de `thumbnail`/`original` (caminho relativo ou URL pública).

| Campo | Obrigatório | Conteúdo |
| --- | --- | --- |
| `id` | sim | identificador único e estável (UID técnico — nunca aparece na interface) |
| `thumbnail` | sim | caminho relativo em `wallpapers/` ou URL pública `http(s)://` |
| `original` | sim | idem `thumbnail` |
| `resolution` | não | dimensões reais no formato `"LxA"` (ex.: `"3840x2160"`) |

Exemplo de item local:

```json
{
  "id": "gruvbox-retro-skyline",
  "thumbnail": "wallpapers/15. Gruvbox Retro.png",
  "original": "wallpapers/15. Gruvbox Retro.png",
  "resolution": "1920x1081"
}
```

Exemplo de item externo (URL pública já resolvida; nada é copiado para o repositório):

```json
{
  "id": "night-grid",
  "thumbnail": "https://raw.githubusercontent.com/owner/repo/main/night-grid.jpg",
  "original": "https://raw.githubusercontent.com/owner/repo/main/night-grid.jpg",
  "resolution": "2560x1440"
}
```

Regras:

- O texto exibido pela interface (`alt`, `aria-label`, estado de erro e nome do arquivo de download) é derivado **do nome do arquivo** — `wallpapers/15. Gruvbox Retro.png` → "15. Gruvbox Retro". O `id` não vira texto.
- Não grave campos derivados (`orientation`, proporção): eles são calculados em runtime a partir de `resolution`.
- Entrada inválida (campo obrigatório ausente, caminho fora de `wallpapers/`, URL sem `http(s)`, `id` duplicado) é **ignorada** e aparece no painel "Entradas fora do contrato". `resolution` malformada só gera aviso e o item é mantido.

## Sincronizar a pasta com o catálogo

`data/wallpapers.json` continua sendo a fonte de verdade dos metadados, mas para imagens locais ele não precisa ser editado à mão: o script `scripts/sync-catalog.mjs` (ferramenta de desenvolvimento opcional — ADR D20) registra o que existe em `wallpapers/` e ainda não está no catálogo.

| Comando | O que faz |
| --- | --- |
| `npm run sync` | registra os arquivos de `wallpapers/` que ainda não estão em `data/wallpapers.json` |
| `npm run sync:watch` | faz o mesmo e observa a pasta até Ctrl+C — com ele aberto, copiar uma imagem já atualiza o JSON |
| `npm run sync:dry` | mostra o que mudaria, sem gravar |
| `npm run sync:check` | não grava; termina com código 1 se houver imagem pendente (útil antes de publicar) |

Os comandos também funcionam direto: `node scripts/sync-catalog.mjs [--watch|--dry-run|--check|--help]`.

Comportamento:

- preserva ids, ordem, entradas externas e edições manuais — **nada é removido** do catálogo;
- entrada nova: `id` slug do nome do arquivo (`slugify`, em `assets/js/utils/strings.js`), `thumbnail` e `original` apontando para o próprio arquivo;
- `resolution` é lida com `identify`/`magick` (ImageMagick) quando disponíveis; sem o binário o campo fica de fora — nunca é inventado;
- JSON inválido aborta sem sobrescrever, e a gravação é atômica;
- arquivo apagado ou renomeado gera apenas um aviso (corrija a entrada à mão);
- itens externos (URL `https://`) continuam sendo registrados à mão;
- o script é opcional: registrar tudo manualmente no JSON continua válido.

## Adicionar wallpaper local (3 passos)

1. Copie a imagem para `wallpapers/` — diretamente na pasta, sem criar subpastas.
2. Rode `npm run sync` para registrar no catálogo. Com `npm run sync:watch` aberto, este passo é automático.
3. Recarregue a aplicação. Nenhum arquivo HTML ou JavaScript precisa ser alterado.

Sem o script, o passo 2 é manual: adicione o item em `data/wallpapers.json` seguindo o exemplo local acima.

Formatos suportados são os que o navegador abre (`.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`, `.gif`). O nome do arquivo é livre — ele é a fonte do texto exibido, e classificação nenhuma vive nele.

## Adicionar wallpaper externo

1. Abra a imagem no repositório de origem e copie a URL pública (ex.: `raw.githubusercontent.com`).
2. Registre o item em `data/wallpapers.json` com duas URLs `https://` (`thumbnail` e `original`).
3. Não copie a imagem para `wallpapers/`.

Se uma externa sair do ar, o card mostra o estado de erro — o catálogo é o lugar de corrigir a URL.

## Estado atual

Galeria funcional com o catálogo registrado (7 itens): carregamento e validação do JSON, grade com lazy loading, placeholder e estado de erro de imagem, modal com metadados derivados de `resolution` e download com fallback, contador de resultados e estados de carregamento/erro/vazio. O script de sincronização cobre imagens locais (`npm run sync`, `--watch`, `--dry-run`, `--check`).

Fora do escopo desde o ADR-001 v2.1 (04/12/2026): **navegação/filtro por temas e favoritos** — não reintroduzir sem revisão do ADR. O ADR-001 v2.2 (04/12/2026) simplificou o contrato do catálogo para `id`/`thumbnail`/`original`/`resolution` e revogou `data/filters.json`; a v2.3 (04/12/2026) autorizou o script de sincronização do catálogo (D20).

## Verificações rápidas

```bash
python3 -m http.server 8000          # aplicação em http://localhost:8000/
python3 -m json.tool data/wallpapers.json > /dev/null
npm run sync:check                   # saída 0 = nenhuma imagem pendente no catálogo
grep -rn 'src="/\|href="/' index.html assets   # não deve encontrar nada
```
