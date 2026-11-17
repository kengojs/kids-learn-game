// Build the game's content from the design sources:
//   content-src/<unit>.xlsx   tables designers edit in Excel (words, pets, skills, levels, steps, boss...)
//   content-src/<unit>.ink    story and dialogue, written in Ink
//   content-src/icons/*.svg   game-icons.net glyphs
//   content-src/spine/<id>/   one Spine character per folder (skeleton .json/.skel + .atlas + .png), named by the forms sheet
// into what the app loads:
//   public/content/<unit>.json       one validated JSON file (plus every line the app speaks, for TTS)
//   public/content/<unit>.ink.json   compiled Ink story
//   public/assets/...                art, icons, audio and the Rive runtime copied from the project root
// Any broken reference (unknown word, missing Ink knot, missing icon...) stops the build with a list of problems.
// Usage: node tools/build-content.mjs
import ExcelJS from 'exceljs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { Story } from 'inkjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import * as spine from '@esotericsoftware/spine-core';

// skeletons must be exported from the same Spine editor version (major.minor) as the runtime
const SPINE_RUNTIME = createRequire(import.meta.url)('@esotericsoftware/spine-core/package.json').version.split('.').slice(0, 2).join('.');

const UNITS = ['unit1-farm'];
const ROOT = '..'; // the project root holds the shared asset pipeline output (art/, img/, audio/)
const errors = [];
const fail = msg => errors.push(msg);

function copyDir(from, to, filter = () => true) {
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  let n = 0;
  for (const f of readdirSync(from)) {
    const src = join(from, f);
    if (statSync(src).isDirectory() || !filter(f)) continue;
    const dst = join(to, f);
    if (!existsSync(dst) || statSync(dst).mtimeMs < statSync(src).mtimeMs) { copyFileSync(src, dst); n++; }
  }
  return n;
}

async function readWorkbook(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const sheets = {};
  wb.eachSheet(ws => {
    const head = ws.getRow(1).values.slice(1).map(String);
    const rows = [];
    ws.eachRow((row, i) => {
      if (i === 1) return;
      const o = {};
      head.forEach((h, c) => {
        let v = row.getCell(c + 1).value;
        if (v && typeof v === 'object' && 'richText' in v) v = v.richText.map(t => t.text).join('');
        if (v && typeof v === 'object' && 'result' in v) v = v.result; // formula cells
        if (v !== null && v !== undefined && v !== '') o[h] = v;
      });
      if (Object.keys(o).length) rows.push(o);
    });
    sheets[ws.name] = { rows, sheet: ws.name };
  });
  return sheets;
}
const list = v => (v === undefined ? [] : String(v).trim().split(/\s+/));
const num = (v, where) => { const n = Number(v); if (!Number.isFinite(n)) fail(`${where}: "${v}" is not a number`); return n; };
function keyValues(rows) { // key/value sheets; "a.b" keys become nested objects
  const o = {};
  for (const { key, value } of rows) {
    const path = String(key).split('.');
    let t = o;
    path.slice(0, -1).forEach(k => { t = t[k] = t[k] || {}; });
    t[path.at(-1)] = value;
  }
  return o;
}

/* One row of the forms sheet: a Spine character in content-src/spine/<id>/.
   Reads the skeleton with the real runtime so a wrong editor version, a missing atlas page or a misspelled
   animation name is caught here instead of on a kid's tablet. Animation names left empty are guessed. */
const GUESS = {
  idle: /idle|stand|wait|breath|待机|站立|呼吸/i,
  happy: /happy|joy|cheer|win|victory|开心|胜利|欢呼/i,
  attack: /attack|atk|skill|cast|攻击|技能|释放/i,
  hit: /hurt|damage|injur|^hit$|受击|受伤|被击/i,
};
function readForm(r) {
  const id = String(r.id), dir = `content-src/spine/${id}`, where = `forms/${id}`;
  if (!existsSync(dir)) return fail(`${where}: folder ${dir} not found`);
  const files = readdirSync(dir);
  const skel = files.filter(f => /\.(json|skel)$/i.test(f)), atlas = files.filter(f => /\.atlas(\.txt)?$/i.test(f));
  if (skel.length !== 1) return fail(`${where}: need exactly one skeleton (.json or .skel) in ${dir}, found ${skel.length ? skel.join(', ') : 'none'}`);
  if (atlas.length !== 1) return fail(`${where}: need exactly one .atlas in ${dir}, found ${atlas.length ? atlas.join(', ') : 'none'}`);
  let ta;
  try { ta = new spine.TextureAtlas(readFileSync(join(dir, atlas[0]), 'utf8')); } catch (e) { return fail(`${where}: ${atlas[0]} is not a Spine atlas (${e.message})`); }
  for (const page of ta.pages) if (!files.includes(page.name)) fail(`${where}: atlas page image ${page.name} is missing from ${dir}`);
  const isJson = /\.json$/i.test(skel[0]), buf = readFileSync(join(dir, skel[0]));
  let version = '?';
  if (isJson) { try { version = JSON.parse(buf.toString('utf8')).skeleton?.spine ?? '?'; } catch { return fail(`${where}: ${skel[0]} is not valid JSON`); } }
  else { const n = buf[8 + 0]; version = buf.subarray(9, 9 + Math.max(0, (n || 1) - 1)).toString('utf8'); } // hash (8 bytes) then version string
  if (!String(version).startsWith(SPINE_RUNTIME + '.'))
    return fail(`${where}: ${skel[0]} was exported from Spine ${version}, but the game uses the Spine ${SPINE_RUNTIME} runtime. Re-export it from Spine ${SPINE_RUNTIME}`);
  let data;
  try {
    const loader = new spine.AtlasAttachmentLoader(ta);
    data = isJson ? new spine.SkeletonJson(loader).readSkeletonData(buf.toString('utf8')) : new spine.SkeletonBinary(loader).readSkeletonData(new Uint8Array(buf));
  } catch (e) { return fail(`${where}: ${skel[0]} could not be read (${e.message})`); }
  const names = data.animations.map(a => a.name);
  if (!names.length) return fail(`${where}: ${skel[0]} has no animations`);
  const anims = {};
  for (const k of Object.keys(GUESS)) {
    if (r[k]) { anims[k] = String(r[k]); if (!names.includes(anims[k])) fail(`${where}: no animation "${r[k]}" (it has: ${names.join(', ')})`); }
    else anims[k] = names.find(n => GUESS[k].test(n)) ?? (k === 'idle' ? names[0] : null);
  }
  if (r.skin && !data.skins.some(s => s.name === String(r.skin))) fail(`${where}: no skin "${r.skin}" (it has: ${data.skins.map(s => s.name).join(', ')})`);
  return {
    id, name: r.name ? String(r.name) : id, zh: r.zh ? String(r.zh) : '', evolvesTo: r.evolvesTo ? String(r.evolvesTo) : null,
    skeleton: skel[0], atlas: atlas[0], skin: r.skin ? String(r.skin) : null, scale: r.scale ? num(r.scale, where) : 1,
    anims, animations: names,
  };
}

/* Walk an Ink knot and return its beats: lines (with tags and speaker) and choice sets. */
function readKnot(story, knot) {
  const beats = [];
  story.ChoosePathString(knot);
  for (let guard = 0; guard < 200; guard++) {
    while (story.canContinue) {
      const raw = story.Continue().trim();
      const tags = Object.fromEntries(story.currentTags.map(t => { const i = t.indexOf(':'); return i < 0 ? [t.trim(), true] : [t.slice(0, i).trim(), t.slice(i + 1).trim()]; }));
      if (!raw) continue;
      const m = raw.match(/^([A-Z][A-Z ]+):\s*(.*)$/);
      beats.push({ kind: 'line', voice: m ? m[1].toLowerCase() : 'narrator', text: m ? m[2] : raw, tags });
    }
    const choices = story.currentChoices;
    if (!choices.length) break;
    const ok = choices.findIndex(c => c.tags && c.tags.includes('ok'));
    if (ok < 0) { fail(`ink knot "${knot}": a choice set has no #ok answer`); break; }
    beats.push({ kind: 'choice', options: choices.map(c => c.text.trim()), answer: choices[ok].text.trim() });
    story.ChooseChoiceIndex(ok);
  }
  return beats;
}

for (const unitId of UNITS) {
  const S = await readWorkbook(`content-src/${unitId}.xlsx`);
  const need = name => S[name]?.rows || (fail(`sheet "${name}" is missing`), []);
  const unit = keyValues(need('unit'));

  const words = {};
  need('words').forEach(r => {
    for (const k of ['art', 'zh', 'sound', 'intro']) if (!r[k]) fail(`words/${r.word}: "${k}" is empty`);
    words[String(r.word)] = { art: r.art, zh: r.zh, sound: r.sound, intro: r.intro };
  });
  const isWord = (w, where) => { if (!words[w]) fail(`${where}: unknown word "${w}"`); return w; };

  /* types and moves */
  const types = {};
  need('types').forEach(r => { types[String(r.id)] = { zh: r.zh, color: parseInt(String(r.color || '#999999').replace('#', ''), 16), emoji: r.emoji || '', strong: list(r.strong), weak: list(r.weak) }; });
  Object.entries(types).forEach(([id, t]) => [...t.strong, ...t.weak].forEach(x => { if (!types[x]) fail(`types/${id}: unknown type "${x}"`); }));
  const isType = (t, where) => { if (!types[t]) fail(`${where}: unknown type "${t}"`); return t; };
  const moves = {};
  need('moves').forEach(r => {
    const where = `moves/${r.id}`;
    if (r.effect && !['boost', 'combo', 'shield', 'heal'].includes(r.effect)) fail(`${where}: unknown effect "${r.effect}"`);
    if (r.icon && !existsSync(`content-src/icons/${r.icon}.svg`)) fail(`${where}: icon content-src/icons/${r.icon}.svg not found`);
    if (!r.icon && !r.emoji) fail(`${where}: needs an emoji or an icon`);
    moves[String(r.id)] = {
      name: r.name, zh: r.zh, type: isType(String(r.type), where), power: num(r.power, where),
      effect: r.effect || null, value: r.effect ? num(r.value, where) : 0, emoji: r.emoji || '', icon: r.icon || null, desc: r.desc || '',
    };
  });

  const levelsRows = need('levels');
  // pets: word is the pet id; words are the vocabulary it stands for (two for a fusion pet)
  const pets = need('pets').map(r => {
    const id = String(r.word), where = `pets/${id}`;
    const ws = r.words ? list(r.words) : [id];
    ws.forEach(w => isWord(w, where));
    const p = {
      word: id, words: ws, name: r.name, art: r.art ? String(r.art) : ws.map(w => words[w]?.art ?? '').join(''), unlockLevel: null,
      type: isType(String(r.type), where), base: { hp: num(r.hp, where), atk: num(r.atk, where), def: num(r.def, where) }, learnset: [],
    };
    if (r.unlockLevel !== undefined) {
      const lv = num(r.unlockLevel, where);
      if (lv < 1 || lv > levelsRows.length) fail(`${where}: unlockLevel ${lv} is not a level`);
      p.unlockLevel = lv - 1;
    }
    if (r.sprite) {
      if (!existsSync(`content-src/sprites/${r.sprite}`)) fail(`${where}: sprite content-src/sprites/${r.sprite} not found`);
      Object.assign(p, { sprite: r.sprite, frameW: num(r.frameW, where), frameH: num(r.frameH, where), idleFrames: num(r.idleFrames || 1, where) });
    }
    return p;
  });
  const petIds = new Set(pets.map(p => p.word));
  const isPet = (id, where) => { if (!petIds.has(id)) fail(`${where}: unknown pet "${id}"`); return id; };
  need('learnset').forEach((r, i) => {
    const where = `learnset row ${i + 2}`, p = pets.find(x => x.word === String(r.pet));
    if (!p) return fail(`${where}: unknown pet "${r.pet}"`);
    if (!moves[r.move]) fail(`${where}: unknown move "${r.move}"`);
    p.learnset.push({ level: num(r.level, where), move: String(r.move) });
  });
  pets.forEach(p => { p.learnset.sort((a, b) => a.level - b.level); if (!p.learnset.some(l => l.level <= 1)) fail(`pets/${p.word}: learns no move at level 1 (learnset sheet)`); });

  const growth = keyValues(need('growth'));
  for (const [k, v] of Object.entries(growth)) if (k !== 'wildDrop') growth[k] = num(v, `growth/${k}`);
  for (const k of ['startLevel', 'maxLevel', 'xpBase', 'xpStep', 'hpPerLevel', 'atkPerLevel', 'defPerLevel', 'stageBonus', 'maxMoves', 'damageScale', 'enemyDamageScale',
    'strong', 'weak', 'ownWordBonus', 'comboStep', 'comboMax', 'xpPerEnemyLevel', 'xpPerReview', 'xpPerPractice', 'coinsPerStar', 'coinsPerReview',
    'wildCoins', 'wildCoinsPerLevel', 'wildDropChance', 'repeatTrainerShare'])
    if (growth[k] === undefined) fail(`growth: "${k}" is missing`);

  const items = {};
  need('items').forEach(r => {
    const where = `items/${r.id}`;
    if (!['heal', 'xp', 'material', 'hat'].includes(r.kind)) fail(`${where}: unknown kind "${r.kind}"`);
    items[String(r.id)] = { name: r.name, zh: r.zh, kind: r.kind, price: num(r.price, where), value: r.value !== undefined ? num(r.value, where) : 0, emoji: r.emoji, desc: r.desc || '' };
  });
  if (growth.wildDrop && !items[growth.wildDrop]) fail(`growth/wildDrop: unknown item "${growth.wildDrop}"`);
  const bag = (v, where) => list(v).map(x => { const [id, n] = x.split(':'); if (!items[id]) fail(`${where}: unknown item "${id}"`); return { id, n: n ? num(n, where) : 1 }; });
  const teamOf = (v, where) => list(v).map(x => { const [id, lv] = x.split(':'); return { pet: isPet(id, where), level: num(lv, where) }; });

  const recipes = need('recipes').map(r => {
    const where = `recipes/${r.result}`;
    const rc = { result: isPet(String(r.result), where), a: isPet(String(r.a), where), b: isPet(String(r.b), where), minLevel: num(r.minLevel, where), coins: num(r.coins || 0, where), items: bag(r.items, where), level: num(r.level || 1, where) };
    if (rc.a === rc.b) fail(`${where}: a and b are the same pet`);
    if (pets.find(p => p.word === rc.result)?.unlockLevel !== null) fail(`${where}: ${rc.result} is also unlocked by a level (leave its unlockLevel empty)`);
    return rc;
  });
  pets.filter(p => p.unlockLevel === null && !recipes.some(r => r.result === p.word)).forEach(p => fail(`pets/${p.word}: no unlockLevel and no recipe, so it can never be obtained`));

  const trainers = {};
  (S.trainers?.rows || []).forEach(r => {
    const where = `trainers/${r.id}`;
    trainers[String(r.id)] = { name: r.name, zh: r.zh, emoji: String(r.emoji || '🧑'), team: teamOf(r.team, where), coins: num(r.coins || 0, where), items: bag(r.items, where), lines: { intro: r.intro || '', win: r.win || '', lose: r.lose || '' } };
    if (!trainers[String(r.id)].team.length) fail(`${where}: empty team`);
  });
  const zones = need('zones').map(r => {
    const where = `zones/${r.id}`, [a, b] = list(r.levels).map(x => num(x, where)), [lo, hi] = list(r.wildLevel).map(x => num(x, where));
    if (!(a >= 1 && b >= a && b <= levelsRows.length)) fail(`${where}: levels "${r.levels}" must be "first last" level numbers`);
    if (r.gym && !trainers[r.gym]) fail(`${where}: unknown gym trainer "${r.gym}"`);
    return { id: String(r.id), name: r.name, zh: r.zh, emoji: r.emoji || '🌿', levels: [a - 1, b - 1], wild: list(r.wild).map(x => isPet(x, where)), wildLevel: [lo, hi ?? lo], gym: r.gym ? String(r.gym) : null };
  });
  zones.forEach((z, i) => { if (i && z.levels[0] !== zones[i - 1].levels[1] + 1) fail(`zones/${z.id}: levels should start right after the previous zone's`); });
  if (zones.length && zones.at(-1).levels[1] !== levelsRows.length - 1) fail(`zones: the last zone should end at level ${levelsRows.length}`);

  const stages = need('stages').map(r => ({ title: r.title, prefix: r.prefix ? String(r.prefix).replace(/\s*$/, ' ') : '', level: num(r.level ?? 1, 'stages'), memory: num(r.memory, 'stages') }));

  /* Spine forms and evolution chains: pets.form is the first form, forms.evolvesTo the next one */
  const forms = {};
  (S.forms?.rows || []).forEach(r => {
    if (forms[String(r.id)]) return fail(`forms/${r.id}: listed twice`);
    const f = readForm(r); if (f && typeof f === 'object') forms[f.id] = f; // fail() returns a count, not a form
  });
  const owner = {};
  need('pets').forEach((r, i) => {
    if (!r.form) return;
    const p = pets[i], chain = [];
    for (let id = String(r.form); id; id = forms[id].evolvesTo) {
      if (chain.includes(id)) { fail(`pets/${p.word}: evolution loops back to "${id}" (${[...chain, id].join(' → ')})`); break; }
      if (!forms[id]) { fail(`pets/${p.word}: "${id}" is not in the forms sheet (or its folder failed the checks above)`); break; }
      if (owner[id] && owner[id] !== p.word) fail(`forms/${id}: used by two pets (${owner[id]} and ${p.word})`);
      owner[id] = p.word; chain.push(id);
    }
    if (chain.length > stages.length) fail(`pets/${p.word}: ${chain.length} forms (${chain.join(' → ')}) but only ${stages.length} stages in the stages sheet`);
    p.forms = chain;
  });
  const unused = Object.keys(forms).filter(id => !owner[id]);
  if (unused.length) console.warn(`${unitId}: forms not used by any pet (not loaded): ${unused.join(', ')}`);
  unused.forEach(id => delete forms[id]);
  const memory = need('memory').map(r => ({ level: num(r.level, 'memory'), minStability: num(r.minStability, 'memory'), label: r.label }));
  const review = keyValues(need('review'));

  /* Ink */
  const inkSrc = readFileSync(`content-src/${unit.ink}`, 'utf8');
  const compiler = new Compiler(inkSrc);
  let inkJson = null;
  try { inkJson = compiler.Compile().ToJson(); } catch (e) { fail(`ink: ${e.message}`); }
  compiler.errors.forEach(e => fail(`ink: ${e}`));
  const story = inkJson ? new Story(inkJson) : null;

  const levels = levelsRows.map(r => ({ title: r.title, zh: r.zh, icon: r.icon, steps: [] }));
  need('steps').forEach((r, i) => {
    const where = `steps row ${i + 2}`;
    const lv = levels[num(r.level, where) - 1];
    if (!lv) return fail(`${where}: level ${r.level} does not exist`);
    const s = { type: r.type };
    switch (r.type) {
      case 'story': case 'dialog':
        if (!r.ink) { fail(`${where}: ${r.type} needs an ink knot`); break; }
        s.ink = r.ink;
        if (story) {
          try { s.beats = readKnot(story, r.ink); } catch (e) { fail(`${where}: ink knot "${r.ink}" ${e.message}`); }
        }
        break;
      case 'doors': s.hidden = list(r.words).map(w => isWord(w, where)); break;
      case 'listen': s.answer = isWord(String(r.word), where); s.options = list(r.options).map(w => isWord(w, where));
        if (!s.options.includes(s.answer)) fail(`${where}: options must include the answer`); break;
      case 'catch': s.rounds = list(r.words).map(w => isWord(w, where)); s.pool = list(r.options).map(w => isWord(w, where)); break;
      case 'match': s.words = list(r.words).map(w => isWord(w, where)); break;
      case 'spell': s.word = isWord(String(r.word), where); s.extra = r.extra ? String(r.extra) : ''; break;
      case 'order': s.words = list(r.words); s.zh = r.zh; s.art = r.art; break;
      case 'speak': s.word = isWord(String(r.word), where); s.en = r.en; break;
      default: fail(`${where}: unknown step type "${r.type}"`);
    }
    lv.steps.push(s);
  });
  levels.forEach((l, i) => { if (!l.steps.length) fail(`level ${i + 1} has no steps`); });

  /* Every line the app speaks, with its voice, for tools/gen_audio.py */
  const speech = new Map();
  const say = (text, voice = 'narrator') => { if (text && !speech.has(String(text).trim())) speech.set(String(text).trim(), voice); };
  Object.entries(words).forEach(([w, x]) => { say(w); say(x.sound); say(x.intro); });
  ['You did it!', 'Level clear!', 'Time to eat!', 'Yummy!'].forEach(t => say(t));
  // a pet's name at each stage: its form's name while the chain lasts, then the stage prefix on the last name
  const namesOf = p => stages.map((s, i) => p.forms?.[i] ? forms[p.forms[i]].name : s.prefix + (p.forms?.length ? forms[p.forms.at(-1)].name : p.name));
  const english = t => /^[ -~]+$/.test(t); // Kokoro reads English only; other names are shown, not spoken
  pets.forEach(p => namesOf(p).forEach((n, i) => { if (!english(n)) return; if (i === 0) say(`Hello, ${n}!`); say(`Go, ${n}!`); if (i > 0) say(`Wow! ${n}!`); }));
  levels.forEach(l => l.steps.forEach(s => {
    if (s.beats) s.beats.forEach(b => b.kind === 'line' ? say(b.text, b.voice) : say(b.answer));
    if (s.type === 'order') say(s.words.join(' '));
    if (s.type === 'speak') say(s.en);
  }));
  Object.values(trainers).forEach(t => Object.values(t.lines).forEach(l => say(l)));
  ['Level up!', 'Super effective!', 'You win!'].forEach(t => say(t));
  const voices = unit.voice || {};
  for (const v of new Set(speech.values())) if (!voices[v]) fail(`no Kokoro voice configured for speaker "${v}" (unit sheet: voice.${v})`);

  if (errors.length) {
    console.error(`content errors in ${unitId}:\n  - ` + errors.join('\n  - '));
    process.exit(1);
  }

  const out = {
    id: unit.id, title: unit.title, subtitle: unit.subtitle, voices,
    words, pets, forms, stages, memory, review, levels,
    types, moves, growth, items, recipes, zones, trainers,
    speech: [...speech].map(([text, voice]) => ({ text, voice })),
  };
  mkdirSync('public/content', { recursive: true });
  writeFileSync(`public/content/${unitId}.json`, JSON.stringify(out, null, 1));
  writeFileSync(`public/content/${unitId}.ink.json`, inkJson);
  for (const id of Object.keys(forms)) copyDir(`content-src/spine/${id}`, `public/assets/spine/${id}`);
  const copied = copyDir(join(ROOT, 'audio', unitId), `public/assets/audio/${unitId}`);
  console.log(`${unitId}: ${Object.keys(words).length} words, ${pets.length} pets, ${Object.keys(forms).length} spine forms, ${levels.length} levels, ${speech.size} spoken lines, ${copied} audio files copied`);
}

/* Shared assets */
mkdirSync('public/assets/icons', { recursive: true });
for (const f of readdirSync('content-src/icons').filter(f => extname(f) === '.svg')) {
  // game-icons SVGs are a white glyph on a black square: drop the square so the glyph can be tinted in-game
  const svg = readFileSync(join('content-src/icons', f), 'utf8').replace('<path d="M0 0h512v512H0z"/>', '');
  writeFileSync(join('public/assets/icons', f), svg);
}
const art = copyDir(join(ROOT, 'art', 'cutout'), 'public/assets/art', f => f.endsWith('.png'));
const img = copyDir(join(ROOT, 'img'), 'public/assets/img', f => f.endsWith('.png'));
copyDir('content-src/sprites', 'public/assets/sprites');
copyDir('content-src/fx', 'public/assets/fx');
mkdirSync('public/assets/rive', { recursive: true });
copyFileSync('node_modules/@rive-app/canvas/rive.wasm', 'public/assets/rive/rive.wasm');
if (existsSync(join(ROOT, 'art', 'rive', 'milo.riv'))) copyFileSync(join(ROOT, 'art', 'rive', 'milo.riv'), 'public/assets/rive/milo.riv');
console.log(`assets: ${art} art, ${img} icons copied`);
