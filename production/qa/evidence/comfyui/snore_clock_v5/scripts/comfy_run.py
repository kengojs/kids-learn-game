"""Scratch driver for the LAN ComfyUI (MiniMax H3 Image).

draft:  python -I comfy_run.py draft  <out_dir> <size> <seed> [<seed> ...]
refine: python -I comfy_run.py refine <out_dir> <small> <seed> <big> <denoise> [<refine_seed>]
Prompt text is read from prompt.txt next to this script.
Small results are fetched as webp previews (the LAN link is ~2.5 KB/s); refine fetches the PNG.
"""
import json, sys, time, urllib.request, os, urllib.parse

B = 'http://192.168.11.144:8188'
HERE = os.path.dirname(os.path.abspath(__file__))
PROMPT = open(os.path.join(HERE, 'prompt.txt'), encoding='utf-8').read().strip()


def post(path, obj):
    req = urllib.request.Request(B + path, json.dumps(obj).encode(), {'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=30))


def get(path, timeout=30):
    for attempt in range(8):  # the LAN link drops now and then
        try:
            return urllib.request.urlopen(B + path, timeout=timeout).read()
        except OSError as e:
            print(f'  retry {attempt + 1} after {type(e).__name__}', flush=True)
            time.sleep(5)
    raise SystemExit('ComfyUI unreachable: ' + path)


def base_graph(size, seed, prefix):
    return {
        '1': {'class_type': 'UNETLoader', 'inputs': {'unet_name': 'minimax_h3_image_pruned_int8_convrot.safetensors', 'weight_dtype': 'default'}},
        '2': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': 'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors', 'type': 'minimax'}},
        '3': {'class_type': 'VAELoader', 'inputs': {'vae_name': 'minimax_h3_image_vae_fp16.safetensors'}},
        '5': {'class_type': 'MiniMaxH3ImageConditioning', 'inputs': {'clip': ['2', 0], 'vae': ['3', 0], 'width': size, 'height': size, 'prompt': PROMPT}},
        '6': {'class_type': 'ConditioningZeroOut', 'inputs': {'conditioning': ['5', 0]}},
        '7': {'class_type': 'KSampler', 'inputs': {'model': ['1', 0], 'positive': ['5', 0], 'negative': ['6', 0], 'latent_image': ['5', 1],
              'seed': seed, 'steps': 6, 'cfg': 1.0, 'sampler_name': 'euler', 'scheduler': 'simple', 'denoise': 1.0}},
        '8': {'class_type': 'VAEDecode', 'inputs': {'samples': ['7', 0], 'vae': ['3', 0]}},
        '9': {'class_type': 'SaveImage', 'inputs': {'images': ['8', 0], 'filename_prefix': prefix}},
    }


def run(graph, label):
    t0 = time.time()
    pid = post('/prompt', {'prompt': graph, 'client_id': 'yuling-comfy-trial'})['prompt_id']
    while True:
        h = json.loads(get('/history/' + pid)).get(pid)
        if h and (h['status'].get('completed') or h['status'].get('status_str') == 'error'):
            break
        time.sleep(3)
    if h['status'].get('status_str') == 'error':
        err = [m[1] for m in h['status']['messages'] if m[0] == 'execution_error']
        raise SystemExit(f'{label}: ERROR {err[0]["node_type"]}: {err[0]["exception_message"][:300]}')
    msgs = {m[0]: m[1].get('timestamp') for m in h['status']['messages']}
    run_s = (msgs.get('execution_success', 0) - msgs.get('execution_start', 0)) / 1000
    imgs = [i for o in h['outputs'].values() for i in o.get('images', [])]
    print(f'{label}: server {run_s:.1f}s, wall {time.time() - t0:.1f}s, {imgs[-1]["filename"]}', flush=True)
    return imgs[-1]['filename']


def fetch(fn, dest, preview):
    q = {'filename': fn, 'type': 'output', 'subfolder': ''}
    if preview:
        q['preview'] = 'webp;90'
    t0 = time.time()
    data = get('/view?' + urllib.parse.urlencode(q), timeout=900)
    open(dest, 'wb').write(data)
    print(f'  fetched {os.path.basename(dest)} {len(data)//1024} KB in {time.time() - t0:.0f}s', flush=True)


mode, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
if mode == 'edit':
    # edit <out> <base_size> <base_seed> <edits.json> <name> <seed> [<seed> ...]
    # the base draft is rebuilt in-graph (cached by ComfyUI) and fed as <Picture 1>
    bsize, bseed, edits, name = int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6]
    text = json.load(open(edits, encoding='utf-8'))[name]
    for s in map(int, sys.argv[7:]):
        g = base_graph(bsize, bseed, 'yuling_draft_tmp')
        del g['9']
        g.update({
            '20': {'class_type': 'MiniMaxH3ImageConditioning', 'inputs': {'clip': ['2', 0], 'vae': ['3', 0], 'width': bsize, 'height': bsize,
                   'prompt': text, 'images.image_1': ['8', 0]}},
            '21': {'class_type': 'ConditioningZeroOut', 'inputs': {'conditioning': ['20', 0]}},
            '22': {'class_type': 'KSampler', 'inputs': {'model': ['1', 0], 'positive': ['20', 0], 'negative': ['21', 0], 'latent_image': ['20', 1],
                   'seed': s, 'steps': 6, 'cfg': 1.0, 'sampler_name': 'euler', 'scheduler': 'simple', 'denoise': 1.0}},
            '23': {'class_type': 'VAEDecode', 'inputs': {'samples': ['22', 0], 'vae': ['3', 0]}},
            '24': {'class_type': 'SaveImage', 'inputs': {'images': ['23', 0], 'filename_prefix': f'yuling_edit_{name}_{s}'}},
        })
        fn = run(g, f'edit {name} seed {s}')
        fetch(fn, f'{out}/{name}_{s}.webp', True)
    raise SystemExit
if mode == 'draft':
    size = int(sys.argv[3])
    for s in map(int, sys.argv[4:]):
        fn = run(base_graph(size, s, f'yuling_draft_{size}_{s}'), f'draft {size} seed {s}')
        fetch(fn, f'{out}/draft_{size}_{s}.webp', True)
else:
    small, seed, big, den = int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), float(sys.argv[6])
    rseed = int(sys.argv[7]) if len(sys.argv) > 7 else seed
    g = base_graph(small, seed, 'yuling_draft_tmp')   # same seed + size reproduces the chosen draft
    del g['9']
    g.update({
        '10': {'class_type': 'ImageScale', 'inputs': {'image': ['8', 0], 'upscale_method': 'nearest-exact', 'width': big, 'height': big, 'crop': 'disabled'}},
        '11': {'class_type': 'VAEEncode', 'inputs': {'pixels': ['10', 0], 'vae': ['3', 0]}},
        '12': {'class_type': 'MiniMaxH3ImageConditioning', 'inputs': {'clip': ['2', 0], 'vae': ['3', 0], 'width': big, 'height': big, 'prompt': PROMPT}},
        '13': {'class_type': 'ConditioningZeroOut', 'inputs': {'conditioning': ['12', 0]}},
        '14': {'class_type': 'KSampler', 'inputs': {'model': ['1', 0], 'positive': ['12', 0], 'negative': ['13', 0], 'latent_image': ['11', 0],
               'seed': rseed, 'steps': 6, 'cfg': 1.0, 'sampler_name': 'euler', 'scheduler': 'simple', 'denoise': den}},
        '15': {'class_type': 'VAEDecode', 'inputs': {'samples': ['14', 0], 'vae': ['3', 0]}},
        '16': {'class_type': 'SaveImage', 'inputs': {'images': ['15', 0], 'filename_prefix': f'yuling_refine_{seed}_{big}_d{int(den*100)}'}},
    })
    json.dump(g, open(f'{out}/refine_{seed}_{big}_d{int(den*100)}_workflow.json', 'w'), indent=1)
    fn = run(g, f'refine seed {seed} {small}->{big} denoise {den}')
    fetch(fn, f'{out}/refine_{seed}_{big}_d{int(den*100)}.webp', True)
    if os.environ.get('FETCH_PNG'):
        fetch(fn, f'{out}/refine_{seed}_{big}_d{int(den*100)}.png', False)
