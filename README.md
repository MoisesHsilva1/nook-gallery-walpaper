# Nook

Biblioteca pessoal de wallpapers uma galeria estática para explorar e baixar imagens.

## Rodar localmente

```bash
npm run dev
```

## Contribuir

O jeito mais simples de entrar com um wallpaper é um PR só com a imagem:

1. Fork e crie um branch.
2. Coloque a imagem em `wallpapers/` — direto na pasta, sem subpastas.
3. Abra o PR **sem editar `data/wallpapers.json`**.
4. Mergear: o workflow registra a imagem no catálogo (commit do `github-actions[bot]`) e publica o site.

Nada mais muda — nenhum HTML ou JavaScript precisa ser alterado para adicionar uma imagem.

Regras da imagem:

- Formatos que o navegador abre: `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`, `.gif`.
- Nome de arquivo livre e amigável: dele sai o texto exibido (`alt`, `aria-label`, nome do download).
- `resolution` é detectada sozinha no CI; se não for possível, o item entra sem o campo.

Outros caminhos:

- **Local:** copie para `wallpapers/`, rode `npm run sync` e recarregue `npm run dev`.
- **Externa:** URL pública `https://` registrada à mão no JSON, porque só você tem a URL.

Correções e melhorias no app também entram por PR.

## Como funciona

- `data/wallpapers.json` é a fonte única de metadados: itens locais e externos no mesmo contrato (`id`, `thumbnail`, `original` e `resolution` opcional).
- O texto da interface vem do **nome do arquivo**, nunca do `id`.
- `npm run sync` registra no catálogo o que existe em `wallpapers/` e ainda não foi cadastrado — o mesmo script roda no CI antes do deploy (`npm run sync:check` acusa pendências).
- O app precisa ser servido por HTTP: em `file://` o navegador bloqueia o `fetch` do JSON.

## Adicionar wallpaper externo

Copie a URL pública da imagem (ex.: `raw.githubusercontent.com`) e registre o item em `data/wallpapers.json` com duas URLs `https://` — `thumbnail` e `original`. Não copie a imagem para `wallpapers/`.
