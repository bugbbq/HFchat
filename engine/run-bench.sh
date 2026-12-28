#!/bin/sh
# Full engine measurement, one job per line, up to 8 at once. About a minute.
cd "$(dirname "$0")" && ./build.sh || exit 1
s=${1:-7000}
{
for m in Olivia-8/250 Olivia-8/500 Olivia-16/500 Contestia-8/250 Contestia-8/500 PSK31 PSK63; do
  for l in -16 -14 -12 -10 -8 -6; do s=$((s+1)); echo "$m noise 30 $s $l"; done
done
for m in Olivia-8/250 Olivia-8/500 Contestia-8/250 PSK31; do
  for l in -8 -4 0 6; do s=$((s+1)); echo "$m fade 30 $s $l"; done
done
for m in Olivia-8/250 Olivia-8/500 PSK31; do
  for l in 4 8 15 25; do s=$((s+1)); echo "$m tune 10 $s $l"; done
done
for m in Olivia-8/250 Olivia-8/500 Contestia-8/250 PSK31; do s=$((s+1)); echo "$m empty 12 $s 5"; done
} | xargs -P8 -L1 ./build/bench | sort -k2,2 -k1,1 -k3,3g | tee build/results.txt
