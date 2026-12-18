import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const here = path.dirname(fileURLToPath(import.meta.url));

const config: NextConfig = {
  // The app imports the report schema and insights straight from ../../packages.
  turbopack: { root: path.join(here, '../..') },
  outputFileTracingRoot: path.join(here, '../..'),
  // libSQL ships a native binding for local files; it must be required, not bundled.
  serverExternalPackages: ['@libsql/client', 'libsql'],
  devIndicators: false,
};

export default config;
