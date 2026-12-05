import { createElement, createElementSVG } from './utils/dom.js';
import { deriveResolution } from './utils/resolution.js';
import { displayNameFromPath, extensionFromUrl, slugify } from './utils/strings.js';

const DOWNLOAD_TIMEOUT = 15_000;
const IMAGE_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/gif': '.gif',
};

function friendlyFileName(item, contentType) {
  const name = displayNameFromPath(item.original);
  const base = slugify(name) || item.id || 'nook-wallpaper';
  const extension = extensionFromUrl(item.original) || IMAGE_EXTENSIONS[contentType] || '';
  return `${base}${extension}`;
}

function fallbackToOriginal(item, { status, link }) {
  link.href = item.original;
  link.hidden = false;

  let opened = null;

  try {
    opened = window.open(item.original, '_blank');
  } catch {
    opened = null;
  }

  if (opened) {
    try {
      opened.opener = null;
    } catch {}

    status.textContent = 'A imagem original foi aberta em outra aba para você salvar.';
  } else {
    status.textContent = 'A abertura automática foi bloqueada. Use o link "Abrir imagem original".';
  }
}

async function downloadOriginal(item, ui) {
  ui.button.disabled = true;
  ui.link.hidden = true;
  ui.status.textContent = 'Preparando download…';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT);

  try {
    const separator = item.original.includes('?') ? '&' : '?';
    const downloadUrl = `${item.original}${separator}nook-download=${Date.now()}`;
    const response = await fetch(downloadUrl, { signal: controller.signal, mode: 'cors' });

    if (!response.ok) {
      throw new Error(`status ${response.status}`);
    }

    const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();

    if (!contentType.startsWith('image/')) {
      throw new Error(`content-type inesperado: ${contentType || 'ausente'}`);
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const downloadLink = createElement('a', {
      href: objectUrl,
      download: friendlyFileName(item, contentType),
    });

    document.body.append(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);

    ui.status.textContent = 'Download iniciado com o nome do wallpaper.';
  } catch (error) {
    const reason = error?.name === 'AbortError' ? 'tempo esgotado' : error?.message || 'falha de rede';
    console.warn(`[nook] download direto indisponível (${reason}); usando fallback.`);
    fallbackToOriginal(item, ui);
  } finally {
    clearTimeout(timer);
    ui.button.disabled = false;
  }
}

export function createModal() {
  const dialog = createElement('dialog', { class: 'modal', 'aria-label': 'Detalhes do wallpaper' });
  document.body.append(dialog);

  let lastTrigger = null;

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    if (dialog.open) {
      return;
    }

    dialog.replaceChildren();

    const target = lastTrigger?.isConnected ? lastTrigger : document.querySelector('#conteudo');
    lastTrigger = null;
    target?.focus();
  });

  function buildMedia(item) {
    const media = createElement('div', { class: 'modal__media' });
    const loading = createElement('p', { class: 'modal__media-state', text: 'Carregando imagem original…' });
    const image = createElement('img', {
      class: 'modal__image',
      alt: displayNameFromPath(item.original),
      decoding: 'async',
      hidden: true,
    });
    const error = createElement('div', { class: 'modal__media-error', hidden: true }, [
      createElement('p', { text: 'Não foi possível carregar a imagem original.' }),
    ]);
    const retry = createElement('button', { class: 'button', type: 'button', text: 'Tentar novamente' });

    error.append(retry);

    const applySource = (cacheBust = false) => {
      loading.hidden = false;
      error.hidden = true;
      image.hidden = true;

      const separator = item.original.includes('?') ? '&' : '?';
      image.src = cacheBust ? `${item.original}${separator}retry=${Date.now()}` : item.original;
    };

    image.addEventListener('load', () => {
      loading.hidden = true;
      image.hidden = false;
    });

    image.addEventListener('error', () => {
      loading.hidden = true;
      image.hidden = true;
      error.hidden = false;
    });

    retry.addEventListener('click', () => applySource(true));

    media.append(loading, image, error);
    applySource();

    return media;
  }

  function buildMetadata(item) {
    const rows = [];
    const addRow = (label, value) => {
      if (value === undefined || value === null || value === '') {
        return;
      }

      rows.push(
        createElement('div', { class: 'meta__row' }, [
          createElement('dt', { text: label }),
          createElement('dd', { text: String(value) }),
        ]),
      );
    };

    addRow('Resolução', item.resolution);

    const derived = deriveResolution(item.resolution);

    if (derived) {
      addRow('Orientação', derived.orientation);
      addRow('Proporção', derived.ratio);
    }

    return createElement('dl', { class: 'meta' }, rows);
  }

  function buildContent(item) {
    const closeIcon = createElementSVG(
      'svg',
      {
        viewBox: '0 0 16 16',
        width: '16',
        height: '16',
        'aria-hidden': 'true',
        focusable: 'false',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linecap': 'round',
      },
      [createElementSVG('path', { d: 'M4.25 4.25l7.5 7.5M11.75 4.25l-7.5 7.5' })],
    );

    const close = createElement(
      'button',
      {
        class: 'modal__close',
        type: 'button',
        'aria-label': 'Fechar detalhes',
        title: 'Fechar detalhes',
      },
      [closeIcon],
    );

    close.addEventListener('click', () => dialog.close());

    const download = createElement('button', {
      class: 'button button--primary modal__download',
      type: 'button',
      text: 'Baixar imagem',
    });
    const status = createElement('p', {
      class: 'modal__status',
      role: 'status',
      'aria-live': 'polite',
    });
    const fallbackLink = createElement('a', {
      class: 'modal__fallback',
      href: item.original,
      target: '_blank',
      rel: 'noopener',
      text: 'Abrir imagem original',
      hidden: true,
    });

    download.addEventListener('click', () =>
      downloadOriginal(item, { button: download, status, link: fallbackLink }),
    );

    return createElement('div', { class: 'modal__panel' }, [
      createElement('div', { class: 'modal__toolbar' }, [close]),
      createElement('div', { class: 'modal__body' }, [
        buildMedia(item),
        createElement('div', { class: 'modal__info' }, [
          buildMetadata(item),
          createElement('div', { class: 'modal__actions' }, [download, status, fallbackLink]),
        ]),
      ]),
    ]);
  }

  return {
    open(item, trigger) {
      lastTrigger = trigger ?? null;
      dialog.replaceChildren(buildContent(item));
      dialog.showModal();
    },
    isOpen() {
      return dialog.open;
    },
  };
}
