# =============================================================================
# PEROKADO - Generation des cartes de profondeur 3D des fiches produits.
#
# Pour chaque photo du catalogue, Depth Anything V2 Small (Apache-2.0,
# export ONNX quantifie int8) estime une carte de profondeur relative
# (blanc = proche) sauvegardee en JPG dans public/images/depth/<idProduit>.jpg
# (vues supplementaires : <id>-v2.jpg, <id>-v3.jpg...). Le viewer WebGL
# src/components/Product3DViewer.jsx deplace un maillage Three.js selon
# ces cartes pour offrir une vraie 3D orbitable sur chaque fiche.
#
# Prerequis : Python 3.11+, pip install onnxruntime pillow numpy,
# et le modele ONNX (variable d'environnement DEPTH_MODEL ou defaut
# /tmp/depthcpp/models/vits_quint8.onnx - provenance : export
# onnx-community de Depth Anything V2 Small, redistribue en licence
# Apache-2.0, ex. depot GitHub Geekgineer/Depths-CPP, models/vits_quint8.onnx).
#
# Usage (depuis la racine du depot, manifest genere par le catalogue) :
#   node scripts/generer-manifest-3d.mjs   (optionnel, sinon /tmp/manifest.json)
#   python3 scripts/generer-profondeurs-3d.py [--limit N] [--offset M]
# Le script est reprenable : les cartes existantes sont ignorees.
# =============================================================================
import argparse, json, os, shutil, sys, time
import numpy as np
from PIL import Image
import onnxruntime as ort

ROOT = os.getcwd()
MODEL = os.environ.get('DEPTH_MODEL', '/tmp/depthcpp/models/vits_quint8.onnx')
OUT_DIR = os.path.join(ROOT, 'public/images/depth')  # cree si besoin
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

def round14(n):
    return max(14, int(round(n / 14.0)) * 14)

def preprocess(img, long_side=518):
    w, h = img.size
    scale = long_side / max(w, h)
    nw, nh = round14(w * scale), round14(h * scale)
    resized = img.resize((nw, nh), Image.BILINEAR)
    arr = np.asarray(resized).astype(np.float32) / 255.0
    arr = (arr - MEAN) / STD
    arr = np.transpose(arr, (2, 0, 1))[None, ...]
    return np.ascontiguousarray(arr, dtype=np.float32)

def postprocess(depth, orig_w, orig_h, out_w=512):
    d = np.squeeze(np.asarray(depth, dtype=np.float32))
    lo, hi = np.percentile(d, 1), np.percentile(d, 99)
    if hi <= lo: hi = lo + 1e-6
    d = np.clip((d - lo) / (hi - lo), 0.0, 1.0)
    out_h = max(16, int(round(out_w * orig_h / orig_w)))
    im = Image.fromarray((d * 255).astype(np.uint8), mode='L')
    return im.resize((out_w, out_h), Image.BILINEAR)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', type=str, default='')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--offset', type=int, default=0)
    ap.add_argument('--long-side', type=int, default=518)
    ap.add_argument('--out-dir', type=str, default=OUT_DIR)
    args = ap.parse_args()

    jobs = json.load(open('/tmp/manifest.json'))
    # Taches uniques par URL -> liste de fichiers de sortie
    by_url = {}
    order = []
    for job in jobs:
        if args.only and job['id'] != args.only:
            continue
        for idx, url in enumerate(job['urls']):
            name = job['id'] + ('' if idx == 0 else '-v%d' % (idx + 1)) + '.jpg'
            out = os.path.join(args.out_dir, name)
            if url not in by_url:
                by_url[url] = []
                order.append(url)
            by_url[url].append(out)

    tasks = order[args.offset:]
    if args.limit:
        tasks = tasks[:args.limit]
    print('URL a traiter:', len(tasks), 'sur', len(order), flush=True)

    so = ort.SessionOptions()
    so.intra_op_num_threads = max(1, (os.cpu_count() or 4))
    sess = ort.InferenceSession(MODEL, so, providers=['CPUExecutionProvider'])
    in_name = sess.get_inputs()[0].name

    os.makedirs(args.out_dir, exist_ok=True)
    done = skipped = failed = 0
    t0 = time.time()
    for url in tasks:
        outs = by_url[url]
        if all(os.path.exists(o) for o in outs):
            skipped += 1
            continue
        src = os.path.join(ROOT, 'public', url.lstrip('/'))
        if not os.path.exists(src):
            print('ABSENT:', url, flush=True)
            failed += 1
            continue
        try:
            img = Image.open(src).convert('RGB')
            x = preprocess(img, args.long_side)
            depth = sess.run(None, {in_name: x})[0]
            dimg = postprocess(depth, img.size[0], img.size[1])
            dimg.save(outs[0], quality=85, optimize=True)
            for extra in outs[1:]:
                shutil.copyfile(outs[0], extra)
            done += 1
        except Exception as e:
            print('ECHEC:', url, '->', repr(e)[:160], flush=True)
            failed += 1
        if (done + failed) % 25 == 0 and (done + failed) > 0:
            el = time.time() - t0
            print(f'  ...{done} faites, {failed} echecs, {el:.0f}s ({el/max(1,done+failed):.2f}s/img)', flush=True)
    el = time.time() - t0
    print(f'TERMINE: {done} generees, {skipped} deja presentes, {failed} echecs, {el:.0f}s total', flush=True)

if __name__ == '__main__':
    main()
