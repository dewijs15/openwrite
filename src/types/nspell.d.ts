declare module 'nspell' {
  interface NSpell {
    correct(word: string): boolean;
    suggest(word: string): string[];
    add(word: string): NSpell;
    remove(word: string): NSpell;
    wordCharacters(): string;
    spell(word: string): boolean;
  }
  function nspell(aff: string | Uint8Array | Buffer, dic?: string | Uint8Array | Buffer): NSpell;
  export default nspell;
}
