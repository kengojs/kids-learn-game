set -x
python gen.py donkey_bard dog cat rooster old_farmer bread_aunt pot_tinker raccoon_chief sack_mouse straw_scare lantern_moth night_owl wild_boar thunder_drum raccoon_thief brass_horn guard_bear --jobs 5
python gen.py sack_mouse_2 straw_scare_2 lantern_moth_2 night_owl_2 wild_boar_2 thunder_drum_2 raccoon_thief_2 brass_horn_2 guard_bear_2 raccoon_chief_2 donkey_bard_2 --jobs 5
python gen.py sack_mouse_3 straw_scare_3 lantern_moth_3 night_owl_3 wild_boar_3 thunder_drum_3 raccoon_thief_3 brass_horn_3 guard_bear_3 raccoon_chief_3 donkey_bard_3 --jobs 5
python gen_walk.py dog cat bread_aunt pot_tinker --jobs 5
python gen_items.py item:drum_hat item:conductor_baton item:band_coat item:horn_bow item:march_boots item:cat_claw item:bell_hammer item:rooster_sword item:golden_whistle --jobs 5
python gen_hd.py $(python -c "import gen_hd;print(' '.join(j for j in gen_hd.JOBS if 'bremen' in j or j.split(':')[-1] in ('horse','carrot','bucket','box','moon','cloud','pine_tree','fox','bear','path','cottage','roof','old_key','drum','guitar','oil_lamp','chair','table','cake','sock','candle','drum_hat','conductor_baton','band_coat','horn_bow','march_boots','cat_claw','bell_hammer','rooster_sword','golden_whistle')))") --jobs 5
echo ALLDONE
