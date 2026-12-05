import { CatalogError } from './services/errors.js';
import { loadCatalog } from './services/catalog.js';
import { createElement } from './utils/dom.js';
import { createGallery } from './gallery.js';
import { createModal } from './modal.js';

const appRoot = document.querySelector('#app');
const feedback = document.querySelector('#feedback');

const state = {
  status: 'loading',
  items: [],
  warnings: [],
  error: null,
};

let requestId = 0;
let galleryCleanup = null;
let ui = null;

const modal = createModal();

function setView(...nodes) {
  appRoot.replaceChildren(...nodes);
}

function announce(message) {
  feedback.textContent = message;
}

function plural(count, singular, pluralForm) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function renderLoading() {
  galleryCleanup?.();
  galleryCleanup = null;
  ui = null;
  appRoot.setAttribute('aria-busy', 'true');
  setView(createElement('p', { class: 'state', text: 'Carregando catálogo…' }));
}

function renderWarnings() {
  const skipped = state.warnings.filter((warning) => warning.skipped).length;
  const partial = state.warnings.length - skipped;
  const summary = [];

  if (skipped === 1) {
    summary.push('1 entrada ignorada');
  } else if (skipped > 1) {
    summary.push(`${skipped} entradas ignoradas`);
  }

  if (partial === 1) {
    summary.push('1 entrada carregada com ressalvas');
  } else if (partial > 1) {
    summary.push(`${partial} entradas carregadas com ressalvas`);
  }

  const lines = state.warnings.map((warning) => {
    const label = warning.id ? `Entrada "${warning.id}"` : `Entrada #${warning.index + 1}`;
    const action = warning.skipped ? 'ignorada' : 'ressalvas';
    return createElement('li', { text: `${label}: ${action} — ${warning.messages.join('; ')}` });
  });

  return createElement('section', { class: 'panel', 'aria-labelledby': 'titulo-avisos' }, [
    createElement('h2', { class: 'panel__title', id: 'titulo-avisos', text: 'Entradas fora do contrato' }),
    createElement('p', {
      class: 'panel__hint',
      text: `${summary.join(' e ')}. Detalhes também no console do navegador.`,
    }),
    createElement('ul', { class: 'warnings' }, lines),
  ]);
}

function renderEmptyCatalog() {
  return createElement('section', { class: 'panel', 'aria-labelledby': 'titulo-vazio' }, [
    createElement('h2', {
      class: 'panel__title',
      id: 'titulo-vazio',
      text: 'Nenhum wallpaper registrado ainda',
    }),
    createElement('p', {
      class: 'panel__hint',
      text: 'A aplicação está pronta para receber itens. Para adicionar um wallpaper local:',
    }),
    createElement('ol', { class: 'steps' }, [
      createElement('li', { text: 'Copie a imagem para wallpapers/ (sem criar subpastas).' }),
      createElement('li', {}, [
        'Rode ',
        createElement('code', { text: 'npm run sync' }),
        ' para registrar o arquivo em ',
        createElement('code', { text: 'data/wallpapers.json' }),
        '.',
      ]),
      createElement('li', { text: 'Recarregue a página — nenhum código precisa ser alterado.' }),
    ]),
    createElement('p', { class: 'panel__hint' }, [
      'Alternativa manual: registre o item direto em ',
      createElement('code', { text: 'data/wallpapers.json' }),
      '. Contrato completo e exemplo de item externo no ',
      createElement('a', { href: 'README.md', text: 'README.md' }),
      '.',
    ]),
  ]);
}

function renderCurrentView() {
  if (!ui) {
    return;
  }

  ui.results.textContent = plural(state.items.length, 'wallpaper', 'wallpapers');

  galleryCleanup?.();
  galleryCleanup = null;

  const gallery = createGallery({
    items: state.items,
    onOpen: (item, trigger) => modal.open(item, trigger),
  });

  ui.galleryHost.replaceChildren(gallery.element);
  galleryCleanup = gallery.destroy;
}

function renderReady() {
  appRoot.setAttribute('aria-busy', 'false');

  if (state.items.length === 0) {
    galleryCleanup?.();
    galleryCleanup = null;
    ui = null;
    setView(renderEmptyCatalog(), ...(state.warnings.length > 0 ? [renderWarnings()] : []));
    announce('Catálogo carregado: nenhum wallpaper registrado.');
    return;
  }

  const results = createElement('p', {
    class: 'results',
    role: 'status',
    'aria-live': 'polite',
  });

  const galleryHost = createElement('div', { class: 'gallery-host' });

  const view = [
    createElement('section', { class: 'controls' }, [results]),
    createElement('section', { class: 'gallery-section', 'aria-labelledby': 'titulo-galeria' }, [
      createElement('h2', { class: 'sr-only', id: 'titulo-galeria', text: 'Galeria de wallpapers' }),
      galleryHost,
    ]),
  ];

  if (state.warnings.length > 0) {
    view.push(renderWarnings());
  }

  setView(...view);
  ui = { results, galleryHost };
  renderCurrentView();
  announce(`Catálogo carregado: ${plural(state.items.length, 'wallpaper', 'wallpapers')}.`);
}

const ERROR_TITLES = {
  network: 'Falha de rede ao carregar os dados',
  http: 'O servidor não entregou os dados',
  json: 'Arquivo de dados inválido',
  invalid: 'Dados fora do contrato esperado',
};

function describeError(error) {
  switch (error.kind) {
    case 'network':
      return `O navegador não conseguiu buscar ${error.file}. Confirme se a página está em um servidor HTTP estático e se o caminho do arquivo existe.`;
    case 'http':
      return `A requisição de ${error.file} respondeu com status ${error.status}. Confirme se o arquivo existe e é servido pelo servidor.`;
    case 'json':
      return `${error.file} não pôde ser interpretado como JSON. Corrija a sintaxe do arquivo e tente novamente.`;
    case 'invalid':
      return `${error.file} não segue o contrato esperado: ${error.detail || error.message}`;
    default:
      return error.message;
  }
}

function renderError(error) {
  const retry = createElement('button', {
    class: 'button button--primary',
    type: 'button',
    text: 'Tentar novamente',
  });

  retry.addEventListener('click', () => {
    load();
  });

  setView(
    createElement('section', { class: 'panel panel--error', 'aria-labelledby': 'titulo-erro' }, [
      createElement('h2', {
        class: 'panel__title',
        id: 'titulo-erro',
        text: ERROR_TITLES[error.kind] ?? 'Não foi possível carregar os dados',
      }),
      createElement('p', { text: describeError(error) }),
      createElement('p', {}, [retry]),
    ]),
  );

  appRoot.setAttribute('aria-busy', 'false');
}

async function load() {
  const currentRequest = ++requestId;

  state.status = 'loading';
  state.error = null;
  renderLoading();
  announce('Carregando catálogo.');

  try {
    const result = await loadCatalog();

    if (currentRequest !== requestId) {
      return;
    }

    state.status = 'ready';
    state.items = result.items;
    state.warnings = result.warnings;

    for (const warning of result.warnings) {
      const label = warning.id ? `"${warning.id}"` : `entrada #${warning.index + 1}`;
      const action = warning.skipped ? 'ignorada' : 'carregada com ressalvas';
      console.warn(`[nook] ${label} ${action}: ${warning.messages.join('; ')}`);
    }

    renderReady();
  } catch (error) {
    if (currentRequest !== requestId) {
      return;
    }

    state.status = 'error';
    state.error = error;
    renderError(error);
    announce('Não foi possível carregar os dados do catálogo.');

    if (error instanceof CatalogError) {
      console.warn(`[nook] ${error.kind}: ${error.message}`);
    } else {
      console.error(error);
    }
  }
}

load();
