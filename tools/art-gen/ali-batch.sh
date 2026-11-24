# book 6 阿里巴巴与四十大盗 (ali_baba): every new picture. Waits for the book 5 batch to finish first.
while ! grep -q ALLDONE bremen-batch.log 2>/dev/null; do sleep 20; done
set -x
python gen.py marjana ali kasim spice_granny coppersmith oil_merchant jackal_chief sand_scorpion dust_devil date_monkey sun_lizard gem_beetle angry_camel jackal_thief cave_golem oil_jar --jobs 5
python gen.py sand_scorpion_2 dust_devil_2 date_monkey_2 sun_lizard_2 gem_beetle_2 angry_camel_2 jackal_thief_2 cave_golem_2 oil_jar_2 jackal_chief_2 marjana_2 --jobs 5
python gen.py sand_scorpion_3 dust_devil_3 date_monkey_3 sun_lizard_3 gem_beetle_3 angry_camel_3 jackal_thief_3 cave_golem_3 oil_jar_3 jackal_chief_3 marjana_3 --jobs 5
python gen_walk.py ali marjana spice_granny coppersmith --jobs 5
python gen_items.py item:desert_hood item:chalk_staff item:merchant_robe item:palm_bow item:sand_sandals item:curved_dagger item:jar_hammer item:scimitar item:sesame_ring --jobs 5
python gen_hd.py $(python -c "import gen_hd;print(' '.join(j for j in gen_hd.JOBS if 'ali_baba' in j or j.split(':')[-1] in ('chest','ring','curved_sword','flatbread','rice_bowl','camel','olive','chalk','clay_jar','oil_pour','silver','jar_lid','desert_hood','chalk_staff','merchant_robe','palm_bow','sand_sandals','curved_dagger','jar_hammer','scimitar','sesame_ring')))") --jobs 5
echo ALLDONE
