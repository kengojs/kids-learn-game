set -x
python gen.py goat_s goat_m big_goat miller ferryman bird bridge_troll grass_locust river_crab pebble_imp ember_fly spark_hog mist_wisp bridge_bat river_pike stone_ram --jobs 5
python gen.py grass_locust_2 river_crab_2 pebble_imp_2 ember_fly_2 spark_hog_2 mist_wisp_2 bridge_bat_2 river_pike_2 stone_ram_2 bridge_troll_2 big_goat_2  --jobs 5
python gen.py grass_locust_3 river_crab_3 pebble_imp_3 ember_fly_3 spark_hog_3 mist_wisp_3 bridge_bat_3 river_pike_3 stone_ram_3 bridge_troll_3 big_goat_3  --jobs 5
python gen_walk.py goat_s goat_m miller ferryman --jobs 5
python gen_items.py item:horn_helm item:shepherd_staff item:wool_vest item:reed_bow item:hoof_boots item:troll_knife item:river_hammer item:horn_sword item:bridge_bell --jobs 5
python gen_hd.py $(python -c "import gen_hd;print(' '.join(j for j in gen_hd.JOBS if 'billy' in j or j.split(':')[1] in ('sun','fallen_leaves','bridge','boat','fish','nest','reeds','mouse','rope','bed','picture','lamp','helmet','board') or j.split(':')[1] in ('horn_helm','shepherd_staff','wool_vest','reed_bow','hoof_boots','troll_knife','river_hammer','horn_sword','bridge_bell')))") --jobs 5
echo ALLDONE
