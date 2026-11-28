// Local review of the region attachments and bone timelines emitted by the skill.
async function read(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(`Spine export failed to load: ${path}`);
  return response;
}

export async function loadSpineExport(reference, folder = 'spine-skill') {
  const path = `${folder}/tidepath-courier`;
  const [skeleton, regionsText] = await Promise.all([
    read(path + '.json').then(response => response.json()),
    read(path + '.atlas').then(response => response.text()),
  ]);
  const atlas = new Image();
  atlas.src = new URL(path + '.png', import.meta.url);
  await atlas.decode();
  const regions = new Map();
  for (const match of regionsText.matchAll(/^([\w-]+)\r?\n +rotate: false\r?\n +xy: (\d+), (\d+)\r?\n +size: (\d+), (\d+)/gm)) {
    regions.set(match[1], match.slice(2).map(Number));
  }
  const groups = new Map(reference.parts.map(part => [part.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), part.group]));
  const attachments = skeleton.skins.find(skin => skin.name === 'default').attachments;
  const bones = Object.fromEntries(skeleton.bones.map(bone => [
    bone.name, {
      parent: bone.parent,
      offset: bone.parent ? [bone.x ?? 0, -(bone.y ?? 0)] : reference.bones.root.offset,
    },
  ]));
  const parts = skeleton.slots.map(slot => {
    const name = slot.attachment ?? slot.name;
    const variants = Object.fromEntries(Object.entries(attachments[slot.name]).map(([id, region]) => [
      id, {
        rect: regions.get(region.path ?? id),
        pivot: [region.width / 2 - region.x, region.height / 2 + region.y],
      },
    ]));
    return {
      bone: slot.bone, group: groups.get(name), ...variants[name],
      ...(Object.keys(variants).length > 1 ? { variants } : {}),
    };
  });
  const clips = {};
  for (const [name, animation] of Object.entries(skeleton.animations)) {
    const lastFrames = Object.values(animation.bones).flatMap(Object.values).map(timeline => timeline.at(-1).time);
    const duration = Math.max(...lastFrames) * 1000;
    clips[name === 'attack' ? 'slash' : name] = { duration, loop: name === 'idle', timelines: animation.bones };
  }
  return { bones, parts, atlas, size: reference.size, clips };
}

function bezier(t, a, b, c, d) {
  const inverse = 1 - t;
  return inverse ** 3 * a + 3 * inverse ** 2 * t * b + 3 * inverse * t ** 2 * c + t ** 3 * d;
}

function sample(track, key, seconds, curveIndex = 0) {
  if (!track || seconds < track[0].time) return 0;
  const upper = track.findIndex(frame => frame.time > seconds);
  if (upper < 0) return track.at(-1)[key] ?? 0;
  const a = track[upper - 1];
  const b = track[upper];
  const start = a[key] ?? 0;
  const end = b[key] ?? 0;
  if (a.curve === 'stepped') return start;
  if (!Array.isArray(a.curve)) return start + (end - start) * (seconds - a.time) / (b.time - a.time);
  const [x1, y1, x2, y2] = a.curve.slice(curveIndex, curveIndex + 4);
  let low = 0;
  let high = 1;
  for (let i = 0; i < 14; i++) {
    const t = (low + high) / 2;
    if (bezier(t, a.time, x1, x2, b.time) < seconds) low = t;
    else high = t;
  }
  return bezier((low + high) / 2, start, y1, y2, end);
}

export function spinePose(clip, progress) {
  const seconds = progress * clip.duration / 1000;
  const angles = {};
  const translations = {};
  for (const [bone, tracks] of Object.entries(clip.timelines)) {
    angles[bone] = -sample(tracks.rotate, 'value', seconds) * Math.PI / 180;
    translations[bone] = [sample(tracks.translate, 'x', seconds), -sample(tracks.translate, 'y', seconds, 4)];
  }
  return { angles, translations };
}
