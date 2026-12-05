import { CatalogError } from './errors.js';

export async function fetchJson(baseUrl, file) {
  let response;

  try {
    response = await fetch(new URL(file, baseUrl));
  } catch (cause) {
    throw new CatalogError('network', `Não foi possível buscar ${file}.`, {
      file,
      detail: cause instanceof Error ? cause.message : '',
    });
  }

  if (!response.ok) {
    throw new CatalogError('http', `${file} respondeu com status ${response.status}.`, {
      file,
      status: response.status,
    });
  }

  try {
    return await response.json();
  } catch {
    throw new CatalogError('json', `${file} não contém JSON válido.`, { file });
  }
}
