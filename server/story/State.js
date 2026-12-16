// Estado da história, um só para o grupo inteiro: o que já aconteceu, os itens de história, as missões e os enigmas.
// É só dados (toJSON / from), para poder virar jogo salvo.
export class StoryState {
  constructor(d = {}) {
    this.flags = new Set(d.flags); this.items = new Map(d.items); this.had = new Set(d.had);   // had: tudo o que já passou pela mão do grupo
    this.quests = new Map(d.quests);      // id -> { stage, done }
    this.puzzles = new Map(d.puzzles);    // id -> { solved, ...estado do tipo }
    this.docs = new Set(d.docs);          // textos já lidos
    this.once = new Set(d.once);          // falas e gatilhos que só valem uma vez
    this.checkpoint = d.checkpoint || null;
  }
  toJSON() { const o = {}; for (const [k, v] of Object.entries(this)) o[k] = v instanceof Map || v instanceof Set ? [...v] : v; return o; }
  puzzle(id) { if (!this.puzzles.has(id)) this.puzzles.set(id, { solved: false }); return this.puzzles.get(id); }
}
