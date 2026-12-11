"""Recorta a spritesheet original (PNG com alpha) em arquivos individuais, sem alterar pixels da personagem.
Uso: python3 -I tools/slice_mascot.py <sheet.png> <saida_dir>
Figuras = componentes conectados do canal alfa; satélites (corações, '?', '!!') são anexados à figura mais próxima."""
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); arr = np.array(im)
fg = arr[..., 3] > 24
# descarta "fantasmas" totalmente pretos (silhuetas invisíveis sobre fundo escuro na folha original)
_l, _n = ndi.label(fg)
for _i in range(1, _n + 1):
    _m = (_l == _i) & (arr[..., 3] > 200)
    if _m.sum() > 200 and (arr[..., :3][_m].max(1) > 40).mean() < 0.01: fg[_l == _i] = False
g, gn = ndi.label(fg)
areas = ndi.sum(fg, g, range(1, gn + 1))
big = [i for i, a in enumerate(areas, 1) if a > 9000]
dist, inds = ndi.distance_transform_edt(~np.isin(g, big), return_indices=True)
nearest = g[inds[0], inds[1]]
grp = np.zeros_like(g)
for i in range(1, gn + 1):
    m = g == i
    if i in big: grp[m] = i
    elif areas[i-1] >= 60:
        d = dist[m].min()
        if d < 60: grp[m] = nearest[m][dist[m].argmin()]
        elif areas[i-1] >= 2500: grp[m] = i      # ícone solto (ex.: triângulo de alerta)
items = []
for i, sl in enumerate(ndi.find_objects(grp), 1):
    if sl is None: continue
    area = int((grp[sl] == i).sum())
    if area >= 2500: items.append([sl, i, area])
# separa figuras coladas (largura muito acima do normal)
medw = np.median([s[1].stop - s[1].start for s, _, a in items if a > 9000])
new = []
for sl, i, area in items:
    w = sl[1].stop - sl[1].start
    if w > 1.6 * medw:
        m = grp[sl] == i
        cols = m.sum(0); lo, hi = int(w*.3), int(w*.7)
        cut = lo + int(np.argmin(cols[lo:hi])); x0 = sl[1].start
        nid = grp.max() + 1
        sub = grp[sl[0], x0 + cut:sl[1].stop]; sub[sub == i] = nid
        new += [[(sl[0], slice(x0, x0 + cut)), i, 0], [(sl[0], slice(x0 + cut, sl[1].stop)), nid, 0]]
    else: new.append([sl, i, area])
items = new
items.sort(key=lambda t: (t[0][0].start + t[0][0].stop) / 2)
rows, cur = [], []
for it in items:
    cy = (it[0][0].start + it[0][0].stop) / 2
    if cur and cy - np.mean([(c[0][0].start + c[0][0].stop) / 2 for c in cur]) > 120:
        rows.append(cur); cur = []
    cur.append(it)
rows.append(cur)
meta = []
for r, row in enumerate(rows):
    row.sort(key=lambda t: t[0][1].start)
    for c, (sl, i, _) in enumerate(row):
        m = (grp == i)
        rgba = arr.copy(); rgba[..., 3] = np.where(m, arr[..., 3], 0)
        img = Image.fromarray(rgba[sl], 'RGBA'); bb = img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        img = img.crop(bb); name = f'sticker_{r+1}_{c+1}.png'
        img.save(f'{out}/{name}', optimize=True); meta.append({'file': name, 'row': r+1, 'col': c+1, 'size': img.size})
json.dump(meta, open(f'{out}/_index.json', 'w'), indent=1)
print(len(meta), 'figuras;', [len(x) for x in rows])

# pós-processo: o recorte 4_1 traz uma silhueta preta "fantasma" colada abaixo da figura; mantém só o trecho de cima
p = f'{out}/sticker_4_1.png'
try:
    im = Image.open(p); a = np.array(im); rows_on = (a[..., 3] > 8).any(1)
    y = 25
    while y < len(rows_on) and rows_on[y]: y += 1
    if y < len(rows_on) - 20:
        im = im.crop((0, 0, im.width, y)); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()); im.save(p)
except FileNotFoundError: pass
