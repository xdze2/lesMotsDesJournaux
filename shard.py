"""Which curve file holds a word."""


def shard(word, shards):
    """Same hash as in site/shard.js."""
    h = 0
    for ch in word:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h % shards
