import type { Reader } from '../schema.ts';
import { claudeReader } from './claude.ts';
import { codebuddyReader, workbuddyReader } from './codebuddy.ts';
import { codexReader } from './codex.ts';

export const readers: Reader[] = [claudeReader, codexReader, codebuddyReader, workbuddyReader];
