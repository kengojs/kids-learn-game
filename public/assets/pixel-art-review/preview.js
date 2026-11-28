const panel = document.querySelector('#courier-workshop');
const canvas = panel.querySelector('canvas');
const context = canvas.getContext('2d');
const status = panel.querySelector('#courier-status');
const frameLabel = panel.querySelector('#courier-frame');
const replay = panel.querySelector('#courier-replay');
const speed = panel.querySelector('#courier-speed');
const pause = panel.querySelector('#courier-pause');
const controls = panel.querySelectorAll('button, select');
const labels = {
  rest: '站姿', breathe: '呼吸', windup: '起手', impact: '命中',
  recover: '收势', recoil: '后仰', swing: '挥动', follow: '随势',
  charge: '蓄力', aim: '引导', release: '释放',
};

async function loadSample() {
  const response = await fetch(new URL('manifest.json', import.meta.url));
  if (!response.ok) throw new Error(`素材清单读取失败 (${response.status})`);
  const manifest = await response.json();
  const images = new Map();
  const parts = Object.values(manifest.parts).flatMap(Object.values);
  await Promise.all(parts.map(async ({ file }) => {
    const image = new Image();
    image.src = new URL(file, import.meta.url);
    await image.decode();
    images.set(file, image);
  }));
  return { manifest, images };
}

function startPreview({ manifest, images }) {
  const [width, height] = manifest.frameSize;
  canvas.width = width;
  canvas.height = height;
  context.imageSmoothingEnabled = false;
  let look = { ...manifest.looks[0] };
  let motion = 'idle';
  let step = 0;
  let timer;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let halfSpeed = false;
  const actions = panel.querySelectorAll('[data-courier-motion]');

  function draw() {
    const index = manifest.motions[motion].frames[step];
    context.clearRect(0, 0, width, height);
    for (const slot of manifest.drawOrder) {
      const variant = look[manifest.slotFollows[slot] ?? slot];
      if (variant == null) continue;
      const part = manifest.parts[slot][variant];
      context.drawImage(images.get(part.file), index * width, 0, width, height, 0, 0, width, height);
    }
    const action = manifest.motions[motion];
    frameLabel.textContent = `${step + 1} / ${action.frames.length} · ${labels[manifest.frames[index].pose]}`;
  }

  function play() {
    clearTimeout(timer);
    const action = manifest.motions[motion];
    draw();
    const finished = step === action.frames.length - 1 && !action.loop;
    pause.disabled = finished;
    pause.textContent = paused ? '继续' : '暂停';
    if (finished || paused || document.hidden) return;
    const duration = action.durationMs?.[step] ?? 1000 / action.fps;
    timer = setTimeout(() => {
      step = (step + 1) % action.frames.length;
      play();
    }, duration * (halfSpeed ? 2 : 1));
  }

  function selectLook(index) {
    look = { ...manifest.looks[index] };
    panel.querySelectorAll('[data-courier-slot]').forEach(select => {
      select.value = look[select.dataset.courierSlot] ?? '';
    });
    draw();
  }

  function selectMotion(nextMotion) {
    motion = nextMotion;
    actions.forEach(item => {
      item.setAttribute('aria-pressed', String(item.dataset.courierMotion === motion));
    });
    step = 0;
    paused = false;
    play();
  }

  panel.querySelectorAll('[data-courier-look]').forEach(button => {
    button.addEventListener('click', () => selectLook(Number(button.dataset.courierLook)));
  });
  panel.querySelectorAll('[data-courier-slot]').forEach(select => {
    select.addEventListener('change', () => {
      const slot = select.dataset.courierSlot;
      look[slot] = select.value || null;
      if (slot === 'hair_front') look.hair_back = select.value;
      draw();
    });
  });
  actions.forEach(button => {
    button.addEventListener('click', () => selectMotion(button.dataset.courierMotion));
  });
  panel.querySelectorAll('[data-courier-demo]').forEach(button => {
    button.addEventListener('click', () => {
      const action = button.dataset.courierDemo;
      selectLook(action === 'attack' ? 1 : 0);
      selectMotion(action);
    });
  });
  replay.addEventListener('click', () => selectMotion(motion));
  speed.addEventListener('click', () => {
    halfSpeed = !halfSpeed;
    speed.setAttribute('aria-pressed', String(halfSpeed));
    play();
  });
  pause.addEventListener('click', () => {
    paused = !paused;
    play();
  });
  function stepFrame(direction) {
    const last = manifest.motions[motion].frames.length - 1;
    step = Math.max(0, Math.min(last, step + direction));
    paused = true;
    play();
  }
  panel.querySelector('#courier-previous').addEventListener('click', () => stepFrame(-1));
  panel.querySelector('#courier-next').addEventListener('click', () => stepFrame(1));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else play();
  });
  controls.forEach(control => { control.disabled = false; });
  status.textContent = `${width}×${height} 帧 · ${manifest.drawOrder.length} 个部件槽位`;
  panel.classList.add('courier-ready');
  play();
}

loadSample().then(startPreview).catch(error => {
  status.textContent = '互动素材加载失败，可查看下方静态审核图。';
  console.error(error);
});
