import { describe, expect, it } from 'vitest';
import { tokenize } from '../src/index.ts';

describe('tokenize', () => {
  it('normalisiert, entfernt Stoppwörter und Endungen', () => {
    expect(tokenize('Die Kündigungen der Verträge')).toEqual(['kundig', 'vertrag']);
    expect(tokenize('Kündigung')).toEqual(['kundig']);
  });
  it('liefert bei leerem Text nichts', () => {
    expect(tokenize('')).toEqual([]);
  });
  it('faltet Umlaute und ß, trennt an Satzzeichen', () => {
    expect(tokenize('Straße/Größe, Öl')).toEqual(['strass', 'gross', 'ol']);
  });
  it('kürzt eine Endung nur, wenn mindestens vier Zeichen bleiben', () => {
    expect(tokenize('Rollen')).toEqual(['roll']);
    expect(tokenize('Bein')).toEqual(['bein']);
    expect(tokenize('Haus')).toEqual(['haus']);
  });
  it('verwirft einzelne Zeichen und reine Stoppwörter', () => {
    expect(tokenize('a der die und')).toEqual([]);
  });
  it('behält Ziffern', () => {
    expect(tokenize('Paragraf 626')).toEqual(['paragraf', '626']);
  });
});
