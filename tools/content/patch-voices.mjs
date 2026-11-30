// One-time edit of the design tables (2026-11-30): every speaker gets an American Kokoro voice that fits them —
// women and girls a female voice, men and boys a male voice, monsters and villains a deep or gruff one
// (GDD §10 配音, design/ASSETS.md 配音). The hero's voice follows the chosen look (avatars.voice).
// Safe to run twice (upsert by key / id).
// usage: node tools/content/patch-voices.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';

/* American voices (Kokoro v1.0): af_* female, am_* male.
   af_heart narrator · af_bella girl lead · af_sky small girl / little animal · af_nicole soft, gentle · af_sarah mother,
   aunt · af_jessica · af_nova older woman, witch · am_puck playful boy · am_liam young man · am_adam · am_michael ·
   am_eric · am_santa old man · am_onyx deep (giants, big monsters) · am_fenrir gruff (wolves, robbers) */
const VOICES = {
  xinxin_meadow: { narrator: 'af_heart', lulu: 'af_bella', chief: 'am_santa', mom: 'af_sarah', grandma: 'af_nova',
    wolf: 'am_fenrir', smith: 'am_michael', pipi: 'af_sky', grocer: 'af_jessica' },
  three_pigs: { narrator: 'af_heart', mama: 'af_sarah', hay: 'am_puck', twig: 'af_bella', brick: 'af_jessica',
    huff: 'am_fenrir', farmer: 'am_michael', mason: 'am_adam' },
  jack_beanstalk: { narrator: 'af_heart', jack_mom: 'af_sarah', jack: 'am_puck', old_man: 'am_santa', cow: 'af_sky',
    hen: 'af_nicole', harp: 'af_jessica', giant: 'am_onyx', wife: 'af_nova', lady: 'af_bella', baker: 'af_sarah',
    peddler: 'am_eric' },
  billy_goats: { narrator: 'af_heart', goat_s: 'am_puck', goat_m: 'am_adam', goat_b: 'am_michael', troll: 'am_onyx',
    miller: 'af_nova', ferryman: 'am_santa', bird: 'af_sky' },
  bremen_band: { narrator: 'af_heart', donkey: 'am_michael', dog: 'am_adam', cat: 'af_nicole', rooster: 'am_eric',
    old_farmer: 'am_santa', raccoon_boss: 'am_fenrir', bread_aunt: 'af_sarah', pot_tinker: 'am_adam' },
  houyi_suns: { narrator: 'af_heart', houyi: 'am_adam', change_e: 'af_nicole', sun_boy: 'am_fenrir',
    herb_auntie: 'af_sarah', bow_smith: 'am_santa', mountain_sage: 'am_onyx', moon_rabbit: 'af_sky' },
  ali_baba: { narrator: 'af_heart', ali: 'am_adam', marjana: 'af_bella', kasim: 'am_eric', jackal_boss: 'am_fenrir',
    oil_merchant: 'am_fenrir', spice_granny: 'af_nova', coppersmith: 'am_michael' },
  pinocchio: { narrator: 'af_heart', pinocchio: 'am_puck', real_boy: 'am_puck', geppetto: 'am_santa',
    cricket_friend: 'am_eric', blue_fairy: 'af_nicole', liar_fox: 'am_fenrir', liar_cat: 'am_michael',
    fairy_snail: 'af_sarah', toy_maker: 'am_adam', shark_boss: 'am_onyx' },
  ugly_duckling: { narrator: 'af_heart', grey_duckling: 'am_puck', young_swan: 'am_adam', mama_duck: 'af_sarah',
    cottage_cat: 'af_nicole', cottage_hen: 'af_jessica', cottage_granny: 'af_nova', beaver_carpenter: 'am_michael',
    white_swan: 'af_bella', farm_turkey: 'am_eric', snow_boss: 'am_onyx' },
  wizard_oz: { narrator: 'af_heart', dorothy: 'af_bella', straw_man: 'am_puck', tin_man: 'am_eric',
    lion_friend: 'am_michael', north_witch: 'af_sarah', oz_wizard: 'am_onyx', munchkin_cook: 'af_jessica',
    gate_guard: 'am_adam', witch_boss: 'af_nova', toto: 'am_puck', south_witch: 'af_nicole' },
};
/** the hero's voice by look: 马尾 and 红发 are girls, the other four boys */
const HERO = { avatar_01: 'am_liam', avatar_02: 'af_sky', avatar_03: 'am_liam', avatar_04: 'am_liam',
  avatar_05: 'af_sky', avatar_06: 'am_liam' };

for (const [region, voices] of Object.entries(VOICES)) {
  const path = `${SRC}/regions/${region}/region.xlsx`, wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet('region');
  const rows = new Map();
  ws.eachRow((r, n) => { if (n > 1) rows.set(String(r.getCell(1).value), r); });
  for (const [who, v] of Object.entries(voices)) {
    const key = `voice.${who}`, r = rows.get(key) ?? ws.addRow([key]);
    r.getCell(2).value = v;
  }
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}

const cpath = `${SRC}/common.xlsx`, cb = new ExcelJS.Workbook();
await cb.xlsx.readFile(cpath);
const av = cb.getWorksheet('avatars');
let col = 0;
av.getRow(1).eachCell((c, i) => { if (c.value === 'voice') col = i; });
if (!col) { col = av.getRow(1).cellCount + 1; av.getRow(1).getCell(col).value = 'voice'; }
av.eachRow((r, n) => { if (n > 1) r.getCell(col).value = HERO[String(r.getCell(1).value)] ?? 'am_liam'; });
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);
