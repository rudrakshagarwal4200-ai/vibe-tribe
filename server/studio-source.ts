/// <reference path="./studio-source-module.d.ts" />
import snapshot from './.generated/studio-source.snapshot.txt';
import { StudioError } from './vibe-studio.ts';

const files: Readonly<Record<string, string>> = JSON.parse(snapshot);
const paths = Object.keys(files).sort();

export function sourceFiles(): string[] {
  return paths;
}

export function sourceText(path: unknown): string | undefined {
  return typeof path === 'string' && Object.hasOwn(files, path) ? files[path] : undefined;
}

export function sourceLines(path: unknown, start: unknown = 1, count: unknown = 100) {
  const text = sourceText(path);
  if (text === undefined) throw new StudioError('Choose a path from list_project_files.');
  if (
    typeof start !== 'number' ||
    !Number.isSafeInteger(start) ||
    start < 1 ||
    typeof count !== 'number' ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 160
  )
    throw new StudioError('Choose a positive start line and 1–160 lines.');
  const lines = text.split('\n');
  if (start > lines.length) throw new StudioError('The start line is past the end of the file.');
  const end = Math.min(lines.length, start + count - 1);
  return {
    path,
    startLine: start,
    endLine: end,
    totalLines: lines.length,
    text: lines.slice(start - 1, end).join('\n'),
  };
}
