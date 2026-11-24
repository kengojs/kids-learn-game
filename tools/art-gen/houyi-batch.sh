# book 8 后羿射日 (houyi_suns): every new picture. Waits for the book 7 batch to finish first.
while ! grep -q ALLDONE duck-batch.log 2>/dev/null; do sleep 20; done
set -x
python gen.py jade_rabbit houyi change_e herb_auntie bow_smith mountain_sage big_sun cinder_sprite crack_turtle dust_mole heat_mirage flame_bird storm_ox thirst_bat kunlun_tiger gold_crow --jobs 5
python gen.py cinder_sprite_2 crack_turtle_2 dust_mole_2 heat_mirage_2 flame_bird_2 storm_ox_2 thirst_bat_2 kunlun_tiger_2 gold_crow_2 big_sun_2 jade_rabbit_2 --jobs 5
python gen.py cinder_sprite_3 crack_turtle_3 dust_mole_3 heat_mirage_3 flame_bird_3 storm_ox_3 thirst_bat_3 kunlun_tiger_3 gold_crow_3 big_sun_3 jade_rabbit_3 --jobs 5
python gen_walk.py houyi change_e herb_auntie bow_smith --jobs 5
python gen_items.py item:sun_hat item:moon_staff item:cloud_robe item:red_bow item:star_shoes item:jade_knife item:sky_hammer item:sunset_sword item:moon_pendant --jobs 5
python gen_hd.py $(python -c "import gen_hd;print(' '.join(j for j in gen_hd.JOBS if 'houyi_suns' in j or j.split(':')[-1] in ('clay_cup','hand_fan','tiger','mountain','river','sunset','full_moon','rabbit','mooncake','sun_hat','moon_staff','cloud_robe','red_bow','star_shoes','jade_knife','sky_hammer','sunset_sword','moon_pendant')))") --jobs 5
echo ALLDONE
