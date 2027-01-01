"""Lossless city packing for build.cjs. Stream the result to the parent."""
import ctypes as ct
import gzip
from pathlib import Path
import sys


def repack(source):
    with gzip.open(source, 'rb') as stream:
        raw = stream.read()
    try:
        lib = ct.CDLL("libdeflate.so.0")
    except OSError:
        return gzip.compress(raw, compresslevel=9, mtime=0)
    alloc = lib.libdeflate_alloc_compressor
    alloc.argtypes, alloc.restype = [ct.c_int], ct.c_void_p
    compress = lib.libdeflate_gzip_compress
    compress.argtypes = [ct.c_void_p, ct.c_char_p, ct.c_size_t, ct.c_void_p, ct.c_size_t]
    compress.restype = ct.c_size_t
    release = lib.libdeflate_free_compressor
    release.argtypes, release.restype = [ct.c_void_p], None
    # The caller keeps the original if recompression does not save space.
    buf = ct.create_string_buffer(source.stat().st_size)
    handle = alloc(12)
    if not handle:
        raise MemoryError("libdeflate")
    try:
        n = compress(handle, raw, len(raw), buf, len(buf))
        if not n:
            raise ValueError("city compression failed")
        return memoryview(buf)[:n]
    finally:
        release(handle)


if __name__ == '__main__':
    sys.stdout.buffer.write(repack(Path('../city2.gz')))
