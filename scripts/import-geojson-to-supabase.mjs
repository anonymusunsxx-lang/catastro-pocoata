import { createClient } from '@supabase/supabase-js';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(path.resolve(process.cwd(), '.env'));
  } catch {
    // Sin .env: se usan las variables del entorno del proceso.
  }
}

const DEFAULT_GEOJSON_ROOT = path.join('public', 'data');
const DEFAULT_SINGLE_FILE = 'datos.geojson';
const DEFAULT_BATCH_ROWS = 500;
const DEFAULT_BATCH_BYTES = 1_500_000;

const dryRun = process.argv.includes('--dry-run');
const explicitFile = process.argv.slice(2).find((argument) => !argument.startsWith('--'));

if (process.argv.includes('--help')) {
  console.log(`Uso:
  npm run import:geojson -- [archivo.geojson] [--dry-run]

Sin argumento de archivo se recorren recursivamente los .geojson del directorio GEOJSON_ROOT.
Si existe el archivo por defecto (${DEFAULT_SINGLE_FILE}) en la raíz del proyecto, se importa solo ese archivo.

Variables requeridas:
  SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

Variables opcionales:
  GEOJSON_FILE          Archivo único a importar (equivale al argumento posicional)
  GEOJSON_ROOT          Directorio que se recorrerá recursivamente (por defecto: ${DEFAULT_GEOJSON_ROOT})
  GEOJSON_BATCH_ROWS    Máximo de features por llamada RPC (por defecto: ${DEFAULT_BATCH_ROWS})
  GEOJSON_BATCH_BYTES   Máximo aproximado de bytes JSON por llamada RPC (por defecto: ${DEFAULT_BATCH_BYTES})`);
  process.exit(0);
}

const requestedFile = explicitFile ?? process.env.GEOJSON_FILE;
const defaultFile = path.resolve(process.cwd(), DEFAULT_SINGLE_FILE);
const singleFile = requestedFile
  ? path.resolve(process.cwd(), requestedFile)
  : (await fileExists(defaultFile))
    ? defaultFile
    : null;

const geoJsonRoot = path.resolve(process.cwd(), process.env.GEOJSON_ROOT ?? DEFAULT_GEOJSON_ROOT);
const maxRows = positiveIntegerFromEnvironment('GEOJSON_BATCH_ROWS', DEFAULT_BATCH_ROWS);
const maxBytes = positiveIntegerFromEnvironment('GEOJSON_BATCH_BYTES', DEFAULT_BATCH_BYTES);

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!dryRun && (!supabaseUrl || !serviceRoleKey)) {
  throw new Error(
    [
      'Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.',
      'Crea un archivo .env en la raíz (se carga automáticamente) con:',
      '  SUPABASE_URL=http://127.0.0.1:54321',
      '  SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY de `npx supabase status -o env`>',
      'Para Supabase en la nube usa la URL del proyecto y la service_role key del dashboard.',
    ].join('\n'),
  );
}

const supabase = dryRun
  ? null
  : createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

const files = singleFile ? [singleFile] : await listGeoJsonFiles(geoJsonRoot);
if (files.length === 0) {
  throw new Error(`No se encontraron archivos .geojson en ${geoJsonRoot}.`);
}

let importedFeatures = 0;
let skippedFeatures = 0;
let batch = [];
let batchBytes = 0;

for (const filePath of files) {
  const sourceFile = path.relative(process.cwd(), filePath).split(path.sep).join('/');
  const document = JSON.parse(await readFile(filePath, 'utf8'));
  const features = getFeatures(document, sourceFile);

  for (const [featureIndex, feature] of features.entries()) {
    const row = featureToRow(feature, sourceFile, featureIndex);
    if (row === null) {
      skippedFeatures += 1;
      continue;
    }

    const rowBytes = Buffer.byteLength(JSON.stringify(row), 'utf8');
    if (batch.length > 0 && (batch.length >= maxRows || batchBytes + rowBytes > maxBytes)) {
      await flushBatch();
    }

    batch.push(row);
    batchBytes += rowBytes;

    if (batch.length >= maxRows || batchBytes >= maxBytes) {
      await flushBatch();
    }
  }
}

await flushBatch();

console.log(
  `${dryRun ? 'Validación finalizada' : 'Importación finalizada'}: ${importedFeatures} features procesadas, ${skippedFeatures} omitidas sin geometría, ${files.length} archivos leídos.`,
);

async function flushBatch() {
  if (batch.length === 0) {
    return;
  }

  const rowsToSend = batch;
  batch = [];
  batchBytes = 0;

  if (dryRun) {
    importedFeatures += rowsToSend.length;
    return;
  }

  const { data, error } = await supabase.rpc('import_mapa_geo_features', {
    p_features: rowsToSend,
  });

  if (error) {
    throw new Error(
      `No se pudo importar un lote de ${rowsToSend.length} features: ${error.message}`,
    );
  }

  importedFeatures += Number(data ?? 0);
  console.log(`Importadas ${importedFeatures} features...`);
}

async function fileExists(filePath) {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

async function listGeoJsonFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return listGeoJsonFiles(entryPath);
      }

      return entry.isFile() && entry.name.toLowerCase().endsWith('.geojson') ? [entryPath] : [];
    }),
  );

  return nestedFiles.flat().sort((left, right) => left.localeCompare(right));
}

function getFeatures(document, sourceFile) {
  if (document?.type === 'FeatureCollection' && Array.isArray(document.features)) {
    return document.features;
  }

  if (document?.type === 'Feature') {
    return [document];
  }

  throw new Error(`${sourceFile} no es un GeoJSON Feature ni FeatureCollection válido.`);
}

function featureToRow(feature, sourceFile, featureIndex) {
  if (feature?.type !== 'Feature') {
    throw new Error(`${sourceFile}, feature ${featureIndex}: se esperaba un objeto Feature.`);
  }

  if (feature.geometry === null || feature.geometry === undefined) {
    return null;
  }

  if (typeof feature.geometry.type !== 'string' || feature.geometry.coordinates === undefined) {
    throw new Error(`${sourceFile}, feature ${featureIndex}: geometría GeoJSON inválida.`);
  }

  const properties = feature.properties ?? {};
  if (typeof properties !== 'object' || Array.isArray(properties)) {
    throw new Error(`${sourceFile}, feature ${featureIndex}: properties debe ser un objeto.`);
  }

  return {
    source_file: sourceFile,
    feature_index: featureIndex,
    feature_id: asText(feature.id),
    subclasses: asText(properties.SubClasses),
    layer: asText(properties.Layer),
    color: asInteger(properties.Color, sourceFile, featureIndex, 'Color'),
    text: asText(properties.Text),
    name: asText(properties.name),
    linetype: asText(properties.Linetype),
    entity_handle: asText(properties.EntityHandle),
    is_geo: asBoolean(properties._geo, sourceFile, featureIndex, '_geo'),
    source_id: asText(properties._id),
    properties,
    geometry: feature.geometry,
  };
}

function positiveIntegerFromEnvironment(name, fallback) {
  const value = process.env[name];
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} debe ser un entero positivo.`);
  }

  return parsed;
}

function asText(value) {
  if (value === undefined || value === null) {
    return null;
  }

  return typeof value === 'string' ? value : String(value);
}

function asInteger(value, sourceFile, featureIndex, propertyName) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new Error(`${sourceFile}, feature ${featureIndex}: ${propertyName} debe ser un entero.`);
  }

  return value;
}

function asBoolean(value, sourceFile, featureIndex, propertyName) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'boolean') {
    throw new Error(`${sourceFile}, feature ${featureIndex}: ${propertyName} debe ser booleano.`);
  }

  return value;
}
