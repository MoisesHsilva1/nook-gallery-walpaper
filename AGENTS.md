# AGENTS.md

Biblioteca pessoal de wallpapers single-page, 100% frontend. Base: ADR-001 v2.4 (projeto **Nook** — nome anterior **Still**; v2.0 em 18/11/2026, v2.1–v2.3 em 04/12/2026, v2.4 em 05/12/2026). O ADR vive em `ADR/ADR-001.md` — em caso de conflito, ele manda.

## Regras duras (do ADR — não quebrar)

- **Zero dependências no runtime**: sem frameworks, bibliotecas de UI, ferramentas de build, backend ou banco de dados. HTML5 + CSS3 + JavaScript ES6+ nativos. Exceções de desenvolvimento (ADR D20/D21): `scripts/sync-catalog.mjs` e `scripts/serve.mjs` são ferramentas opcionais, **sem dependências npm** (`package.json` só para ESM e scripts) e sem papel no runtime.
- **Fonte de verdade**: `data/wallpapers.json` é o único catálogo de metadados. Não usar a API do GitHub como requisito para renderizar a galeria.
- **Arquitetura híbrida**: imagens locais **diretamente em `wallpapers/` (sem subdiretórios)** e externas via URLs públicas, ambas no mesmo catálogo e na mesma galeria. Não copiar/duplicar imagens externas no repo.
- **Caminhos relativos** em todo o projeto (compatibilidade com GitHub Pages e qualquer hospedagem estática).
- **Sem persistência no cliente**: nenhum uso de `localStorage`, cookies ou IndexedDB — a aplicação não guarda estado entre reloads (ADR-001 §6/D11). Nunca armazenar imagens em Base64.
- **Não duplicar informações entre arquivos** — metadados de um wallpaper vivem só no JSON.
- **Imagens podem ficar indisponíveis** (externas por repositório terceiro, locais por path errado): a interface precisa de placeholder/estado de erro, estados vazios e feedback de carregamento, sem quebrar a grade.

## Estrutura esperada

    index.html
    assets/css/{main,components,responsive}.css
    assets/js/{app,gallery,modal}.js
    assets/js/boot-guard.js         # aviso de origem em file://
    assets/js/services/{catalog,wallpaper,http,errors}.js  # dados × interface
    assets/js/utils/{dom,guards,strings,resolution}.js     # utilitários puros
    assets/icons/
    data/wallpapers.json
    wallpapers/
    scripts/serve.mjs             # servidor estático local — npm run dev (ADR D21)
    scripts/sync-catalog.mjs       # sincroniza o catálogo com wallpapers/ (ADR D20)
    .github/workflows/static.yml   # publica no Pages e roda o sync antes do deploy (ADR D20)
    package.json                   # só "type": "module" e scripts npm — sem dependências
    ADR/ADR-001.md
    README.md

`wallpapers/` é **plano**: sem subdiretórios por categoria, estética, cor ou resolução, e sem convenção rígida de nomes (qualquer nome amigável compatível com formatos de imagem suportados). A estrutura pode evoluir, mas evitar fragmentação excessiva: JS modular por responsabilidade (galeria, modal, serviços, utils) e CSS separado por camada.

## Contrato do catálogo (`data/wallpapers.json`)

Modelo único para local e externa (ADR-001 v2.2):

- Obrigatórios: `id` (único, UID técnico), `thumbnail`, `original`.
- Opcional: `resolution` (ex.: `"3840x2160"`).
- `thumbnail`/`original` aceitam **caminho relativo em `wallpapers/`** (local) ou **URL pública `http(s)`** (externa). Não existe campo discriminador de origem.

O texto exibido (`alt`, `aria-label`, estado de erro, nome de download) deriva do **nome do arquivo** via `utils/strings.js` — o `id` nunca vira texto exibido.

Entrada fora do contrato é ignorada com aviso na UI; `resolution` malformada só gera aviso e o item é mantido.

Sem vocabulário editorial: `data/filters.json`, `name`, `category`, `tags[]`, `sourceType`, `source`, `license` e `author` foram **removidos** na v2.2 — não reintroduzir sem revisão do ADR.

## Adicionar wallpaper (documentar no README)

Processo recomendado, via PR: colocar a imagem **diretamente em `wallpapers/`** (sem criar pastas) e abrir um PR **sem editar `data/wallpapers.json`** — no merge em `main`, o workflow de Pages (ADR D20) roda `npm run sync`, commita as entradas novas como `github-actions[bot]` e publica o site com o catálogo atualizado. Se o PR já trouxer o JSON sincronizado, o bot não altera nada.

Processo local, em três passos: copiar a imagem para `wallpapers/`, registrar no catálogo rodando `npm run sync` (ou `node scripts/sync-catalog.mjs`, com `--watch` para acompanhar a pasta) e recarregar a aplicação (`npm run dev`). Registro manual do item em `data/wallpapers.json` continua válido como alternativa — e continua obrigatório para externas (URLs `https://`), cuja URL só o autor conhece. O script (ADR D20) **só acrescenta**: preserva ids, ordem, entradas externas e edições manuais, nunca remove, aborta se o JSON estiver inválido e omite `resolution` quando não puder detectá-la. Não é necessário alterar arquivos de interface nem o JavaScript para adicionar imagens. Não implementar backend, serviço de indexação nem exigir File System Access API para o app funcionar.

## Comportamentos não óbvios

- **Execução local**: `npm run dev` (`scripts/serve.mjs`, ADR D21) — `fetch` de JSON falha em `file://` por restrição de segurança do navegador. Não tratar como bug.
- **Download**: priorizar a imagem original tentando Blob + nome amigável derivado do arquivo; se o CORS bloquear (comum em externas), **fallback obrigatório** para abrir a URL original. Implementar os dois caminhos.
- **Lazy loading** das imagens é requisito do MVP.
- **Masonry** na grade quando apropriado, sem biblioteca.
- **Acessibilidade e semântica HTML** são restrições explícitas do ADR.

## Identidade visual (ADR §9)

Estética minimalista, editorial e dark. Paleta fixa: background `#0A100D`, surface `#151B17`, text `#D6D5C9`, muted `#B9BAA3`, accent `#A22C29`. Priorizar as imagens; evitar elementos visuais desnecessários. Sem diferenciação visual obrigatória entre fontes local e externa.

## Fora do escopo (não "melhorar" para cá)

Backend, banco de dados, autenticação, upload via UI, administração de repositórios, aplicar wallpaper no sistema operacional, sincronização automática do catálogo **em runtime** ou entre dispositivos (a sincronização no CI, na D20, é exceção registrada). Também fora do escopo, **revogados pelo ADR-001 v2.1**: navegação/filtro por temas (barra de chips, "Todos") e favoritos (inclusive LocalStorage); e **revogados pela v2.2**: vocabulário editorial em `filters.json` e classificação editorial (`category`/`tags`) — não reintroduzir sem revisão do ADR.

## Critério de aceite

Funciona em hospedagem estática sem instalar nada: imagens locais de `wallpapers/` e externas de URLs públicas aparecem na mesma galeria, catálogo JSON como fonte de metadados, a galeria exibe o catálogo completo sem filtros, modal e download funcionam com fallback, nenhum estado é persistido no cliente, processo de adicionar wallpapers está documentado no README, `npm run sync:check` acusa zero pendências e o workflow de Pages registra imagens novas no merge do PR antes de publicar.
