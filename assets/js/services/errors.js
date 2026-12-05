

export class CatalogError extends Error {
  constructor(kind, message, details = {}) {
    super(message);
    this.name = 'CatalogError';
    this.kind = kind;
    this.file = details.file ?? '';
    this.status = details.status ?? 0;
    this.detail = details.detail ?? '';
  }
}
