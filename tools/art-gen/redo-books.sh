# Re-run the book 6-10 batches until every picture is drawn (each batch skips pictures already drawn).
# When Codex says its image tool hit the usage limit, wait 30 minutes and try again (up to 16 rounds), then export.
for round in $(seq 1 16); do
  echo "round $round $(date +%H:%M)"
  for b in ali duck houyi pino oz; do bash $b-batch.sh > $b-batch.log 2>&1; done
  left=$(cat ali-batch.log duck-batch.log houyi-batch.log pino-batch.log oz-batch.log | grep -c 'NO IMAGE\|WAIT')
  echo "  still missing: $left"
  [ "$left" -eq 0 ] && break
  if grep -qs "usage limit" $(ls -t logs/*.txt | head -20); then echo "  usage limit, waiting 30 min"; sleep 1800; fi
done
python export.py > export.log 2>&1; python export_hd.py > export_hd.log 2>&1
echo REDODONE
