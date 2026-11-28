const panel = document.querySelector('#sword-frames');
const canvas = panel.querySelector('canvas');
const context = canvas.getContext('2d');
const controls = panel.querySelector('fieldset');
const play = panel.querySelector('[data-sequence-play]');
const slow = panel.querySelector('[data-sequence-slow]');
const position = panel.querySelector('[data-sequence-position]');
const status = panel.querySelector('[data-sequence-status]');
const url = file => new URL(`sword-sequence/${file}`, import.meta.url);

async function setup() {
  const response = await fetch(url('frames.json'));
  if (!response.ok) throw new Error('Cannot load PNG frame timing');
  const { size, frames } = await response.json();
  const images = await Promise.all(frames.map(async frame => {
    const image = new Image();
    image.src = url(frame.file);
    await image.decode();
    return image;
  }));
  [canvas.width, canvas.height] = size;
  context.imageSmoothingEnabled = false;
  position.max = String(frames.length);
  let index = 0;
  let timer;
  let playing = false;

  function draw() {
    context.clearRect(0, 0, ...size);
    context.drawImage(images[index], 0, 0);
    position.value = String(index + 1);
    status.textContent = `${index + 1} / ${frames.length} · ${frames[index].phase}`;
    play.textContent = playing ? '暂停' : '播放';
  }

  function schedule() {
    clearTimeout(timer);
    draw();
    if (!playing || document.hidden) return;
    timer = setTimeout(() => {
      index = (index + 1) % frames.length;
      schedule();
    }, frames[index].durationMs * (slow.checked ? 2 : 1));
  }

  function seek(frame) {
    playing = false;
    index = Math.max(0, Math.min(frames.length - 1, frame));
    schedule();
  }

  play.addEventListener('click', () => { playing = !playing; schedule(); });
  slow.addEventListener('change', schedule);
  position.addEventListener('input', () => seek(Number(position.value) - 1));
  panel.querySelector('[data-sequence-prev]').addEventListener('click', () => seek(index - 1));
  panel.querySelector('[data-sequence-next]').addEventListener('click', () => seek(index + 1));
  document.addEventListener('visibilitychange', schedule);
  controls.disabled = false;
  playing = location.hash === '#sword-frames' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  schedule();
}

setup().catch(error => {
  status.textContent = 'PNG 序列加载失败，可打开下方 GIF 查看。';
  console.error(error);
});
