#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, watch } from 'node:fs';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { slugify } from '../assets/js/utils/strings.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG_FILE = path.join(ROOT_DIR, 'data', 'wallpapers.json');
const WALLPAPERS_DIR = path.join(ROOT_DIR, 'wallpapers');
const CATALOG_LABEL = 'data/wallpapers.json';
const WALLPAPERS_LABEL = 'wallpapers/';
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif']);
const REFERENCE_FIELDS = ['thumbnail', 'original'];
const RESOLUTION_PATTERN = /^[1-9]\d{1,4}x[1-9]\d{1,4}$/;
const RISKY_CHARS = /[?#%]/;
const WATCH_DEBOUNCE_MS = 500;
const IDENTIFY_TIMEOUT_MS = 15000;

class ArgsError extends Error {
  constructor(message) {
    super(message);
    this.exitCode = 2;
  }
}

function parseArgs(argv) {
  const options = { watch: false, dryRun: false, check: false, help: false };

  for (const arg of argv) {
    if (arg === '--watch') options.watch = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--check') options.check = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new ArgsError(`opção desconhecida: ${arg}`);
  }

  if (options.check && options.watch) {
    throw new ArgsError('--check não pode ser combinado com --watch.');
  }

  return options;
}

function printHelp() {
  console.log(
    [
      'Sincroniza data/wallpapers.json com as imagens de wallpapers/.',
      '',
      'Uso: node scripts/sync-catalog.mjs [opção]',
      '',
      'Opções:',
      '  (sem opção)  adiciona ao catálogo os arquivos ainda não registrados',
      '  --dry-run    mostra o que faria, sem gravar nada',
      '  --check      não grava; termina com código 1 se houver pendências',
      '  --watch      sincroniza e depois observa wallpapers/ até Ctrl+C',
      '  --help       esta mensagem',
      '',
      'Também disponível via npm: npm run sync | sync:dry | sync:check | sync:watch',
      '',
      'Regras:',
      `  • só imagens (${[...IMAGE_EXTENSIONS].join(', ')}), sem subpastas`,
      '  • entradas existentes são preservadas na íntegra (ids, ordem, externas)',
      '  • nada é removido do catálogo; entradas inválidas apenas geram aviso',
      '  • resolution é detectada com identify/magick; se indisponível, o campo é omitido',
    ].join('\n'),
  );
}

async function readCatalog() {
  let raw;

  try {
    raw = await readFile(CATALOG_FILE, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw new Error(`não foi possível ler ${CATALOG_LABEL}: ${error.message}`);
  }

  let data;

  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${CATALOG_LABEL} não é JSON válido (${error.message}) — nada foi alterado.`);
  }

  if (!Array.isArray(data)) {
    throw new Error(`${CATALOG_LABEL} precisa conter uma lista — nada foi alterado.`);
  }

  return data;
}

async function listWallpaperFiles() {
  let entries;

  try {
    entries = await readdir(WALLPAPERS_DIR, { withFileTypes: true });
  } catch (error) {
    throw new Error(`não foi possível ler ${WALLPAPERS_LABEL}: ${error.message}`);
  }

  const images = [];
  const ignored = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }

    if (entry.isDirectory()) {
      ignored.push(`${entry.name}/ (subdiretório ignorado — wallpapers/ deve ser plano)`);
      continue;
    }

    if (!entry.isFile()) {
      ignored.push(`${entry.name} (não é arquivo regular)`);
      continue;
    }

    if (!IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      ignored.push(`${entry.name} (extensão não suportada)`);
      continue;
    }

    images.push(entry.name);
  }

  images.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { images, ignored };
}

function detectResolution(fileName) {
  const absolute = path.join(WALLPAPERS_DIR, fileName);
  const attempts = [
    ['identify', ['-ping', '-format', '%wx%h\\n', absolute]],
    ['magick', ['identify', '-ping', '-format', '%wx%h\\n', absolute]],
  ];
  let sawBinary = false;

  for (const [command, args] of attempts) {
    const result = spawnSync(command, args, { encoding: 'utf8', timeout: IDENTIFY_TIMEOUT_MS });

    if (result.error && result.error.code === 'ENOENT') {
      continue;
    }

    sawBinary = true;

    if (result.status !== 0) {
      continue;
    }

    const firstFrame = String(result.stdout ?? '').split('\n')[0].trim();

    if (RESOLUTION_PATTERN.test(firstFrame)) {
      return { value: firstFrame, reason: null };
    }
  }

  return {
    value: null,
    reason: sawBinary ? 'a leitura das dimensões falhou' : 'identify/magick não encontrado',
  };
}

function uniqueId(candidate, usedIds) {
  const base = candidate || 'wallpaper';

  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }

  let suffix = 2;
  while (usedIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }

  const id = `${base}-${suffix}`;
  usedIds.add(id);
  return id;
}

function inspectCatalog(catalog) {
  const registeredRefs = new Set();
  const usedIds = new Set();
  const malformed = [];
  const missingFiles = [];

  catalog.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      malformed.push(`#${index + 1} (não é objeto de metadados)`);
      return;
    }

    const hasRequiredRefs = REFERENCE_FIELDS.every(
      (field) => typeof entry[field] === 'string' && entry[field].trim() !== '',
    );
    const hasId = typeof entry.id === 'string' && entry.id.trim() !== '';

    if (!hasId || !hasRequiredRefs) {
      malformed.push(`#${index + 1}${entry.id ? ` (${entry.id})` : ''} (faltam campos obrigatórios)`);
    }

    if (hasId) {
      usedIds.add(entry.id.trim());
    }

    for (const field of REFERENCE_FIELDS) {
      const value = entry[field];
      if (typeof value !== 'string' || !value.startsWith(WALLPAPERS_LABEL)) {
        continue;
      }

      registeredRefs.add(value);

      if (!existsSync(path.join(ROOT_DIR, value))) {
        missingFiles.push(`${value}${entry.id ? ` (id "${entry.id}")` : ''}`);
      }
    }
  });

  return { registeredRefs, usedIds, malformed, missingFiles: [...new Set(missingFiles)] };
}

async function writeCatalog(catalog) {
  const temporary = path.join(path.dirname(CATALOG_FILE), '.wallpapers.json.tmp');
  await mkdir(path.dirname(CATALOG_FILE), { recursive: true });
  await writeFile(temporary, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
  await rename(temporary, CATALOG_FILE);
}

async function sync({ dryRun = false, check = false } = {}) {
  const catalog = await readCatalog();
  const { images, ignored } = await listWallpaperFiles();
  const { registeredRefs, usedIds, malformed, missingFiles } = inspectCatalog(catalog);

  const pending = images.filter((name) => !registeredRefs.has(`${WALLPAPERS_LABEL}${name}`));
  const added = [];

  for (const name of pending) {
    const stem = name.slice(0, name.length - path.extname(name).length);
    const id = uniqueId(slugify(stem), usedIds);
    const reference = `${WALLPAPERS_LABEL}${name}`;
    const detected = detectResolution(name);
    const item = { id, thumbnail: reference, original: reference };

    if (detected.value) {
      item.resolution = detected.value;
    }

    catalog.push(item);
    added.push({
      name,
      id,
      resolution: detected.value,
      resolutionReason: detected.reason,
      risky: RISKY_CHARS.test(name),
    });
  }

  if (!dryRun && added.length > 0) {
    await writeCatalog(catalog);
  }

  return {
    added,
    total: catalog.length,
    dryRun,
    check,
    malformed,
    missingFiles,
    ignored,
    unchanged: added.length === 0,
  };
}

function warningsSignature(report) {
  return JSON.stringify([report.malformed, report.missingFiles, report.ignored]);
}

function printReport(report, { quietNoChanges = false, quietWarnings = false } = {}) {
  const lines = [];

  if (report.check && report.added.length > 0) {
    lines.push('check — nada foi gravado; há imagens pendentes');
  } else if (report.dryRun && report.added.length > 0) {
    lines.push('dry-run — nada foi gravado');
  }

  for (const item of report.added) {
    const details = [
      item.resolution ? item.resolution : `sem resolution (${item.resolutionReason})`,
      item.risky ? 'atenção: nome contém ?, # ou % (pode quebrar a URL)' : null,
    ].filter(Boolean);

    lines.push(`+ ${item.id}  ←  ${WALLPAPERS_LABEL}${item.name}  [${details.join('; ')}]`);
  }

  if (report.unchanged && !quietNoChanges) {
    lines.push(`= sem mudanças: todos os arquivos de ${WALLPAPERS_LABEL} já estão registrados`);
  }

  if (!quietWarnings) {
    for (const entry of report.malformed) {
      lines.push(`aviso: entrada fora do contrato mantida: ${entry}`);
    }

    for (const localPath of report.missingFiles) {
      lines.push(`aviso: arquivo local não encontrado para ${localPath}`);
    }

    for (const entry of report.ignored) {
      lines.push(`ignorado: ${entry}`);
    }
  }

  const summary = report.added.length > 0
    ? `${report.added.length} adicionado(s) — ${report.total} item(ns) em ${CATALOG_LABEL}`
    : `${report.total} item(ns) em ${CATALOG_LABEL}`;

  lines.push(summary);

  for (const line of lines) {
    const isWarning = line.startsWith('aviso:') || line.startsWith('ignorado:');
    console.log(isWarning ? `  ${line}` : line);
  }
}

async function watchMode() {
  let running = false;
  let queued = false;
  let firstRun = true;
  let lastWarnings = null;

  const execute = async () => {
    if (running) {
      queued = true;
      return;
    }

    running = true;

    try {
      const report = await sync();
      const signature = warningsSignature(report);

      printReport(report, {
        quietNoChanges: !firstRun,
        quietWarnings: !firstRun && signature === lastWarnings,
      });

      lastWarnings = signature;
      firstRun = false;
    } catch (error) {
      console.error(`[erro] ${error.message}`);
    } finally {
      running = false;

      if (queued) {
        queued = false;
        await execute();
      }
    }
  };

  await execute();

  let watcher = null;
  let pendingTimer = null;

  try {
    watcher = watch(WALLPAPERS_DIR, () => {
      if (pendingTimer) {
        clearTimeout(pendingTimer);
      }
      pendingTimer = setTimeout(() => {
        void execute();
      }, WATCH_DEBOUNCE_MS);
    });
  } catch (error) {
    throw new Error(`não foi possível observar ${WALLPAPERS_LABEL}: ${error.message}`);
  }

  console.log(`observando ${WALLPAPERS_LABEL} — Ctrl+C para parar.`);

  await new Promise((resolve) => {
    process.once('SIGINT', () => {
      if (pendingTimer) {
        clearTimeout(pendingTimer);
      }
      watcher.close();
      console.log('\nobservação encerrada.');
      resolve();
    });
  });
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    printHelp();
    return 0;
  }

  if (options.watch) {
    await watchMode();
    return 0;
  }

  const report = await sync({ dryRun: options.dryRun || options.check, check: options.check });
  printReport(report);

  if (options.check && report.added.length > 0) {
    return 1;
  }

  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    const prefix = error instanceof ArgsError ? 'uso inválido' : 'erro';
    console.error(`${prefix}: ${error.message}`);
    process.exitCode = error.exitCode ?? 1;
  });
