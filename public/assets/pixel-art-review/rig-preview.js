import { loadSpineExport, spinePose } from './spine-skill-preview.js';
import { mountRigSkins } from './rig-skins.js';

const panel = document.querySelector('#courier-rig');
const canvas = panel.querySelector('canvas');
const ctx = canvas.getContext('2d');
const controls = panel.querySelector('fieldset');
const progress = panel.querySelector('input[type=range]');
const playback = panel.querySelector('[data-rig-play]');
const readout = panel.querySelector('[data-rig-status]');
const action = panel.querySelector('[data-rig-action]');
const artwork = panel.querySelector('[data-rig-artwork]');
const weaponControl = panel.querySelector('[data-rig-weapon]');
const weapon = weaponControl.querySelector('select');

// Angles are local to each joint. Key times are normalized over each action.
const clips = {
  idle: {
    duration: 1500, loop: true,
    keys: [[0, {}], [.5, { chest: 2, head: -3, cape: -4, elbow_near: -6 }], [1, {}]],
  },
  slash: {
    duration: 1050, loop: false,
    keys: [
      [0, {}],
      [.32, { hips: -4, chest: -7, shoulder_near: 24, elbow_near: -62, wrist_near: -22, cape: 10 }],
      [.44, { chest: 3, shoulder_near: -23, elbow_near: -9, wrist_near: 3 }],
      [.55, { hips: 3, chest: 10, shoulder_near: -57, elbow_near: 40, wrist_near: 39, cape: -20 }],
      [.69, { chest: 7, shoulder_near: -39, elbow_near: 36, wrist_near: 58, cape: -14 }],
      [1, {}],
    ],
  },
  cast: {
    duration: 1460, loop: false,
    keys: [
      [0, {}],
      [.34, { chest: -5, head: -7, shoulder_near: -53, elbow_near: -27, wrist_near: 18,
              shoulder_far: 31, elbow_far: -21, cape: 8 }],
      [.52, { chest: -4, head: -6, shoulder_near: -55, elbow_near: -24, wrist_near: 16,
              shoulder_far: 33, elbow_far: -23, cape: 11 }],
      [.63, { chest: 6, head: 4, shoulder_near: -51, elbow_near: 53, wrist_near: -7,
              shoulder_far: 41, elbow_far: -21, cape: -14 }],
      [.77, { chest: 4, head: 2, shoulder_near: -28, elbow_near: 28, wrist_near: 12, cape: -9 }],
      [1, {}],
    ],
  },
};

function localAngles(keys, time) {
  const upper = keys.findIndex(([keyTime]) => keyTime >= time);
  const [end, next] = keys[Math.max(upper, 1)];
  const [start, previous] = keys[Math.max(upper - 1, 0)];
  const fraction = (time - start) / (end - start);
  const eased = fraction * fraction * (3 - 2 * fraction);
  return Object.fromEntries([...new Set([...Object.keys(previous), ...Object.keys(next)])]
    .map(joint => [joint, ((previous[joint] ?? 0) * (1 - eased) + (next[joint] ?? 0) * eased) * Math.PI / 180]));
}

function buildPose(bones, angles, translations = {}) {
  const pose = {};
  // The exporter writes parents first, so each local offset uses its parent's solved transform.
  for (const [name, bone] of Object.entries(bones)) {
    const parent = pose[bone.parent] ?? { x: 0, y: 0, angle: 0 };
    const [tx, ty] = translations[name] ?? [0, 0];
    const x = bone.offset[0] + tx;
    const y = bone.offset[1] + ty;
    const c = Math.cos(parent.angle);
    const s = Math.sin(parent.angle);
    pose[name] = {
      x: parent.x + x * c - y * s,
      y: parent.y + x * s + y * c,
      angle: parent.angle + (angles[name] ?? 0),
    };
  }
  return pose;
}

async function loadArtwork(name) {
  const response = await fetch(new URL(`${name}.json`, import.meta.url));
  if (!response.ok) throw new Error('Missing rig data');
  const data = await response.json();
  const atlas = new Image();
  atlas.src = new URL(`${name}-atlas.png`, import.meta.url);
  await atlas.decode();
  return { ...data, atlas };
}

async function start() {
  const [generated, reference, originalRig] = await Promise.all([
    loadArtwork('courier-rig-generated'),
    loadArtwork('courier-rig'),
    loadArtwork('courier-rig-original'),
  ]);
  const [spine, original] = await Promise.all([
    loadSpineExport(generated),
    loadSpineExport(originalRig, 'spine-original'),
  ]);
  const sets = { generated, reference, spine, original };
  const { size } = generated;
  if (['#spine-skill', '#spine-original', '#spine-sword'].includes(location.hash)) {
    artwork.value = location.hash === '#spine-skill' ? 'spine' : 'original';
    action.value = 'slash';
  }
  if (location.hash === '#spine-sword') weapon.value = 'courier-short-sword';
  [canvas.width, canvas.height] = size;
  ctx.imageSmoothingEnabled = false;
  const switches = Object.fromEntries([...panel.querySelectorAll('[data-rig-layer]')]
    .map(input => [input.dataset.rigLayer, input]));
  let time = 0;
  let playing = false;
  let tick;
  let requestId;
  let visible = false;
  const skins = await mountRigSkins(panel, original.atlas, render);

  function currentClip() {
    return (sets[artwork.value].clips ?? clips)[action.value];
  }

  function syncActions() {
    const available = sets[artwork.value].clips ?? clips;
    const fromOriginal = artwork.value === 'original';
    skins.setVisible(fromOriginal);
    weaponControl.hidden = !fromOriginal;
    action.querySelectorAll('option').forEach(option => { option.disabled = !available[option.value]; });
    action.querySelector('[value=slash]').textContent =
      fromOriginal && weapon.value === 'original-lantern-staff' ? '提灯挥击' : '短剑普攻';
    for (const [group, input] of Object.entries(switches)) {
      if (group !== 'bones') input.disabled = fromOriginal;
    }
    panel.querySelector('[data-rig-note]').textContent = fromOriginal
      ? '武器共用手部握点。拖动进度检查换武器后手、袖子与握柄的衔接。'
      : '关闭帽子和头发可查看头部，脱掉手套可查看底下的手。';
    if (!available[action.value]) {
      time = 0;
      action.value = 'idle';
    }
  }

  function render() {
    const { parts, bones } = sets[artwork.value];
    const fromOriginal = artwork.value === 'original';
    const atlas = fromOriginal ? skins.atlas() : sets[artwork.value].atlas;
    const clip = currentClip();
    const transforms = clip.timelines ? spinePose(clip, time) : { angles: localAngles(clip.keys, time) };
    const pose = buildPose(bones, transforms.angles, transforms.translations);
    const cast = action.value === 'cast';
    ctx.clearRect(0, 0, ...size);
    ctx.fillStyle = '#91a58b';
    ctx.fillRect(25, pose.root.y, size[0] - 50, 1);

    for (const part of parts) {
      const group = part.group;
      if (group === 'bare' && switches.glove.checked) continue;
      if (group === 'sword' && cast) continue;
      if (switches[group] && !switches[group].checked) continue;
      const { x, y, angle } = pose[part.bone];
      const region = fromOriginal ? part.variants?.[weapon.value] ?? part : part;
      const [px, py] = region.pivot;
      const [, , width, height] = region.rect;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.rotate(angle);
      ctx.drawImage(atlas, ...region.rect, -px, -py, width, height);
      ctx.restore();
    }
    if (cast && time > .25 && time < .85) {
      const launch = buildPose(bones, localAngles(clip.keys, .63)).grip;
      const flight = Math.max(0, time - .63);
      const center = flight ? launch : pose.grip;
      const x = Math.round(center.x + 7 + flight * 170);
      const y = Math.round(center.y - 7 - flight * 30);
      const r = flight ? 4 : Math.round(3 + time * 8);
      ctx.fillStyle = '#377f8b';
      ctx.fillRect(x - r, y - 1, 2 * r + 1, 3);
      ctx.fillRect(x - 1, y - r, 3, 2 * r + 1);
      ctx.fillStyle = '#fff0b8';
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }
    if (switches.bones.checked) {
      for (const [name, joint] of Object.entries(pose)) {
        const parent = pose[bones[name].parent];
        if (parent) {
          ctx.beginPath();
          ctx.moveTo(parent.x, parent.y);
          ctx.lineTo(joint.x, joint.y);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#ffe1a5';
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#a64629';
      for (const { x, y } of Object.values(pose)) ctx.fillRect(Math.round(x)-2, Math.round(y)-2, 5, 5);
    }
    progress.value = String(Math.round(time * 100));
    readout.textContent = `${Object.keys(bones).length} 个骨骼与挂点 · ${parts.length} 块素材 · ${progress.value}%`;
    playback.textContent = playing ? '暂停' : '播放';
  }

  function animate(now) {
    requestId = undefined;
    if (!playing || !visible) return;
    if (tick != null) time += (now - tick) / currentClip().duration;
    tick = now;
    if (time >= 1) {
      if (currentClip().loop) time %= 1;
      else {
        time = 1;
        playing = false;
      }
    }
    render();
    if (playing) schedule();
  }

  function schedule() {
    if (visible && requestId === undefined) requestId = requestAnimationFrame(animate);
  }

  function stopPlayback() {
    playing = false;
    if (requestId !== undefined) cancelAnimationFrame(requestId);
    requestId = undefined;
  }

  function startPlayback() {
    playing = true;
    tick = null;
    schedule();
  }

  playback.addEventListener('click', () => {
    if (playing) stopPlayback();
    else {
      if (time >= 1) time = 0;
      startPlayback();
    }
    render();
  });
  action.addEventListener('change', () => {
    stopPlayback();
    time = 0;
    render();
  });
  progress.addEventListener('input', () => {
    stopPlayback();
    time = Number(progress.value) / 100;
    render();
  });
  artwork.addEventListener('change', () => {
    syncActions();
    tick = null;
    render();
  });
  weapon.addEventListener('change', () => {
    syncActions();
    render();
  });
  Object.values(switches).forEach(input => input.addEventListener('change', render));
  new IntersectionObserver(([entry]) => {
    if (visible === entry.isIntersecting) return;
    visible = entry.isIntersecting;
    if (visible && playing) startPlayback();
  }).observe(canvas);
  syncActions();
  controls.disabled = false;
  render();
}

start().catch(error => {
  readout.textContent = '骨骼加载失败，可展开下方拆件图查看。';
  console.error(error);
});

