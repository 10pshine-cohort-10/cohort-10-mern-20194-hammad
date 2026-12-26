/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NOTE_COLORS } from '../utils/notesQuery';

/** WCAG 2 AA for normal text. */
const AA = 4.5;

type Tokens = Record<string, string>;

const css = readFileSync(join(__dirname, 'variables.css'), 'utf8');
const [lightCss = '', darkCss = ''] = css.split("[data-theme='dark']");

const tokensIn = (source: string): Tokens =>
  Object.fromEntries(
    Array.from(
      source.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/g),
      ([, name = '', hex = '']): [string, string] => [name, hex],
    ),
  );

const light = tokensIn(lightCss);
const themes: [string, Tokens][] = [
  ['light', light],
  ['dark', { ...light, ...tokensIn(darkCss) }],
];

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The pairs below AA, as "text on background: ratio". */
function failures(tokens: Tokens, pairs: [text: string, background: string][]): string[] {
  return pairs.flatMap(([text, background]) => {
    const [a, b] = [tokens[text], tokens[background]];
    if (!a || !b) return [`${text} on ${background}: missing`];
    const ratio = contrast(a, b);
    return ratio < AA ? [`${text} on ${background}: ${ratio.toFixed(2)}`] : [];
  });
}

describe.each(themes)('%s theme contrast', (_name, tokens) => {
  it('keeps text readable on every surface', () => {
    const surfaces = ['color-bg', 'color-surface', 'color-surface-2'];
    const texts = ['color-text', 'color-text-muted', 'color-accent', 'color-danger'];
    expect(
      failures(
        tokens,
        surfaces.flatMap((surface) => texts.map((text): [string, string] => [text, surface])),
      ),
    ).toEqual([]);
  });

  it('keeps buttons and tinted areas readable', () => {
    expect(
      failures(tokens, [
        ['color-accent-text', 'color-accent'],
        ['color-accent-text', 'color-accent-hover'],
        ['color-text-inverse', 'color-danger'],
        ['color-text-inverse', 'color-danger-hover'],
        ['color-accent', 'color-accent-soft'],
        ['color-danger', 'color-danger-soft'],
        ['color-text', 'color-warning-soft'],
        ['color-warning', 'color-warning-soft'],
        ['color-success', 'color-success-soft'],
      ]),
    ).toEqual([]);
  });

  it('keeps text readable on every note colour', () => {
    const texts = [
      'color-text',
      'note-text-muted',
      'note-accent',
      'note-accent-hover',
      'note-danger',
    ];
    const colors = NOTE_COLORS.filter((color) => color !== 'default');
    expect(
      failures(
        tokens,
        colors.flatMap((color) => texts.map((text): [string, string] => [text, `note-${color}`])),
      ),
    ).toEqual([]);
  });
});
