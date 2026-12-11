#!/usr/bin/env bash
# Organiza os recortes (tools/slice_mascot.py) em public/assets/mascot/<categoria>/<nome>.png
# uso: tools/build_mascot.sh <pasta_dos_recortes>
set -e; S="$1"; A="public/assets/mascot"
c() { cp "$S/sticker_$1.png" "$A/$2/$3.png"; }
c 1_1 expressions neutra; c 1_2 expressions entediada; c 3_5 expressions pensando; c 5_1 expressions confiante
c 1_8 expressions suspiro; c 4_2 expressions bracos-cruzados; c 5_2 expressions queixo-na-mao; c 1_6 expressions serena
c 1_3 emotions feliz; c 1_7 emotions irritada; c 1_5 emotions surpresa; c 1_4 emotions envergonhada
c 3_6 emotions apaixonada; c 4_1 emotions acenando; c 5_5 emotions coracao
c 2_1 academic lendo; c 2_2 academic escrevendo; c 2_3 academic notebook; c 2_4 academic livros; c 2_5 academic mochila-caderno
c 3_1 academic calendario; c 3_2 academic checklist; c 3_4 academic planner; c 3_3 academic relogio; c 4_3 academic notebook-pensando
c 2_5 states vazio; c 5_1 states concluido; c 4_5 states alerta; c 3_3 states notificacao; c 4_6 states erro; c 4_7 states sem-conexao
c 2_3 states estudando; c 3_4 states organizando; c 1_6 states pausa; c 4_1 states boas-vindas; c 2_8 states sem-eventos; c 5_2 states sem-notas
c 2_6 poses em-pe; c 2_5 poses mochila; c 2_7 poses abracando-joelhos; c 2_8 poses deitada; c 5_3 poses deitada-barriga; c 5_4 poses pequena; c 5_5 poses sentada; c 5_6 poses capuz
c 1_1 logo mascote-logo
python3 -I - <<'PY'
from PIL import Image
A='public/assets/mascot'; im=Image.open(f'{A}/logo/mascote-logo.png')
for size in (64,192,512):
    cv=Image.new('RGBA',(size,size),(0,0,0,0)); t=im.copy(); t.thumbnail((size-4,size-4),Image.LANCZOS)
    cv.paste(t,((size-t.width)//2,(size-t.height)//2),t); cv.save(f'{A}/logo/icone-{size}.png')
PY
