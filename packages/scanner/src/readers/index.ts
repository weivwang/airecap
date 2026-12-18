import type { Reader } from '../schema.js';
import { claudeReader } from './claude.js';
import { codexReader } from './codex.js';

export const readers: Reader[] = [claudeReader, codexReader];
