import { isFilledText, isObject } from '../utils/guards.js';
import { CatalogError } from './errors.js';
import { fetchJson } from './http.js';
import { normalizeWallpaper } from './wallpaper.js';

const CATALOG_FILE = 'data/wallpapers.json';

export function normalizeCatalog(raw) {
  if (!Array.isArray(raw)) {
    throw new CatalogError('invalid', `${CATALOG_FILE} deve conter uma lista de wallpapers.`, {
      file: CATALOG_FILE,
      detail: 'o valor raiz precisa ser um array',
    });
  }

  const items = [];
  const warnings = [];
  const seenIds = new Set();

  raw.forEach((entry, index) => {
    const id = isObject(entry) && isFilledText(entry.id) ? entry.id.trim() : '';
    const result = normalizeWallpaper(entry);

    if (result.skipped) {
      warnings.push({ index, id, skipped: true, messages: result.messages });
      return;
    }

    if (seenIds.has(id)) {
      warnings.push({
        index,
        id,
        skipped: true,
        messages: ['id duplicado; a primeira ocorrência foi mantida'],
      });
      return;
    }

    seenIds.add(id);
    items.push(result.item);

    if (result.messages.length > 0) {
      warnings.push({ index, id, skipped: false, messages: result.messages });
    }
  });

  return { items, warnings };
}

export async function loadCatalog({ baseUrl = document.baseURI } = {}) {
  const raw = await fetchJson(baseUrl, CATALOG_FILE);
  return normalizeCatalog(raw);
}
