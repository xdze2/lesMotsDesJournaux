#!/bin/bash
# Fetch the Le Monde 1-gram dataset (regicid/1gram_lemonde, CC BY-NC 4.0, 1.7 GB) and verify its checksum.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p data; cd data
U=https://huggingface.co/datasets/regicid/1gram_lemonde/resolve/main/1gram_lemonde.parquet
SHA=6e566f249b3e8ba88ec219498d3c08a24a4795bf1e1a65dab4e92b36a74c4942
S=1735196096; C=$((S/4)); pids=()
for i in 0 1 2 3; do
  a=$((i*C)); b=$((a+C-1)); [ $i = 3 ] && b=$((S-1))
  curl -sfL --retry 3 -r $a-$b -o part$i "$U" & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
cat part0 part1 part2 part3 > lemonde_1gram.parquet
echo "$SHA  lemonde_1gram.parquet" | shasum -a 256 -c
rm part0 part1 part2 part3
