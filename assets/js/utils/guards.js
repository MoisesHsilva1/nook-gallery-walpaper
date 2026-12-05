export const isObject = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isFilledText = (value) =>
  typeof value === 'string' && value.trim() !== '';

export const isHttpUrl = (value) =>
  typeof value === 'string' && /^https?:\/\//i.test(value);

export const isRelativePath = (value) =>
  typeof value === 'string' &&
  value !== '' &&
  !value.startsWith('/') &&
  !value.includes('\\') &&
  !value.includes('..');
