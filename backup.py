"""Copy or restore an SQLite snapshot into a NEW file without overwriting data."""
import argparse
import sqlite3
from pathlib import Path

def copy(source, target):
    with sqlite3.connect(source.resolve().as_uri()+"?mode=ro",uri=True) as src:
        if not {"contest","entries"}.issubset(r[0] for r in src.execute("select name from sqlite_master where type='table'")):
            raise ValueError("Expected a Looserzz database")
        with target.open('xb'): pass
        try:
            with sqlite3.connect(target) as dst:
                src.backup(dst)
                if dst.execute("pragma integrity_check").fetchone()!=("ok",): raise ValueError("Invalid snapshot")
        except Exception:
            target.unlink()
            raise

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ("source","target"):parser.add_argument(arg,type=Path)
    args=parser.parse_args()
    copy(args.source,args.target)
