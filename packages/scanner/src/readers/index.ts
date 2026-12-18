import type { Reader } from '../schema.ts';
import { claudeReader } from './claude.ts';
import { codexReader } from './codex.ts';

export const readers: Reader[] = [claudeReader, codexReader];
