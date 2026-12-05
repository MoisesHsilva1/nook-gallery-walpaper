import { isFilledText, isHttpUrl, isObject, isRelativePath } from '../utils/guards.js';

const REQUIRED_TEXT_FIELDS = ['id', 'thumbnail', 'original'];
const IMAGE_FIELDS = ['thumbnail', 'original'];
const LOCAL_PATH_PREFIX = 'wallpapers/';
const RESOLUTION_PATTERN = /^([1-9]\d{1,4})x([1-9]\d{1,4})$/;

function isValidImageReference(value) {
  if (isHttpUrl(value)) {
    return true;
  }

  return value.startsWith(LOCAL_PATH_PREFIX) && isRelativePath(value);
}

export function normalizeWallpaper(raw) {
  if (!isObject(raw)) {
    return {
      skipped: true,
      messages: ['a entrada não é um objeto de metadados'],
    };
  }

  const problems = [];

  for (const field of REQUIRED_TEXT_FIELDS) {
    if (!isFilledText(raw[field])) {
      problems.push(`campo obrigatório ausente ou vazio: ${field}`);
    }
  }

  if (problems.length > 0) {
    return { skipped: true, messages: problems };
  }

  const item = {
    id: raw.id.trim(),
    thumbnail: raw.thumbnail.trim(),
    original: raw.original.trim(),
  };

  for (const field of IMAGE_FIELDS) {
    if (!isValidImageReference(item[field])) {
      problems.push(
        `${field} deve ser uma URL http(s) pública ou um caminho relativo em ${LOCAL_PATH_PREFIX} (ex.: ${LOCAL_PATH_PREFIX}nome.jpg)`,
      );
    }
  }

  if (problems.length > 0) {
    return { skipped: true, messages: problems };
  }

  const notices = [];

  if (raw.resolution !== undefined) {
    const match = isFilledText(raw.resolution)
      ? raw.resolution.trim().match(RESOLUTION_PATTERN)
      : null;

    if (match) {
      item.resolution = `${match[1]}x${match[2]}`;
    } else {
      notices.push(
        'resolution ignorada: use "LxA" com números positivos (ex.: "3840x2160")',
      );
    }
  }

  return { skipped: false, messages: notices, item };
}
