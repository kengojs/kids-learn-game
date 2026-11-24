# book 9 木偶奇遇记 (pinocchio): every new picture.
set -x
python gen.py talking_cricket pinocchio geppetto fairy_snail toy_maker blue_fairy liar_fox liar_cat real_boy great_shark wood_termite ink_blot coin_magpie wind_mouse candy_imp sea_crab jelly_glow show_marionette candy_coach --jobs 5
python gen.py wood_termite_2 ink_blot_2 coin_magpie_2 wind_mouse_2 candy_imp_2 sea_crab_2 jelly_glow_2 show_marionette_2 candy_coach_2 great_shark_2 talking_cricket_2 --jobs 5
python gen.py wood_termite_3 ink_blot_3 coin_magpie_3 wind_mouse_3 candy_imp_3 sea_crab_3 jelly_glow_3 show_marionette_3 candy_coach_3 great_shark_3 talking_cricket_3 --jobs 5
python gen_walk.py pinocchio geppetto fairy_snail toy_maker --jobs 5
python gen_items.py item:school_cap item:pencil_wand item:paper_coat item:chestnut_bow item:wooden_shoes item:carving_knife item:mallet_hammer item:cricket_sword item:truth_badge --jobs 5
python gen_hd.py $(python -c "import gen_hd;print(' '.join(j for j in gen_hd.JOBS if 'pinocchio' in j or j.split(':')[-1] in ('sweet','snail','sailboat','shell','old_hat','bottle','donkey_ears','school_cap','pencil_wand','paper_coat','chestnut_bow','wooden_shoes','carving_knife','mallet_hammer','cricket_sword','truth_badge')))") --jobs 5
echo ALLDONE
