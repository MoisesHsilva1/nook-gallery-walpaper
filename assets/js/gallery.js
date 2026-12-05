

import { createElement } from './utils/dom.js';
import { displayNameFromPath } from './utils/strings.js';

const BATCH_SIZE = 30;

export function createGallery({ items, onOpen }) {
  const list = createElement('ul', { class: 'gallery', 'aria-labelledby': 'titulo-galeria' });
  const root = createElement('div', { class: 'gallery__wrap' }, [list]);
  const sentinel = createElement('div', { class: 'gallery__sentinel', 'aria-hidden': 'true' });

  let index = 0;
  let observer = null;

  function appendBatch() {
    const batch = items.slice(index, index + BATCH_SIZE);
    index += batch.length;

    for (const item of batch) {
      list.append(createCard(item));
    }

    if (index >= items.length) {
      observer?.disconnect();
      observer = null;
      sentinel.remove();
    }
  }

  function createCard(item) {
    const card = createElement('li', { class: 'card', 'data-item-id': item.id });
    const frame = createElement('div', { class: 'card__frame' });

    if (item.resolution) {
      const [width, height] = item.resolution.split('x');
      frame.style.setProperty('--card-ratio', `${width} / ${height}`);
      frame.dataset.ratio = 'true';
    }

    const name = displayNameFromPath(item.thumbnail);

    const placeholder = createElement('span', { class: 'card__placeholder', 'aria-hidden': 'true' });
    const image = createElement('img', {
      class: 'card__img',
      src: item.thumbnail,
      alt: name,
      loading: 'lazy',
      decoding: 'async',
    });

    const openButton = createElement('button', {
      class: 'card__open sr-only',
      type: 'button',
      text: name,
      'aria-label': `Ver detalhes: ${name}`,
    });

    const error = createElement('div', { class: 'card__error', hidden: true }, [
      createElement('p', { class: 'card__error-name', text: name }),
      createElement('p', { class: 'card__error-text', text: 'Imagem indisponível' }),
    ]);

    const retry = createElement('button', {
      class: 'button card__retry',
      type: 'button',
      text: 'Tentar novamente',
    });

    error.append(retry);

    image.addEventListener('load', () => {
      image.classList.add('is-loaded');
      frame.classList.add('is-loaded');
      placeholder.hidden = true;
    });

    image.addEventListener('error', () => {
      image.hidden = true;
      placeholder.hidden = true;
      error.hidden = false;
      frame.classList.add('card__frame--error');
    });

    retry.addEventListener('click', (event) => {
      event.stopPropagation();
      error.hidden = true;
      frame.classList.remove('card__frame--error');
      placeholder.hidden = false;
      image.hidden = false;
      image.classList.remove('is-loaded');
      frame.classList.remove('is-loaded');

      const separator = item.thumbnail.includes('?') ? '&' : '?';
      image.src = `${item.thumbnail}${separator}retry=${Date.now()}`;
    });

    frame.append(placeholder, image, error);

    frame.addEventListener('click', (event) => {
      if (error.contains(event.target)) {
        return;
      }

      onOpen(item, openButton);
    });

    openButton.addEventListener('click', () => onOpen(item, openButton));

    card.append(frame, openButton);

    return card;
  }

  appendBatch();

  if (index < items.length) {
    if ('IntersectionObserver' in window) {
      root.append(sentinel);
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            appendBatch();
          }
        },
        { rootMargin: '600px 0px' },
      );
      observer.observe(sentinel);
    } else {
      while (index < items.length) {
        appendBatch();
      }
    }
  }

  return {
    element: root,
    destroy() {
      observer?.disconnect();
      observer = null;
    },
  };
}
