# book 7 丑小鸭 (ugly_duckling): every new picture. Waits for the book 6 batch to finish first.
while ! grep -q ALLDONE ali-batch.log 2>/dev/null; do sleep 20; done
set -x
python gen.py little_swan grey_duckling mama_duck cottage_cat cottage_hen cottage_granny beaver_carpenter white_swan pond_frog bully_turkey mud_eel marsh_crane autumn_leaf rain_cloud frost_fox big_hound frozen_pike blizzard_spirit --jobs 5
python gen.py pond_frog_2 bully_turkey_2 mud_eel_2 marsh_crane_2 autumn_leaf_2 rain_cloud_2 frost_fox_2 big_hound_2 frozen_pike_2 blizzard_spirit_2 little_swan_2 --jobs 5
python gen.py pond_frog_3 bully_turkey_3 mud_eel_3 marsh_crane_3 autumn_leaf_3 rain_cloud_3 frost_fox_3 big_hound_3 frozen_pike_3 blizzard_spirit_3 little_swan_3 --jobs 5
python gen_walk.py mama_duck cottage_cat cottage_granny beaver_carpenter --jobs 5
python gen_items.py item:feather_cap item:reed_wand item:down_vest item:swan_bow item:pond_boots item:ice_dagger item:frost_hammer item:north_sword item:swan_charm --jobs 5
python gen_hd.py $(python -c "import gen_hd;print(' '.join(j for j in gen_hd.JOBS if 'ugly_duckling' in j or j.split(':')[-1] in ('frog','owl','scarf','tea_cup','wool','grey_cat','snowman','ice_cube','snowflake','tulip','corn','feather_cap','reed_wand','down_vest','swan_bow','pond_boots','ice_dagger','frost_hammer','north_sword','swan_charm')))") --jobs 5
echo ALLDONE
