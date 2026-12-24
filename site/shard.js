// Number of the file that holds the curve of a word: same hash as in shard.py.
export const shardOf = (word, shards) => {
  let h = 0;
  for (const c of word) h = (Math.imul(h, 31) + c.codePointAt(0)) >>> 0;
  return h % shards;
};
