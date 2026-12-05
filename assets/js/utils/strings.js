export function slugify(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extensionFromUrl(url) {
  try {
    const { pathname } = new URL(url, document.baseURI);
    const match = /\.([a-z0-9]{2,5})$/i.exec(pathname);
    return match ? `.${match[1].toLowerCase()}` : '';
  } catch {
    return '';
  }
}

export function displayNameFromPath(path) {
  const fileName = String(path).split('/').pop() ?? '';
  const withoutExtension = fileName.replace(/\.[a-z0-9]{2,5}$/i, '');
  return withoutExtension.replace(/[_-]+/g, ' ').trim();
}
