# book 10 绿野仙踪 (wizard_oz): every new picture.
set -x
python gen.py cowardly_lion dorothy toto straw_man tin_man north_witch south_witch oz_wizard munchkin_cook gate_guard west_witch tornado_imp field_crow poppy_sprite grey_wolf black_bee river_sprite fighting_tree kalidah winged_monkey --jobs 5
python gen.py tornado_imp_2 field_crow_2 poppy_sprite_2 grey_wolf_2 black_bee_2 river_sprite_2 fighting_tree_2 kalidah_2 winged_monkey_2 west_witch_2 cowardly_lion_2 --jobs 5
python gen.py tornado_imp_3 field_crow_3 poppy_sprite_3 grey_wolf_3 black_bee_3 river_sprite_3 fighting_tree_3 kalidah_3 winged_monkey_3 west_witch_3 cowardly_lion_3 --jobs 5
python gen_walk.py dorothy straw_man tin_man munchkin_cook gate_guard --jobs 5
python gen_items.py item:munchkin_hat item:emerald_wand item:gingham_dress item:straw_staff item:silver_shoes item:tin_axe item:oil_hammer item:lion_sword item:golden_cap --jobs 5
python gen_hd.py $(python -c "import gen_hd;print(' '.join(j for j in gen_hd.JOBS if 'wizard_oz' in j or j.split(':')[-1] in ('tornado','red_heart','foot','king','oil_can','yellow_brick','monkey','brain','crown','leg','balloon','pot_plant','little_dog','silver_shoe','baby','farmer','rain_cloud','wind_puff','munchkin_hat','emerald_wand','gingham_dress','straw_staff','silver_shoes','tin_axe','oil_hammer','lion_sword','golden_cap')))") --jobs 5
echo ALLDONE
