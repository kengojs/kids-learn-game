const channelNames = {
  hair: '发色', skin: '肤色', coat: '外套', cape: '披风', sash: '腰巾', lantern: '灯光',
};
const maskColors = ['#000000', '#58e0ed', '#ffad70', '#efd554', '#ff6895', '#89ed7b', '#b49bff'];
const rgb = hex => [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));
const luma = ([r, g, b]) => .2126 * r + .7152 * g + .0722 * b;

function textureContext(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  return ctx;
}

export async function mountRigSkins(panel, atlas, render) {
  const section = panel.querySelector('[data-rig-skins]');
  const select = section.querySelector('[data-rig-skin]');
  const debug = section.querySelector('[data-rig-show-mask]');
  const list = section.querySelector('[data-rig-color-fields]');
  const url = file => new URL(`spine-original/${file}`, import.meta.url);
  const response = await fetch(url('color-palettes.json'));
  if (!response.ok) throw new Error('Missing original rig palette data');
  const { channels, presets } = await response.json();
  const mask = new Image();
  mask.src = url('color-mask.png');
  await mask.decode();
  if (mask.width !== atlas.width || mask.height !== atlas.height) throw new Error('Rig mask does not match the atlas');
  const ctx = textureContext(atlas);
  const original = ctx.getImageData(0, 0, atlas.width, atlas.height);
  const maskData = textureContext(mask).getImageData(0, 0, mask.width, mask.height).data;
  const markedPixels = [];
  for (let i = 0; i < maskData.length; i += 4) {
    if (maskData[i] && original.data[i + 3]) markedPixels.push(i);
  }
  const inputs = new Map();
  let currentAtlas = atlas;

  function update() {
    const changes = new Map();
    for (const [name, { id, base }] of Object.entries(channels)) {
      const value = inputs.get(name).value;
      if (debug.checked) {
        changes.set(id, { preview: rgb(maskColors[id]) });
      } else if (value !== base) {
        const target = rgb(value);
        const reference = rgb(base);
        const targetLight = luma(target);
        const refLight = luma(reference);
        changes.set(id, {
          delta: (targetLight - refLight) * .42,
          chroma: target.map((component, i) => component - targetLight - reference[i] + refLight),
        });
      }
    }
    if (!changes.size) {
      currentAtlas = atlas;
      render();
      return;
    }
    const tinted = new ImageData(new Uint8ClampedArray(original.data), atlas.width, atlas.height);
    for (const i of markedPixels) {
      const operation = changes.get(maskData[i]);
      if (!operation) continue;
      if (operation.preview) {
        for (let ch = 0; ch < 3; ch++) tinted.data[i + ch] = original.data[i + ch] * .25 + operation.preview[ch] * .75;
      } else {
        const lightness = luma(original.data.subarray(i, i + 3));
        const strength = .65 + Math.min(lightness / 100, 1) * .35;
        for (let ch = 0; ch < 3; ch++) {
          tinted.data[i + ch] = original.data[i + ch] + operation.delta + strength * operation.chroma[ch];
        }
      }
    }
    ctx.putImageData(tinted, 0, 0);
    currentAtlas = ctx.canvas;
    render();
  }

  for (const [name, { id, base }] of Object.entries(channels)) {
    const label = document.createElement('label');
    const marker = document.createElement('i');
    marker.className = 'rig-mask-key';
    marker.style.background = maskColors[id];
    const input = document.createElement('input');
    input.type = 'color';
    input.value = base;
    label.append(marker, channelNames[name], input);
    list.append(label);
    inputs.set(name, input);
    input.addEventListener('input', () => {
      select.value = 'custom';
      debug.checked = false;
      update();
    });
  }

  select.addEventListener('change', () => {
    const preset = presets[select.value];
    if (!preset) return;
    debug.checked = false;
    for (const [name, input] of inputs) input.value = preset[name] ?? channels[name].base;
    update();
  });
  debug.addEventListener('change', update);
  return { setVisible: visible => { section.hidden = !visible; }, atlas: () => currentAtlas };
}
